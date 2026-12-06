package studio.flint.mobile;

import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.media.MediaExtractor;
import android.os.Build;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;

/** Sequential PCM16 stereo -> AAC-LC. Audio clock is the submitted sample count. */
final class NativeAudioEncoder implements AutoCloseable {
    static final int RATE=48000, CHANNELS=2, BYTES=4;
    private MediaCodec codec;
    private MediaMuxer mux;
    private boolean started,finished;
    private int track=-1,submitted=0,written=0;
    private long lastPts=-1;
    private final int expected;
    private final MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
    NativeAudioEncoder(File output,int samples)throws IOException{
        if(samples<1||samples>RATE*600)throw new IOException("Invalid audio sample count");
        expected=samples;
        try{
            MediaFormat fmt=MediaFormat.createAudioFormat("audio/mp4a-latm",RATE,CHANNELS);
            fmt.setInteger(MediaFormat.KEY_AAC_PROFILE,MediaCodecInfo.CodecProfileLevel.AACObjectLC);
            fmt.setInteger(MediaFormat.KEY_BIT_RATE,192000);
            fmt.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE,16384);
            codec=MediaCodec.createEncoderByType("audio/mp4a-latm");
            codec.configure(fmt,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);codec.start();
            mux=new MediaMuxer(output.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
        }catch(Exception e){close();throw new IOException("Native AAC encoder unavailable",e);}
    }
    private long pts(int samples){return Math.round(samples*1000000.0/RATE);}
    private int input()throws IOException{
        long end=System.nanoTime()+10_000_000_000L;
        while(System.nanoTime()<end){int i=codec.dequeueInputBuffer(10000);if(i>=0)return i;drain(false);}
        throw new IOException("AAC input timed out");
    }
    void chunk(byte[] bytes)throws IOException{
        if(finished||bytes.length==0||bytes.length%BYTES!=0||bytes.length/BYTES>expected-submitted)throw new IOException("Invalid PCM chunk");
        int pos=0;
        while(pos<bytes.length){
            int index=input();ByteBuffer b=codec.getInputBuffer(index);
            if(b==null)throw new IOException("AAC input buffer unavailable");
            b.clear();int n=Math.min(bytes.length-pos,b.remaining());n-=n%BYTES;
            if(n==0)throw new IOException("AAC input buffer too small");
            b.put(bytes,pos,n);codec.queueInputBuffer(index,0,n,pts(submitted),0);
            submitted+=n/BYTES;pos+=n;drain(false);
        }
    }
    private boolean drain(boolean wait)throws IOException{
        int index=codec.dequeueOutputBuffer(info,wait?10000:0);
        if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
            if(started)throw new IOException("AAC format changed");
            track=mux.addTrack(codec.getOutputFormat());mux.start();started=true;return false;
        }
        if(index<0)return false;
        boolean eos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
        try{
            if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                if(!started||info.presentationTimeUs<0||info.presentationTimeUs<=lastPts)throw new IOException("Invalid AAC timestamps");
                ByteBuffer b=codec.getOutputBuffer(index);if(b==null)throw new IOException("AAC output unavailable");
                b.position(info.offset);b.limit(info.offset+info.size);
                mux.writeSampleData(track,b,info);lastPts=info.presentationTimeUs;written++;
            }
        }finally{codec.releaseOutputBuffer(index,false);}
        return eos;
    }
    void finish()throws IOException{
        if(finished||submitted!=expected)throw new IOException("Incomplete PCM stream");
        codec.queueInputBuffer(input(),0,0,pts(submitted),MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        long end=System.nanoTime()+20_000_000_000L;boolean eos=false;
        while(!eos&&System.nanoTime()<end)eos=drain(true);
        if(!eos||!started||written==0)throw new IOException("AAC encoder did not finish");
        mux.stop();started=false;finished=true;close();
    }
    @Override public void close(){
        if(codec!=null){try{codec.stop();}catch(Exception ignored){}try{codec.release();}catch(Exception ignored){}codec=null;}
        if(mux!=null){if(started)try{mux.stop();}catch(Exception ignored){}try{mux.release();}catch(Exception ignored){}mux=null;started=false;}
    }
    /** Mux compressed samples without re-encoding or retaining complete tracks. */
    static void combine(File video,File audio,File output,long durationUs)throws IOException{
        MediaExtractor v=new MediaExtractor(),a=new MediaExtractor();MediaMuxer m=null;boolean running=false;
        try{
            v.setDataSource(video.getAbsolutePath());a.setDataSource(audio.getAbsolutePath());
            int vi=find(v,"video/avc"),ai=find(a,"audio/mp4a-latm");
            MediaFormat vf=v.getTrackFormat(vi),af=a.getTrackFormat(ai);
            v.selectTrack(vi);a.selectTrack(ai);
            m=new MediaMuxer(output.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);
            int vt=m.addTrack(vf),at=m.addTrack(af);m.start();running=true;
            ByteBuffer buffer=ByteBuffer.allocateDirect(8*1024*1024);
            MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();int nv=0,na=0;
            long lastV=-1,lastA=-1;
            while(v.getSampleTime()>=0||a.getSampleTime()>=0){
                long vp=v.getSampleTime(),ap=a.getSampleTime();
                boolean useV=vp>=0&&(ap<0||vp<=ap);MediaExtractor e=useV?v:a;
                long time=e.getSampleTime();
                if(!useV&&time>=durationUs){a.unselectTrack(ai);continue;}
                if(time<0||time<=(useV?lastV:lastA))throw new IOException("Nonmonotonic track timestamp");
                if(Build.VERSION.SDK_INT>=28&&e.getSampleSize()>buffer.capacity())throw new IOException("Encoded sample exceeds mux buffer");
                buffer.clear();int n=e.readSampleData(buffer,0);if(n<=0||n>buffer.capacity())throw new IOException("Invalid mux sample");
                int flags=(e.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_SYNC)!=0?MediaCodec.BUFFER_FLAG_KEY_FRAME:0;
                info.set(0,n,time,flags);buffer.position(0);buffer.limit(n);
                m.writeSampleData(useV?vt:at,buffer,info);
                if(useV){lastV=time;nv++;}else{lastA=time;na++;}
                e.advance();
                if(output.length()>2L*1024*1024*1024)throw new IOException("MP4 exceeds 2 GiB");
            }
            if(nv==0||na==0)throw new IOException("Missing audio or video track");
            // Explicit end timestamps tell the MP4 muxer the final sample duration.
            buffer.clear();info.set(0,0,durationUs,MediaCodec.BUFFER_FLAG_END_OF_STREAM);
            m.writeSampleData(vt,buffer,info);m.writeSampleData(at,buffer,info);
            m.stop();running=false;
        }catch(Exception e){throw new IOException("Native A/V mux failed: "+e.getMessage(),e);}
        finally{v.release();a.release();if(m!=null){if(running)try{m.stop();}catch(Exception ignored){}m.release();}}
    }
    private static int find(MediaExtractor e,String mime)throws IOException{
        for(int i=0;i<e.getTrackCount();i++)if(mime.equals(e.getTrackFormat(i).getString(MediaFormat.KEY_MIME)))return i;
        throw new IOException("Missing "+mime+" track");
    }
}

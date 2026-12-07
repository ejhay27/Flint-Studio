package studio.flint.mobile;

import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaFormat;
import android.media.MediaMuxer;
import android.os.Build;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Comparator;

/** One bounded, sequential RGBA-to-AVC export. All calls on a single worker. */
final class NativeVideoEncoder implements AutoCloseable {
    private final int width,height,expected;
    private final double fps;
    private final File file;
    private MediaCodec codec;
    private MediaMuxer muxer;
    private boolean started,finished;
    private int track=-1,submitted=0,written=0;
    private long lastPts=-1;
    private final MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
    private final byte[] rgba;
    private int received;
    final String codecName;
    NativeVideoEncoder(File file,int width,int height,double fps,int count,int bitrate) throws IOException {
        if(width<16||height<16||width>1920||height>1920||width*height>1920*1080||(width&1)!=0||(height&1)!=0
            ||!Double.isFinite(fps)||fps<1||fps>60||count<1||count>36000||count/fps>600
            ||bitrate<250000||bitrate>20000000)throw new IOException("Native MP4 supports even dimensions up to 1080p, 60 fps and 10 minutes");
        this.width=width;this.height=height;this.fps=fps;expected=count;this.file=file;
        rgba=new byte[Math.multiplyExact(Math.multiplyExact(width,height),4)];
        MediaFormat format=MediaFormat.createVideoFormat("video/avc",width,height);
        format.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
        format.setInteger(MediaFormat.KEY_BIT_RATE,bitrate);
        format.setFloat(MediaFormat.KEY_FRAME_RATE,(float)fps);
        format.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL,2);
        format.setInteger(MediaFormat.KEY_COLOR_STANDARD,MediaFormat.COLOR_STANDARD_BT709);
        format.setInteger(MediaFormat.KEY_COLOR_RANGE,MediaFormat.COLOR_RANGE_LIMITED);
        format.setInteger(MediaFormat.KEY_COLOR_TRANSFER,MediaFormat.COLOR_TRANSFER_SDR_VIDEO);
        if(Build.VERSION.SDK_INT>=29)format.setInteger(MediaFormat.KEY_MAX_B_FRAMES,0);
        ArrayList<MediaCodecInfo> candidates=new ArrayList<>();
        for(MediaCodecInfo entry:new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()){
            if(!entry.isEncoder())continue;
            try{MediaCodecInfo.CodecCapabilities caps=entry.getCapabilitiesForType("video/avc");
                boolean flexible=false;for(int color:caps.colorFormats)if(color==MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)flexible=true;
                if(flexible&&caps.isFormatSupported(format))candidates.add(entry);
            }catch(IllegalArgumentException ignored){}
        }
        if(Build.VERSION.SDK_INT>=29)candidates.sort(Comparator.comparingInt(e->e.isHardwareAccelerated()?0:1));
        String name=null;
        for(MediaCodecInfo candidate:candidates){
            MediaCodec next=null;
            try{next=MediaCodec.createByCodecName(candidate.getName());next.configure(format,null,null,MediaCodec.CONFIGURE_FLAG_ENCODE);next.start();codec=next;name=candidate.getName();break;}
            catch(Exception e){if(next!=null)try{next.release();}catch(Exception ignored){}}
        }
        if(codec==null)throw new IOException("No compatible Android AVC encoder with flexible YUV input");
        codecName=name;
        try{muxer=new MediaMuxer(file.getAbsolutePath(),MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);}
        catch(Exception e){close();throw new IOException("Cannot create MP4 muxer",e);}
    }
    void chunk(byte[] bytes)throws IOException{
        if(finished||submitted>=expected||bytes.length==0||bytes.length>rgba.length-received)throw new IOException("Unexpected frame bytes");
        System.arraycopy(bytes,0,rgba,received,bytes.length);received+=bytes.length;
    }
    private static int clamp(int n){return Math.max(0,Math.min(255,n));}
    private static final class PlaneWriter {
        final ByteBuffer data;final int offset,row,pixel;
        PlaneWriter(Image.Plane plane){data=plane.getBuffer();offset=data.position();row=plane.getRowStride();pixel=plane.getPixelStride();}
        void put(int x,int y,int value){data.put(offset+y*row+x*pixel,(byte)clamp(value));}
    }
    private int pixel(int x,int y,int c){
        // GPU readback is bottom-up; composite transparent pixels onto black.
        int i=((height-1-y)*width+x)*4;
        return ((rgba[i+c]&255)*(rgba[i+3]&255)+127)/255;
    }
    private void convert(Image image)throws IOException{
        Image.Plane[] p=image.getPlanes();
        if(p.length!=3||image.getWidth()<width||image.getHeight()<height)throw new IOException("Unexpected encoder input layout");
        PlaneWriter yPlane=new PlaneWriter(p[0]),uPlane=new PlaneWriter(p[1]),vPlane=new PlaneWriter(p[2]);
        for(int y=0;y<height;y++)for(int x=0;x<width;x++){
            int r=pixel(x,y,0),g=pixel(x,y,1),b=pixel(x,y,2);
            yPlane.put(x,y,16+((47*r+157*g+16*b+128)>>8));
        }
        for(int y=0;y<height;y+=2)for(int x=0;x<width;x+=2){
            int r=0,g=0,b=0;
            for(int dy=0;dy<2;dy++)for(int dx=0;dx<2;dx++){r+=pixel(x+dx,y+dy,0);g+=pixel(x+dx,y+dy,1);b+=pixel(x+dx,y+dy,2);}
            uPlane.put(x/2,y/2,128+((-26*r-87*g+112*b+512)>>10));
            vPlane.put(x/2,y/2,128+((112*r-102*g-10*b+512)>>10));
        }
    }
    private int inputIndex()throws IOException{
        long until=System.nanoTime()+10_000_000_000L;
        while(System.nanoTime()<until){int i=codec.dequeueInputBuffer(10000);if(i>=0)return i;drain(false);}
        throw new IOException("Android encoder input timed out");
    }
    void frame(int index)throws IOException{
        if(finished||index!=submitted||received!=rgba.length)throw new IOException("Incomplete or out-of-order frame");
        int input=inputIndex();
        Image image=codec.getInputImage(input);
        if(image==null)throw new IOException("Encoder does not expose YUV input planes");
        convert(image);
        long pts=Math.round(submitted*1_000_000.0/fps);
        codec.queueInputBuffer(input,0,width*height*3/2,pts,0);
        submitted++;received=0;drain(false);
    }
    private boolean drain(boolean wait)throws IOException{
        int index=codec.dequeueOutputBuffer(info,wait?10000:0);
        if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){
            if(started)throw new IOException("Encoder changed format");
            track=muxer.addTrack(codec.getOutputFormat());muxer.start();started=true;return false;
        }
        if(index<0)return false;
        boolean eos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
        try{
            if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                if(!started||info.presentationTimeUs<=lastPts)throw new IOException("Unexpected AVC timestamp or format");
                ByteBuffer out=codec.getOutputBuffer(index);
                if(out==null)throw new IOException("Encoder returned no output");
                out.position(info.offset);out.limit(info.offset+info.size);
                muxer.writeSampleData(track,out,info);lastPts=info.presentationTimeUs;written++;
                if(file.length()>2L*1024*1024*1024)throw new IOException("MP4 exceeds 2 GiB limit");
            }
        }finally{codec.releaseOutputBuffer(index,false);}
        return eos;
    }
    void finish()throws IOException{
        if(finished||submitted!=expected||received!=0)throw new IOException("Incomplete video export");
        codec.queueInputBuffer(inputIndex(),0,0,Math.round(submitted*1_000_000.0/fps),MediaCodec.BUFFER_FLAG_END_OF_STREAM);
        long deadline=System.nanoTime()+20_000_000_000L;
        boolean eos=false;while(!eos&&System.nanoTime()<deadline)eos=drain(true);
        if(!eos||written!=expected||!started)throw new IOException("Encoder failed to return all frames");
        muxer.stop();started=false;finished=true;close();
    }
    @Override public void close(){
        if(codec!=null){try{codec.stop();}catch(Exception ignored){}try{codec.release();}catch(Exception ignored){}codec=null;}
        if(muxer!=null){if(started)try{muxer.stop();}catch(Exception ignored){}try{muxer.release();}catch(Exception ignored){}muxer=null;started=false;}
    }
}

package studio.flint.mobile;

import android.media.Image;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaCodecList;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.os.Build;
import java.io.File;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.function.BooleanSupplier;
import java.util.function.DoubleConsumer;

/** Sequential decode, bounded SDR raster, native AVC encode. Preview-only CFR output. */
final class NativeProxyTranscoder {
    static final long MAX_DURATION_US=120_000_000L, MAX_OUTPUT=64L*1024*1024;
    static int even(double n){return Math.max(0,(int)Math.round(n/2)*2);}
    static int[] dimensions(int w,int h,int preset)throws IOException{
        if(w<16||h<16||(preset!=360&&preset!=480&&preset!=720))throw new IOException("Invalid proxy dimensions");
        int cap=(preset*16/9)/2*2;
        double scale=Math.min(1,Math.min((double)preset/Math.min(w,h),(double)cap/Math.max(w,h)));
        int ow=Math.min(w/2*2,Math.min(w>=h?cap:preset,even(w*scale)));
        int oh=Math.min(h/2*2,Math.min(h>=w?cap:preset,even(h*scale)));
        if(ow<16||oh<16||(long)ow*oh>=(long)w*h||Math.abs(Math.log(((double)ow/oh)/((double)w/h)))>.02)throw new IOException("Choose a smaller proxy preset");
        return new int[]{ow,oh};
    }
    private static void check(BooleanSupplier cancelled,long deadline)throws IOException{
        if(cancelled.getAsBoolean())throw new IOException("Proxy generation cancelled");
        if(System.nanoTime()>deadline)throw new IOException("Native proxy generation timed out");
    }
    private static MediaCodec decoder(MediaFormat format,String mime)throws IOException{
        format.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible);
        ArrayList<MediaCodecInfo> candidates=new ArrayList<>();
        for(MediaCodecInfo entry:new MediaCodecList(MediaCodecList.REGULAR_CODECS).getCodecInfos()){
            if(entry.isEncoder())continue;
            try{MediaCodecInfo.CodecCapabilities caps=entry.getCapabilitiesForType(mime);
                boolean flexible=false;for(int color:caps.colorFormats)if(color==MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)flexible=true;
                if(flexible&&caps.isFormatSupported(format))candidates.add(entry);
            }catch(IllegalArgumentException ignored){}
        }
        if(Build.VERSION.SDK_INT>=29)candidates.sort(Comparator.comparingInt(e->e.isHardwareAccelerated()?0:1));
        for(MediaCodecInfo candidate:candidates){
            MediaCodec codec=null;
            try{codec=MediaCodec.createByCodecName(candidate.getName());codec.configure(format,null,null,0);codec.start();return codec;}
            catch(Exception e){if(codec!=null)try{codec.release();}catch(Exception ignored){}}
        }
        throw new IOException("No compatible native video decoder");
    }
    /** Convert top-down, unrotated decoder RGB to the encoder's bottom-up contract. */
    private static byte[] raster(NativeVideoDecoder.Frame f,int w,int h,int rotation)throws IOException{
        byte[] out=new byte[w*h*4];
        int fw=f.width,fh=f.height;
        int rw=rotation==90||rotation==270?fh:fw,rh=rotation==90||rotation==270?fw:fh;
        if(Math.abs(Math.log(((double)rw/rh)/((double)w/h)))>.03)throw new IOException("Decoded proxy aspect changed");
        for(int y=0;y<h;y++)for(int x=0;x<w;x++){
            int rx=(int)((long)x*rw/w),ry=(int)((long)y*rh/h),sx,sy;
            switch(rotation){
                case 90:sx=ry;sy=fh-1-rx;break;
                case 180:sx=fw-1-rx;sy=fh-1-ry;break;
                case 270:sx=fw-1-ry;sy=rx;break;
                default:sx=rx;sy=ry;
            }
            System.arraycopy(f.rgba,(sy*fw+sx)*4,out,((h-1-y)*w+x)*4,4);
        }
        return out;
    }
    static void transcode(File source,File output,int preset,BooleanSupplier cancelled,DoubleConsumer progress)throws IOException{
        MediaExtractor extractor=new MediaExtractor();MediaCodec codec=null;
        NativeVideoEncoder encoder=null;
        long deadline=System.nanoTime()+600_000_000_000L;
        try{
            check(cancelled,deadline);extractor.setDataSource(source.getAbsolutePath());
            int track=-1;MediaFormat format=null;String mime=null;
            for(int i=0;i<extractor.getTrackCount();i++){
                MediaFormat f=extractor.getTrackFormat(i);String m=f.getString(MediaFormat.KEY_MIME);
                if(m!=null&&m.startsWith("video/")){track=i;format=f;mime=m;break;}
            }
            if(track<0||format==null||mime==null)throw new IOException("No video track");
            int sw=format.getInteger(MediaFormat.KEY_WIDTH),sh=format.getInteger(MediaFormat.KEY_HEIGHT);
            if(sw<16||sh<16||sw>4096||sh>4096||(long)sw*sh>3840L*2160)throw new IOException("Native proxy supports sources up to 4K");
            long duration=format.containsKey(MediaFormat.KEY_DURATION)?format.getLong(MediaFormat.KEY_DURATION):0;
            if(duration<100_000||duration>MAX_DURATION_US)throw new IOException("Native proxy supports 0.1–120 second videos");
            int rotation=format.containsKey(MediaFormat.KEY_ROTATION)?format.getInteger(MediaFormat.KEY_ROTATION):0;
            rotation=((rotation%360)+360)%360;
            if(rotation%90!=0)throw new IOException("Unsupported video rotation");
            int fps=30;
            if(format.containsKey(MediaFormat.KEY_FRAME_RATE))try{int rate=format.getInteger(MediaFormat.KEY_FRAME_RATE);if(rate>=12&&rate<=60)fps=rate;}catch(Exception ignored){}
            int[] size=dimensions(rotation==90||rotation==270?sh:sw,rotation==90||rotation==270?sw:sh,preset);
            int w=size[0],h=size[1],count=(int)Math.ceil(duration*fps/1_000_000.0);
            int bitrate=(int)Math.max(250000,Math.min(2500000,Math.min((long)w*h*fps*8/100,source.length()*6_000_000.0/duration)));
            encoder=new NativeVideoEncoder(output,w,h,fps,count,bitrate);
            // Byte-buffer decoding must not apply a display rotation; raster applies it once.
            format.setInteger(MediaFormat.KEY_ROTATION,0);codec=decoder(format,mime);
            extractor.selectTrack(track);
            boolean inputEos=false,outputEos=false;int written=0,decoded=0;
            byte[] previous=null;long origin=-1,last=-1;
            MediaFormat decodedFormat=format;MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
            long stall=System.nanoTime();
            while(!outputEos){
                check(cancelled,deadline);
                if(System.nanoTime()-stall>20_000_000_000L)throw new IOException("Native decoder stalled");
                if(!inputEos){
                    int index=codec.dequeueInputBuffer(1000);
                    if(index>=0){
                        ByteBuffer buffer=codec.getInputBuffer(index);if(buffer==null)throw new IOException("No decoder input");
                        buffer.clear();long pts=extractor.getSampleTime();
                        if(pts<0){codec.queueInputBuffer(index,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);inputEos=true;}
                        else{
                            if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_ENCRYPTED)!=0)throw new IOException("Encrypted video unsupported");
                            if(Build.VERSION.SDK_INT>=28&&extractor.getSampleSize()>buffer.remaining())throw new IOException("Source sample too large");
                            int n=extractor.readSampleData(buffer,0);if(n<0||n>buffer.capacity())throw new IOException("Invalid source sample");
                            codec.queueInputBuffer(index,0,n,pts,0);extractor.advance();
                        }
                    }
                }
                int index=codec.dequeueOutputBuffer(info,10000);
                if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){decodedFormat=codec.getOutputFormat();continue;}
                if(index<0)continue;
                stall=System.nanoTime();
                outputEos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
                try{
                    if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                        if(++decoded>20000)throw new IOException("Source decode frame budget exceeded");
                        long pts=info.presentationTimeUs;
                        if(origin<0)origin=pts;
                        pts-=origin;
                        if(pts<last)throw new IOException("Non-monotonic decoded timestamps");
                        // Hold prior decoded frame until the next presentation timestamp.
                        while(previous!=null&&written<count&&Math.round(written*1_000_000.0/fps)<pts){
                            check(cancelled,deadline);encoder.chunk(previous);encoder.frame(written++);
                            if(output.length()>=Math.min(MAX_OUTPUT,source.length()))throw new IOException("Proxy exceeds size budget");
                            if(written%fps==0)progress.accept(.1+.8*written/count);
                        }
                        if(written<count){
                            try(Image image=codec.getOutputImage(index)){
                                if(image==null)throw new IOException("Decoder did not expose YUV image");
                                previous=raster(NativeVideoDecoder.convert(image,decodedFormat,0,pts,codec.getName(),Math.max(w,h)),w,h,rotation);
                            }
                        }
                        last=pts;
                    }
                }finally{codec.releaseOutputBuffer(index,false);}
            }
            if(previous==null||last<0||duration-last>Math.max(250_000,3_000_000/fps))throw new IOException("Source ended before declared duration");
            while(written<count){
                check(cancelled,deadline);encoder.chunk(previous);encoder.frame(written++);
                if(output.length()>=Math.min(MAX_OUTPUT,source.length()))throw new IOException("Proxy exceeds size budget");
            }
            check(cancelled,deadline);encoder.finish();
            if(output.length()<1||output.length()>MAX_OUTPUT||output.length()>=source.length())throw new IOException("Proxy exceeds size budget");
            progress.accept(.9);
        }catch(IOException e){throw e;}catch(Exception e){throw new IOException("Native proxy transcode failed",e);}
        finally{if(encoder!=null)encoder.close();if(codec!=null){try{codec.stop();}catch(Exception ignored){}try{codec.release();}catch(Exception ignored){}}extractor.release();}
    }
}

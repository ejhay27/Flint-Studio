package studio.flint.mobile;

import android.graphics.Rect;
import android.graphics.ImageFormat;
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

/** Experimental local-file source decoder. Returns the first decoded presentation
 * frame at or after a requested timestamp, not an interpolated or nearest frame.
 * Never silently substitute it for the editor's exact offline sampling. */
final class NativeVideoDecoder {
    private static final int MAX_PIXELS=3840*2160;
    static final class Frame {
        final int width,height,rotation;
        final long timestampUs;
        final byte[] rgba;
        final String codecName;
        Frame(int width,int height,int rotation,long timestampUs,byte[] rgba,String codecName){
            this.width=width;this.height=height;this.rotation=rotation;this.timestampUs=timestampUs;this.rgba=rgba;this.codecName=codecName;
        }
    }
    private static final class PlaneReader {
        final ByteBuffer data;
        final int offset,row,pixel;
        PlaneReader(Image.Plane p){data=p.getBuffer();offset=data.position();row=p.getRowStride();pixel=p.getPixelStride();}
        int get(int x,int y)throws IOException{
            long index=(long)offset+(long)y*row+(long)x*pixel;
            if(index<0||index>=data.limit())throw new IOException("Invalid decoded plane layout");
            return data.get((int)index)&255;
        }
    }
    private static int clamp(int v){return Math.max(0,Math.min(255,v));}
    private static Frame convert(Image image,MediaFormat output,int rotation,long pts,String codecName,int maxSide)throws IOException{
        if(image.getFormat()!=ImageFormat.YUV_420_888)throw new IOException("Unsupported decoded pixel format");
        Rect crop=image.getCropRect();
        int width=crop.width(),height=crop.height();
        if(width<1||height<1||(long)width*height>MAX_PIXELS||crop.left<0||crop.top<0||crop.right>image.getWidth()||crop.bottom>image.getHeight())
            throw new IOException("Unsupported decoded image dimensions");
        int standard=output.containsKey(MediaFormat.KEY_COLOR_STANDARD)?output.getInteger(MediaFormat.KEY_COLOR_STANDARD):0;
        int transfer=output.containsKey(MediaFormat.KEY_COLOR_TRANSFER)?output.getInteger(MediaFormat.KEY_COLOR_TRANSFER):0;
        if(standard==MediaFormat.COLOR_STANDARD_BT2020||transfer==MediaFormat.COLOR_TRANSFER_ST2084||transfer==MediaFormat.COLOR_TRANSFER_HLG)
            throw new IOException("Native SDR decoder does not support HDR/BT.2020");
        boolean full=output.containsKey(MediaFormat.KEY_COLOR_RANGE)&&output.getInteger(MediaFormat.KEY_COLOR_RANGE)==MediaFormat.COLOR_RANGE_FULL;
        boolean bt709=standard==MediaFormat.COLOR_STANDARD_BT709||(standard==0&&width>=1280);
        Image.Plane[] planes=image.getPlanes();
        if(planes.length!=3)throw new IOException("Expected three YUV planes");
        PlaneReader y=new PlaneReader(planes[0]),u=new PlaneReader(planes[1]),v=new PlaneReader(planes[2]);
        double scale=Math.min(1.0,(double)maxSide/Math.max(width,height));
        int w=Math.max(1,(int)Math.round(width*scale)),h=Math.max(1,(int)Math.round(height*scale));
        byte[] rgba=new byte[Math.multiplyExact(Math.multiplyExact(w,h),4)];
        // Explicit top-down SDR RGB. Preserve rotation metadata for the caller.
        for(int dy=0;dy<h;dy++)for(int dx=0;dx<w;dx++){
            int sx=crop.left+Math.min(width-1,(int)((long)dx*width/w));
            int sy=crop.top+Math.min(height-1,(int)((long)dy*height/h));
            int yy=y.get(sx,sy),cb=u.get(sx/2,sy/2)-128,cr=v.get(sx/2,sy/2)-128;
            int l=full?256*yy:298*Math.max(0,yy-16);
            int r,g,b;
            if(full){r=(l+(bt709?403:359)*cr+128)>>8;g=(l-(bt709?48:88)*cb-(bt709?120:183)*cr+128)>>8;b=(l+(bt709?475:454)*cb+128)>>8;}
            else{r=(l+(bt709?459:409)*cr+128)>>8;g=(l-(bt709?55:100)*cb-(bt709?136:208)*cr+128)>>8;b=(l+(bt709?541:516)*cb+128)>>8;}
            int i=(dy*w+dx)*4;rgba[i]=(byte)clamp(r);rgba[i+1]=(byte)clamp(g);rgba[i+2]=(byte)clamp(b);rgba[i+3]=(byte)255;
        }
        return new Frame(w,h,rotation,pts,rgba,codecName);
    }
    static Frame decode(File source,long targetUs,int maxSide)throws IOException{
        if(!source.isFile()||targetUs<0||targetUs>86400L*1000000||maxSide<16||maxSide>1280)throw new IOException("Invalid native source request");
        MediaExtractor extractor=new MediaExtractor();MediaCodec codec=null;
        try{
            extractor.setDataSource(source.getAbsolutePath());
            int track=-1;MediaFormat format=null;String mime=null;
            for(int i=0;i<extractor.getTrackCount();i++){
                MediaFormat f=extractor.getTrackFormat(i);String m=f.getString(MediaFormat.KEY_MIME);
                if(m!=null&&m.startsWith("video/")){track=i;format=f;mime=m;break;}
            }
            if(track<0||format==null||mime==null)throw new IOException("No source video track");
            int width=format.getInteger(MediaFormat.KEY_WIDTH),height=format.getInteger(MediaFormat.KEY_HEIGHT);
            if(width<1||height<1||width>4096||height>4096||(long)width*height>MAX_PIXELS)throw new IOException("Source exceeds native decoder limit");
            int rotation=format.containsKey(MediaFormat.KEY_ROTATION)?format.getInteger(MediaFormat.KEY_ROTATION):0;
            if(format.containsKey(MediaFormat.KEY_DURATION)&&targetUs>=format.getLong(MediaFormat.KEY_DURATION))throw new IOException("Timestamp outside source");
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
                MediaCodec next=null;
                try{next=MediaCodec.createByCodecName(candidate.getName());next.configure(format,null,null,0);next.start();codec=next;break;}
                catch(Exception e){if(next!=null)try{next.release();}catch(Exception ignored){}}
            }
            if(codec==null)throw new IOException("No compatible native source decoder");
            extractor.selectTrack(track);extractor.seekTo(targetUs,MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            boolean inputEos=false;int submitted=0,decoded=0;
            MediaCodec.BufferInfo info=new MediaCodec.BufferInfo();
            MediaFormat output=format;
            long deadline=System.nanoTime()+15_000_000_000L;
            while(System.nanoTime()<deadline&&decoded<1200){
                if(!inputEos){
                    int index=codec.dequeueInputBuffer(1000);
                    if(index>=0){
                        ByteBuffer b=codec.getInputBuffer(index);if(b==null)throw new IOException("No decoder input buffer");
                        b.clear();long pts=extractor.getSampleTime();
                        if(pts<0){codec.queueInputBuffer(index,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);inputEos=true;}
                        else{
                            if(++submitted>1200)throw new IOException("Source seek exceeds decode budget");
                            if((extractor.getSampleFlags()&MediaExtractor.SAMPLE_FLAG_ENCRYPTED)!=0)throw new IOException("Encrypted media unsupported");
                            if(Build.VERSION.SDK_INT>=28&&extractor.getSampleSize()>b.remaining())throw new IOException("Source packet exceeds decoder buffer");
                            int n=extractor.readSampleData(b,0);if(n<0||n>b.capacity())throw new IOException("Invalid compressed source sample");
                            codec.queueInputBuffer(index,0,n,pts,0);extractor.advance();
                        }
                    }
                }
                int index=codec.dequeueOutputBuffer(info,10000);
                if(index==MediaCodec.INFO_OUTPUT_FORMAT_CHANGED){output=codec.getOutputFormat();continue;}
                if(index<0)continue;
                boolean eos=(info.flags&MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0;
                try{
                    if(info.size>0&&(info.flags&MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
                        decoded++;
                        if(info.presentationTimeUs>=targetUs){
                            try(Image image=codec.getOutputImage(index)){
                                if(image==null)throw new IOException("Native decoder did not expose a YUV image");
                                return convert(image,output,rotation,info.presentationTimeUs,codec.getName(),maxSide);
                            }
                        }
                    }
                }finally{codec.releaseOutputBuffer(index,false);}
                if(eos)break;
            }
            throw new IOException("No decoded frame at or after requested timestamp within budget");
        }catch(IOException e){throw e;}
        catch(Exception e){throw new IOException("Native video decoding failed",e);}
        finally{if(codec!=null){try{codec.stop();}catch(Exception ignored){}try{codec.release();}catch(Exception ignored){}}extractor.release();}
    }
}

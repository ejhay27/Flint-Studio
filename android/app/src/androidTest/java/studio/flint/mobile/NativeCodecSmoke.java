package studio.flint.mobile;

import android.app.Activity;
import android.app.Instrumentation;
import android.os.Bundle;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import java.io.File;
import java.util.Arrays;

/** Dependency-free instrumentation smoke test. Run using adb am instrument -w. */
public final class NativeCodecSmoke extends Instrumentation {
    private Bundle options;
    @Override public void onCreate(Bundle arguments){super.onCreate(arguments);options=arguments==null?new Bundle():arguments;start();}
    @Override public void onStart(){
        Bundle result=new Bundle();
        File video=null,audio=null,combined=null;
        try{
            if("editor".equals(options.getString("mode"))){
                String layout=options.getString("layout","phone");
                if(!"phone".equals(layout)&&!"tablet".equals(layout))throw new AssertionError("Unknown editor test layout");
                new EditorSmoke(this).run(layout);
                result.putString("stream","\nPASS: Android editor "+layout+" launch and persistence.\n");
                finish(Activity.RESULT_OK,result);return;
            }
            if("proxy".equals(options.getString("mode"))){
                runProxySmoke();
                result.putString("stream","\nPASS: Native proxy dimensions, timing, color and cancellation.\n");
                finish(Activity.RESULT_OK,result);return;
            }
            File cache=getTargetContext().getCacheDir();
            video=File.createTempFile("flint-test-video-",".mp4",cache);
            audio=File.createTempFile("flint-test-audio-",".mp4",cache);
            combined=File.createTempFile("flint-test-av-",".mp4",cache);
            try(NativeVideoEncoder e=new NativeVideoEncoder(video,64,64,8,8,1000000)){
                byte[] pixels=new byte[64*64*4];
                for(int frame=0;frame<8;frame++){
                    for(int p=0;p<pixels.length;p+=4){pixels[p]=(byte)(frame<4?220:20);pixels[p+1]=30;pixels[p+2]=(byte)(frame<4?20:220);pixels[p+3]=(byte)255;}
                    e.chunk(pixels);e.frame(frame);
                }
                e.finish();
            }
            try(NativeAudioEncoder e=new NativeAudioEncoder(audio,48000)){
                // One second of silent PCM validates AAC stream timing without device audio output.
                byte[] pcm=new byte[4800*4];
                for(int i=0;i<10;i++)e.chunk(pcm);
                e.finish();
            }
            NativeAudioEncoder.combine(video,audio,combined,1000000);
            NativeVideoDecoder.Frame early=NativeVideoDecoder.decode(combined,0,64);
            NativeVideoDecoder.Frame late=NativeVideoDecoder.decode(combined,500000,64);
            if(early.timestampUs<0||late.timestampUs<500000||late.timestampUs>625000||late.width!=64||late.height!=64)
                throw new AssertionError("Unexpected decoded source timestamp or dimensions");
            int p=(32*64+32)*4;
            if((early.rgba[p]&255)<150||(late.rgba[p+2]&255)<150||(late.rgba[p]&255)>90)
                throw new AssertionError("Decoded colors or frame selection incorrect");
            MediaExtractor ex=new MediaExtractor();
            try{
                ex.setDataSource(combined.getAbsolutePath());
                boolean avc=false,aac=false;
                for(int i=0;i<ex.getTrackCount();i++){
                    MediaFormat f=ex.getTrackFormat(i);String mime=f.getString(MediaFormat.KEY_MIME);
                    if("video/avc".equals(mime))avc=true;
                    if("audio/mp4a-latm".equals(mime))aac=true;
                    if(("video/avc".equals(mime)||"audio/mp4a-latm".equals(mime))&&f.containsKey(MediaFormat.KEY_DURATION)){
                        long duration=f.getLong(MediaFormat.KEY_DURATION);
                        if(Math.abs(duration-1000000)>125000)throw new AssertionError("A/V duration outside smoke tolerance: "+duration);
                    }
                }
                if(!avc||!aac)throw new AssertionError("Missing native A/V track");
            }finally{ex.release();}
            runGallerySmoke();
            result.putString("stream","\nPASS: Native AVC/AAC encoding, remux, source frame timing, colors and MediaStore lifecycle.\n");
            finish(Activity.RESULT_OK,result);
        }catch(Throwable e){
            result.putString("stream","\nFAIL: "+android.util.Log.getStackTraceString(e)+"\n");
            finish(Activity.RESULT_CANCELED,result);
        }finally{for(File file:Arrays.asList(video,audio,combined))if(file!=null)file.delete();}
    }
    private void runGallerySmoke()throws Exception{
        if(android.os.Build.VERSION.SDK_INT<29)return;
        android.content.ContentResolver resolver=getTargetContext().getContentResolver();
        android.net.Uri uri=null;
        android.graphics.Bitmap bitmap=android.graphics.Bitmap.createBitmap(2,2,android.graphics.Bitmap.Config.ARGB_8888);
        try{
            uri=GalleryExport.begin(resolver,"flint-smoke-"+java.util.UUID.randomUUID()+".png","image/png");
            try(java.io.OutputStream out=resolver.openOutputStream(uri,"wt")){
                if(out==null||!bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG,100,out))throw new AssertionError("Cannot write test PNG");
            }
            GalleryExport.publish(resolver,uri);
            try(android.database.Cursor cursor=resolver.query(uri,new String[]{android.provider.MediaStore.MediaColumns.IS_PENDING},null,null,null)){
                if(cursor==null||!cursor.moveToFirst()||cursor.getInt(0)!=0)throw new AssertionError("Media item not published");
            }
            try(java.io.InputStream in=resolver.openInputStream(uri)){
                if(in==null||in.read()!=137)throw new AssertionError("Published PNG bytes missing");
            }
        }finally{bitmap.recycle();GalleryExport.discard(resolver,uri);}
        android.net.Uri abandoned=GalleryExport.begin(resolver,"flint-abort-"+java.util.UUID.randomUUID()+".png","image/png");
        GalleryExport.discard(resolver,abandoned);
        try(android.database.Cursor cursor=resolver.query(abandoned,new String[]{android.provider.MediaStore.MediaColumns._ID},null,null,null)){
            if(cursor!=null&&cursor.moveToFirst())throw new AssertionError("Abandoned media was retained");
        }
    }
    private void runProxySmoke()throws Exception{
        File cache=getTargetContext().getCacheDir();
        File original=File.createTempFile("flint-proxy-test-source-",".mp4",cache),proxy=File.createTempFile("flint-proxy-test-output-",".mp4",cache);
        try{
            int[] landscape=NativeProxyTranscoder.dimensions(1920,1080,480),portrait=NativeProxyTranscoder.dimensions(1080,1920,480);
            if(landscape[0]!=852||landscape[1]!=480||portrait[0]!=480||portrait[1]!=852)throw new AssertionError("Incorrect proxy dimensions");
            try(NativeVideoEncoder e=new NativeVideoEncoder(original,1280,720,24,24,8000000)){
                byte[] pixels=new byte[1280*720*4];java.util.Random random=new java.util.Random(7);
                for(int frame=0;frame<24;frame++){
                    for(int p=0;p<pixels.length;p+=4){int noise=random.nextInt(70);pixels[p]=(byte)(frame<12?180+noise:noise);pixels[p+1]=(byte)noise;pixels[p+2]=(byte)(frame<12?noise:180+noise);pixels[p+3]=(byte)255;}
                    e.chunk(pixels);e.frame(frame);
                }
                e.finish();
            }
            boolean cancelled=false;try{NativeProxyTranscoder.transcode(original,proxy,360,()->true,p->{});}catch(java.io.IOException e){cancelled=e.getMessage().contains("cancelled");}
            if(!cancelled)throw new AssertionError("Cancellation not honored");
            NativeProxyTranscoder.transcode(original,proxy,360,()->false,p->{});
            if(proxy.length()<=0||proxy.length()>=original.length())throw new AssertionError("Proxy not smaller");
            NativeVideoDecoder.Frame early=NativeVideoDecoder.decode(proxy,0,640),late=NativeVideoDecoder.decode(proxy,500000,640);
            if(early.width!=640||early.height!=360||late.timestampUs<500000||late.timestampUs>600000)throw new AssertionError("Unexpected proxy dimensions or timing");
            int center=(180*640+320)*4;
            if((early.rgba[center]&255)<120||(late.rgba[center+2]&255)<120)throw new AssertionError("Proxy colors incorrect");
        }finally{original.delete();proxy.delete();}
    }

}

package studio.flint.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewFeature;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;
import org.json.JSONObject;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Origin checks are done by MainActivity. One active export; worker owns the codec. */
final class NativeVideoBridge {
    static final int PICK_OUTPUT=102;
    private final Activity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private NativeVideoEncoder encoder;
    private File temp,audioTemp,combinedTemp;
    private NativeAudioEncoder audio;
    private boolean audioReady;
    private long durationUs;
    private boolean busy,active,closed,galleryOutput;
    private String pendingId,name;
    private JavaScriptReplyProxy pendingReply;
    NativeVideoBridge(Activity a){activity=a;}
    boolean active(){return active;}
    private void respond(JavaScriptReplyProxy reply,String id,boolean ok,String message){
        if(closed)return;
        try{JSONObject o=new JSONObject().put("id",id).put("ok",ok).put("binary",WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER));if(message!=null)o.put(ok?"detail":"error",message);reply.postMessage(o.toString());}catch(Exception ignored){}
    }
    private void cleanup(){
        if(encoder!=null){encoder.close();encoder=null;}
        if(audio!=null){audio.close();audio=null;}
        if(temp!=null){temp.delete();temp=null;}
        if(audioTemp!=null){audioTemp.delete();audioTemp=null;}
        if(combinedTemp!=null){combinedTemp.delete();combinedTemp=null;}
        audioReady=false;
    }
    private interface Work {String run()throws Exception;}
    private void task(JavaScriptReplyProxy reply,String id,Work work,boolean pick){
        busy=true;
        worker.execute(()->{
            String detail=null,error=null;
            try{detail=work.run();}catch(Exception e){error=e.getMessage()==null?"Native export failed":e.getMessage();cleanup();}
            final String d=detail,err=error;
            activity.runOnUiThread(()->{
                if(closed)return;
                busy=false;
                if(err!=null){active=false;respond(reply,id,false,err);return;}
                if(!pick){if("Saved to gallery".equals(d))active=false;respond(reply,id,true,d);return;}
                pendingId=id;pendingReply=reply;
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType("video/mp4");intent.putExtra(Intent.EXTRA_TITLE,name);
                try{activity.startActivityForResult(intent,PICK_OUTPUT);}
                catch(Exception e){pendingReply=null;active=false;worker.execute(this::cleanup);respond(reply,id,false,"Cannot open destination picker");}
            });
        });
    }
    /** 8-byte LE header: request ID, stream kind (1 video / 2 audio).
     * One acknowledged binary chunk at a time. No base64 encoding/decoding. */
    void binary(byte[] packet,JavaScriptReplyProxy reply,boolean otherBusy){
        String id="";
        try{
            if(packet==null||packet.length<9||packet.length>8+512*1024)throw new IOException("Invalid binary codec packet");
            ByteBuffer header=ByteBuffer.wrap(packet).order(ByteOrder.LITTLE_ENDIAN);
            id=Long.toString(Integer.toUnsignedLong(header.getInt()));
            int kind=header.getInt();
            if(closed||busy||pendingReply!=null||otherBusy||!active)throw new IOException("Codec busy or inactive");
            if(kind!=1&&kind!=2)throw new IOException("Unknown binary stream");
            if(kind==1&&!audioReady||kind==2&&audioReady)throw new IOException("Incorrect audio/video phase");
            byte[] bytes=Arrays.copyOfRange(packet,8,packet.length);
            task(reply,id,()->{if(kind==1)encoder.chunk(bytes);else audio.chunk(bytes);return null;},false);
        }catch(Exception e){respond(reply,id,false,e.getMessage());}
    }
    void message(String raw,JavaScriptReplyProxy reply){
        String id="";
        try{
            if(closed||raw==null||raw.length()>200000)throw new IOException("Invalid codec message");
            JSONObject m=new JSONObject(raw);id=m.getString("id");String op=m.getString("op");
            if(id.length()>64||busy||pendingReply!=null)throw new IOException("Codec busy");
            final String request=id;
            if("begin".equals(op)){
                if(active)throw new IOException("Another native export is active");
                name=m.getString("name").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_");
                if(name.isEmpty()||name.length()>180)throw new IOException("Invalid filename");
                int w=m.getInt("width"),h=m.getInt("height"),count=m.getInt("count"),bitrate=m.getInt("bitrate");double fps=m.getDouble("fps");
                final int samples=m.optInt("audioSamples",0);
                if(samples<0||samples>NativeAudioEncoder.RATE*600||!Double.isFinite(fps)||fps<=0||count<=0||Math.abs(samples-Math.round(count/fps*NativeAudioEncoder.RATE))>1&&samples!=0)throw new IOException("Invalid audio/video duration");
                galleryOutput=m.optBoolean("gallery",false)&&GalleryExport.supported("video/mp4");
                active=true;
                task(reply,request,()->{
                    temp=File.createTempFile("flint-native-",".mp4",activity.getCacheDir());
                    encoder=new NativeVideoEncoder(temp,w,h,fps,count,bitrate);
                    durationUs=Math.round(count*1000000.0/fps);audioReady=samples==0;
                    if(samples>0){audioTemp=File.createTempFile("flint-audio-",".mp4",activity.getCacheDir());audio=new NativeAudioEncoder(audioTemp,samples);}
                    return encoder.codecName;
                },false);
            }else{
                if(!active)throw new IOException("No active native export");
                switch(op){
                    case "audioChunk":{
                        if(audioReady)throw new IOException("Audio already finished");
                        byte[] bytes=Base64.decode(m.getString("data"),Base64.NO_WRAP);
                        if(bytes.length>128*1024)throw new IOException("PCM chunk too large");
                        task(reply,request,()->{audio.chunk(bytes);return null;},false);break;
                    }
                    case "audioFinish":
                        if(audioReady)throw new IOException("Audio already finished");
                        task(reply,request,()->{audio.finish();audio=null;audioReady=true;return null;},false);break;
                    case "chunk":{
                        if(!audioReady)throw new IOException("Finish audio before video");
                        byte[] bytes=Base64.decode(m.getString("data"),Base64.NO_WRAP);
                        if(bytes.length>128*1024)throw new IOException("Codec chunk too large");
                        task(reply,request,()->{encoder.chunk(bytes);return null;},false);break;
                    }
                    case "frame":{
                        int index=m.getInt("index");task(reply,request,()->{encoder.frame(index);return null;},false);break;
                    }
                    case "finish":
                        if(!audioReady)throw new IOException("Incomplete audio stream");
                        task(reply,request,()->{encoder.finish();encoder=null;if(audioTemp!=null){combinedTemp=File.createTempFile("flint-av-",".mp4",activity.getCacheDir());NativeAudioEncoder.combine(temp,audioTemp,combinedTemp,durationUs);temp.delete();audioTemp.delete();}if(galleryOutput){GalleryExport.copy(activity.getContentResolver(),combinedTemp!=null?combinedTemp:temp,name,"video/mp4");cleanup();return "Saved to gallery";}return null;},!galleryOutput);break;
                    case "abort":
                        busy=true;worker.execute(()->{cleanup();activity.runOnUiThread(()->{if(closed)return;active=false;busy=false;respond(reply,request,true,null);});});break;
                    default:throw new IOException("Unknown codec operation");
                }
            }
        }catch(Exception e){respond(reply,id,false,e.getMessage());}
    }
    void onResult(int result,Intent data){
        JavaScriptReplyProxy reply=pendingReply;String id=pendingId;pendingReply=null;pendingId=null;
        if(reply==null)return;
        Uri uri=result==Activity.RESULT_OK&&data!=null?data.getData():null;
        busy=true;
        worker.execute(()->{
            String failure=null;
            try{
                if(uri==null)throw new IOException("Save cancelled");
                try(InputStream in=new FileInputStream(combinedTemp!=null?combinedTemp:temp);OutputStream out=activity.getContentResolver().openOutputStream(uri,"wt")){
                    if(out==null)throw new IOException("Cannot open destination");
                    byte[] buffer=new byte[128*1024];int n;while((n=in.read(buffer))!=-1)out.write(buffer,0,n);out.flush();
                }
            }catch(Exception e){failure=e.getMessage()==null?"Save failed; output may be incomplete":e.getMessage();}
            finally{cleanup();}
            final String err=failure;
            activity.runOnUiThread(()->{if(closed)return;busy=false;active=false;respond(reply,id,err==null,err);});
        });
    }
    void close(){closed=true;worker.execute(this::cleanup);worker.shutdown();}
}

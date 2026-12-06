package studio.flint.mobile;

import android.app.Activity;
import android.util.Base64;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** One source preview at a time, from an explicitly supplied local Blob.
 * Temporary compressed source and returned RGBA are never persisted. */
final class NativeSourceBridge {
    private static final long MAX_SOURCE=128L*1024*1024;
    private static final int CHUNK=128*1024;
    private final Activity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private boolean active,busy,closed;
    private File temp;
    private OutputStream out;
    private long size,written;
    private NativeVideoDecoder.Frame frame;
    NativeSourceBridge(Activity a){activity=a;}
    boolean active(){return active;}
    private void cleanup(){
        if(out!=null){try{out.close();}catch(IOException ignored){}out=null;}
        if(temp!=null){temp.delete();temp=null;}
        frame=null;written=0;size=0;
    }
    private void reply(JavaScriptReplyProxy proxy,String id,JSONObject result,String error){
        if(closed)return;
        try{JSONObject r=result==null?new JSONObject():result;r.put("id",id).put("ok",error==null);if(error!=null)r.put("error",error);proxy.postMessage(r.toString());}catch(Exception ignored){}
    }
    private interface Work{JSONObject run()throws Exception;}
    private void task(String id,JavaScriptReplyProxy proxy,Work work,boolean end){
        busy=true;
        worker.execute(()->{
            JSONObject result=null;String error=null;
            try{result=work.run();if(end)cleanup();}
            catch(Exception e){cleanup();error=e.getMessage()==null?"Native source decode failed":e.getMessage();}
            final JSONObject data=result;final String failure=error;
            activity.runOnUiThread(()->{if(closed)return;busy=false;if(end||failure!=null)active=false;reply(proxy,id,data,failure);});
        });
    }
    void message(String raw,JavaScriptReplyProxy proxy,boolean otherBusy){
        String id="";
        try{
            if(raw==null||raw.length()>200000||closed)throw new IOException("Invalid native source request");
            JSONObject m=new JSONObject(raw);id=m.getString("id");String op=m.getString("op");
            if(id.length()>64||busy||otherBusy)throw new IOException("Native media worker busy");
            if("begin".equals(op)){
                if(active)throw new IOException("Source preview already active");
                long bytes=m.getLong("size");if(bytes<1||bytes>MAX_SOURCE)throw new IOException("Native source preview limit is 128 MiB");
                active=true;
                task(id,proxy,()->{temp=File.createTempFile("flint-source-",".media",activity.getCacheDir());out=new BufferedOutputStream(new FileOutputStream(temp));size=bytes;written=0;return null;},false);
                return;
            }
            if(!active)throw new IOException("No native source preview");
            switch(op){
                case "chunk":{
                    byte[] data=Base64.decode(m.getString("data"),Base64.NO_WRAP);
                    if(data.length<1||data.length>CHUNK)throw new IOException("Invalid source chunk");
                    task(id,proxy,()->{if(out==null||data.length>size-written)throw new IOException("Invalid source length");out.write(data);written+=data.length;return null;},false);break;
                }
                case "decode":{
                    long target=m.getLong("timestampUs");int maxSide=m.getInt("maxSide");
                    task(id,proxy,()->{
                        if(out==null||written!=size)throw new IOException("Incomplete compressed source");
                        out.close();out=null;frame=NativeVideoDecoder.decode(temp,target,maxSide);temp.delete();temp=null;
                        return new JSONObject().put("width",frame.width).put("height",frame.height).put("rotation",frame.rotation).put("timestampUs",frame.timestampUs).put("codec",frame.codecName).put("length",frame.rgba.length);
                    },false);break;
                }
                case "read":{
                    int offset=m.getInt("offset");
                    task(id,proxy,()->{if(frame==null||offset<0||offset>=frame.rgba.length)throw new IOException("Invalid decoded offset");int n=Math.min(CHUNK,frame.rgba.length-offset);return new JSONObject().put("data",Base64.encodeToString(frame.rgba,offset,n,Base64.NO_WRAP));},false);break;
                }
                case "release":
                    task(id,proxy,()->null,true);break;
                default:throw new IOException("Unknown source operation");
            }
        }catch(Exception e){reply(proxy,id,null,e.getMessage()==null?"Native source request failed":e.getMessage());}
    }
    void close(){closed=true;worker.execute(this::cleanup);worker.shutdown();}
}

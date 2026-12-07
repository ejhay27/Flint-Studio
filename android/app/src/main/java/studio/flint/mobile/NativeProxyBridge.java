package studio.flint.mobile;

import android.app.Activity;
import android.util.Base64;
import androidx.webkit.JavaScriptReplyProxy;
import org.json.JSONObject;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** One local proxy session; worker owns files and codec. No document picker. */
final class NativeProxyBridge {
    static final long MAX_SOURCE=256L*1024*1024;
    private static final int CHUNK=128*1024;
    private final Activity activity;
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private volatile boolean cancelled,closed;
    private boolean active,busy;
    private File source,output;
    private OutputStream sink;
    private long size,written;
    NativeProxyBridge(Activity a){activity=a;}
    boolean active(){return active;}
    private void cleanup(){
        if(sink!=null){try{sink.close();}catch(IOException ignored){}sink=null;}
        if(source!=null){source.delete();source=null;}
        if(output!=null){output.delete();output=null;}
        size=written=0;
    }
    private void reply(JavaScriptReplyProxy proxy,String id,JSONObject data,String error){
        if(closed)return;
        try{JSONObject r=data==null?new JSONObject():data;r.put("id",id).put("ok",error==null);if(error!=null)r.put("error",error);proxy.postMessage(r.toString());}catch(Exception ignored){}
    }
    private interface Work{JSONObject run()throws Exception;}
    private void task(String id,JavaScriptReplyProxy proxy,Work work,boolean end){
        busy=true;
        worker.execute(()->{
            JSONObject result=null;String error=null;
            try{result=work.run();if(end)cleanup();}
            catch(Exception e){cleanup();error=e.getMessage()==null?"Native proxy failed":e.getMessage();}
            final JSONObject data=result;final String failure=error;
            activity.runOnUiThread(()->{
                if(closed)return;
                busy=false;
                if(end||failure!=null)active=false;
                if(cancelled&&active){active=false;worker.execute(this::cleanup);reply(proxy,id,null,"Proxy generation cancelled");}
                else reply(proxy,id,data,failure);
            });
        });
    }
    void cancel(){
        cancelled=true;
        if(active&&!busy){active=false;worker.execute(this::cleanup);}
    }
    void message(String raw,JavaScriptReplyProxy proxy,boolean otherBusy){
        String id="";
        try{
            if(raw==null||raw.length()>200000||closed)throw new IOException("Invalid native proxy request");
            JSONObject m=new JSONObject(raw);id=m.getString("id");String op=m.getString("op");
            if(id.length()>64)throw new IOException("Invalid request ID");
            if("cancel".equals(op)){cancel();reply(proxy,id,null,null);return;}
            if(busy||otherBusy)throw new IOException("Native media worker busy");
            final String request=id;
            if("begin".equals(op)){
                if(active)throw new IOException("Proxy already active");
                long bytes=m.getLong("size");if(bytes<1||bytes>MAX_SOURCE)throw new IOException("Native proxy source limit is 256 MiB");
                if(activity.getCacheDir().getUsableSpace()<bytes+NativeProxyTranscoder.MAX_OUTPUT+32L*1024*1024)throw new IOException("Insufficient temporary storage");
                cancelled=false;active=true;
                task(id,proxy,()->{source=File.createTempFile("flint-proxy-source-",".media",activity.getCacheDir());sink=new BufferedOutputStream(new FileOutputStream(source));size=bytes;written=0;return null;},false);
                return;
            }
            if(!active||cancelled)throw new IOException("No active native proxy");
            switch(op){
                case "chunk":{
                    byte[] data=Base64.decode(m.getString("data"),Base64.NO_WRAP);
                    if(data.length<1||data.length>CHUNK)throw new IOException("Invalid source chunk");
                    task(id,proxy,()->{if(sink==null||data.length>size-written)throw new IOException("Invalid source length");sink.write(data);written+=data.length;return null;},false);break;
                }
                case "transcode":{
                    int preset=m.getInt("preset");
                    task(id,proxy,()->{
                        if(sink==null||written!=size)throw new IOException("Incomplete original video");
                        sink.close();sink=null;output=File.createTempFile("flint-proxy-output-",".mp4",activity.getCacheDir());
                        NativeProxyTranscoder.transcode(source,output,preset,()->cancelled||closed,p->activity.runOnUiThread(()->{
                            if(!closed&&!cancelled)try{reply(proxy,request,new JSONObject().put("progress",p),null);}catch(Exception ignored){}
                        }));
                        source.delete();source=null;
                        return new JSONObject().put("size",output.length());
                    },false);break;
                }
                case "read":{
                    long offset=m.getLong("offset");
                    task(id,proxy,()->{
                        if(output==null||offset<0||offset>=output.length())throw new IOException("Invalid proxy read offset");
                        int n=(int)Math.min(CHUNK,output.length()-offset);byte[] data=new byte[n];
                        try(RandomAccessFile file=new RandomAccessFile(output,"r")){file.seek(offset);file.readFully(data);}
                        return new JSONObject().put("data",Base64.encodeToString(data,Base64.NO_WRAP));
                    },false);break;
                }
                case "release":task(id,proxy,()->null,true);break;
                default:throw new IOException("Unknown native proxy operation");
            }
        }catch(Exception e){reply(proxy,id,null,e.getMessage()==null?"Native proxy request failed":e.getMessage());}
    }
    void close(){cancelled=true;closed=true;worker.execute(this::cleanup);worker.shutdown();}
}

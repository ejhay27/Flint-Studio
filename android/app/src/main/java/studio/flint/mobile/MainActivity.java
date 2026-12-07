package studio.flint.mobile;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.webkit.WebMessageCompat;
import org.json.JSONObject;
import java.io.*;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Offline editor host. Only bundled pages may invoke the narrowly scoped save bridge. */
public final class MainActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final int PICK_FILES = 100, SAVE_FILE = 101, MIC_PERMISSION = 103;
    private PermissionRequest microphoneRequest;
    private boolean foreground;
    private static final int MAX_CHUNK = 128 * 1024;
    private static final long MAX_SAVE = 2L * 1024 * 1024 * 1024;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private SaveSession save;
    private NativeVideoBridge videoBridge;
    private NativeSourceBridge sourceBridge;
    private NativeProxyBridge proxyBridge;
    private boolean destroyed;
    private PowerManager power;
    private PowerManager.OnThermalStatusChangedListener thermalListener;
    private void publishThermalStatus(int status){
        if(web==null||destroyed||status<0||status>6)return;
        if(status>=3&&proxyBridge!=null)proxyBridge.cancel();
        web.evaluateJavascript("window.flintThermalStatus="+status+";window.dispatchEvent(new Event('flint:thermal'));",null);
    }
    private void publishCurrentThermalStatus(){
        if(Build.VERSION.SDK_INT>=29&&power!=null)try{publishThermalStatus(power.getCurrentThermalStatus());}catch(RuntimeException ignored){}
    }
    private static final class SaveSession {
        final long size;
        final String id;
        final JavaScriptReplyProxy beginReply;
        OutputStream out;
        Uri galleryUri;
        long written;
        boolean busy;
        SaveSession(long size, String id, JavaScriptReplyProxy reply) {
            this.size=size; this.id=id; this.beginReply=reply;
        }
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        // Only delete our own abandoned cache intermediates, never user documents.
        io.execute(()->{
            File[] files=getCacheDir().listFiles();
            if(files==null)return;
            long cutoff=System.currentTimeMillis()-24L*60*60*1000;
            for(File f:files){
                String n=f.getName();
                if(f.isFile()&&f.lastModified()<cutoff&&
                    (n.startsWith("flint-native-")||n.startsWith("flint-audio-")||n.startsWith("flint-av-")||n.startsWith("flint-source-")))f.delete();
            }
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(17,19,21));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                android.graphics.Insets ime=insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));
                return WindowInsets.CONSUMED;
            });
        }
        web=new WebView(this);
        web.setBackgroundColor(Color.rgb(17,19,21));
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(root);
        WebView.setWebContentsDebuggingEnabled(false);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setBuiltInZoomControls(false);
        WebViewAssetLoader assets=new WebViewAssetLoader.Builder()
            .addPathHandler("/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                Uri uri=r.getUrl();
                if (isLocal(uri)) {
                    WebResourceResponse result=assets.shouldInterceptRequest(uri);
                    if(result!=null)return result;
                }
                // No remote networking. Blob/data resources are handled by WebView.
                if ("http".equals(uri.getScheme()) || "https".equals(uri.getScheme()))
                    return new WebResourceResponse("text/plain","UTF-8",404,"Not found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
                return null;
            }
            @Override public void onPageFinished(WebView v,String url){super.onPageFinished(v,url);if(web==v&&isLocal(Uri.parse(url)))publishCurrentThermalStatus();}
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return !isLocal(r.getUrl());}
            @Override public boolean onRenderProcessGone(WebView v,RenderProcessGoneDetail detail){
                // A crashed WebView must be detached and destroyed, not reused.
                if(web==v){android.view.ViewParent parent=v.getParent();if(parent instanceof android.view.ViewGroup)((android.view.ViewGroup)parent).removeView(v);v.destroy();web=null;}
                Toast.makeText(MainActivity.this,"Graphics process stopped. Reopen Flint to recover the last saved project.",Toast.LENGTH_LONG).show();
                finish();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest request){
                // Never grant camera, screen capture, or any permission to a remote origin.
                String[] resources=request.getResources();
                if(destroyed||!foreground||!isLocal(request.getOrigin())||resources.length!=1||!PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resources[0])){
                    request.deny();return;
                }
                if(microphoneRequest!=null){request.deny();return;}
                if(checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED){
                    request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});return;
                }
                microphoneRequest=request;
                requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC_PERMISSION);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request){
                if(microphoneRequest==request)microphoneRequest=null;
            }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=callback;
                Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                // Prefer the phone's primary storage in the system Files browser.
                // Some OEM document providers may choose a different starting location.
                intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI,DocumentsContract.buildDocumentUri("com.android.externalstorage.documents","primary:"));
                ArrayList<String> types=new ArrayList<>();
                String[] accepts=params.getAcceptTypes();
                if(accepts!=null)for(String accept:accepts)if(accept!=null)for(String part:accept.split(",")){
                    String mime=part.trim().toLowerCase(Locale.ROOT);
                    switch(mime){
                        case ".svg": mime="image/svg+xml";break;
                        case ".ttf": mime="font/ttf";break;
                        case ".otf": mime="font/otf";break;
                        case ".woff": mime="font/woff";break;
                        case ".woff2": mime="font/woff2";break;
                        case ".srt": mime="application/x-subrip";break;
                        case ".vtt": mime="text/vtt";break;
                        case ".flint": case ".flintpack": mime="application/octet-stream";break;
                        case ".json": mime="application/json";break;
                    }
                    if(mime.matches("[a-zA-Z0-9!#_.+-]+/([a-zA-Z0-9!#_.+-]+|\\*)")&&!types.contains(mime))types.add(mime);
                }
                intent.setType(types.size()==1?types.get(0):"*/*");
                if(types.size()>1)intent.putExtra(Intent.EXTRA_MIME_TYPES,types.toArray(new String[0]));
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,params.getMode()==FileChooserParams.MODE_OPEN_MULTIPLE);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try{startActivityForResult(intent,PICK_FILES);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;}
                return true;
            }
        });
        videoBridge=new NativeVideoBridge(this);sourceBridge=new NativeSourceBridge(this);proxyBridge=new NativeProxyBridge(this);
        if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            WebViewCompat.addWebMessageListener(web,"FlintSource",Collections.singleton(ORIGIN),(view,message,origin,mainFrame,reply)->{
                if(mainFrame&&isLocal(origin)&&!destroyed&&message.getType()==WebMessageCompat.TYPE_STRING)sourceBridge.message(message.getData(),reply,save!=null||videoBridge.active()||proxyBridge.active());
            });
            WebViewCompat.addWebMessageListener(web,"FlintVideo",Collections.singleton(ORIGIN),(view,message,origin,mainFrame,reply)->{
                if(!mainFrame||!isLocal(origin)||destroyed)return;
                boolean blocked=save!=null||sourceBridge.active()||proxyBridge.active();
                if(message.getType()==WebMessageCompat.TYPE_ARRAY_BUFFER){
                    if(WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER))videoBridge.binary(message.getArrayBuffer(),reply,blocked);
                    return;
                }
                if(blocked){try{MainActivity.reply(reply,new JSONObject(message.getData()).optString("id"),false,"Another native operation active");}catch(Exception ignored){}}
                else videoBridge.message(message.getData(),reply);
            });
            WebViewCompat.addWebMessageListener(web,"FlintProxy",Collections.singleton(ORIGIN),(view,message,origin,mainFrame,reply)->{
                if(mainFrame&&isLocal(origin)&&!destroyed&&message.getType()==WebMessageCompat.TYPE_STRING)proxyBridge.message(message.getData(),reply,save!=null||videoBridge.active()||sourceBridge.active());
            });
            WebViewCompat.addWebMessageListener(web,"FlintFiles",Collections.singleton(ORIGIN),
                (view,message,origin,mainFrame,reply)->{
                    if(!mainFrame||!isLocal(origin)||destroyed||message.getType()!=WebMessageCompat.TYPE_STRING)return;
                    handleMessage(message.getData(),reply);
                });
        } else {
            Toast.makeText(this,"Update Android System WebView for file export support.",Toast.LENGTH_LONG).show();
        }
        if(Build.VERSION.SDK_INT>=29){
            power=(PowerManager)getSystemService(POWER_SERVICE);
            if(power!=null)try{
                thermalListener=this::publishThermalStatus;
                power.addThermalStatusListener(getMainExecutor(),thermalListener);
            }catch(RuntimeException ignored){thermalListener=null;}
        }
        web.loadUrl(ORIGIN+"/index.html");
    }
    private static boolean isLocal(Uri uri){
        return uri!=null&&"https".equals(uri.getScheme())&&"appassets.androidplatform.net".equals(uri.getHost())
            &&(uri.getPort()==-1||uri.getPort()==443);
    }
    private static void reply(JavaScriptReplyProxy proxy,String id,boolean ok,String error){
        try{
            JSONObject obj=new JSONObject();obj.put("id",id);obj.put("ok",ok);
            if(error!=null)obj.put("error",error);proxy.postMessage(obj.toString());
        }catch(Exception ignored){}
    }
    private void handleMessage(String raw,JavaScriptReplyProxy proxy){
        String id="";
        try{
            if(raw==null||raw.length()>200000)throw new IOException("Invalid message size");
            JSONObject msg=new JSONObject(raw);
            id=msg.getString("id");
            if(id.length()>64)throw new IOException("Invalid request");
            String op=msg.getString("op");
            if("begin".equals(op)){
                if(save!=null||videoBridge.active()||sourceBridge.active()||proxyBridge.active())throw new IOException("Another save is active");
                long size=msg.getLong("size");
                if(size<0||size>MAX_SAVE)throw new IOException("File exceeds 2 GiB save limit");
                String name=msg.getString("name").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]","_");
                if(name.isEmpty()||name.length()>180)throw new IOException("Invalid filename");
                String mime=msg.optString("mime","application/octet-stream");
                Set<String> allowed=new HashSet<>(Arrays.asList("video/mp4","video/webm","audio/wav","image/png","image/svg+xml","application/json","application/octet-stream","text/plain"));
                if(!allowed.contains(mime))mime="application/octet-stream";
                if(msg.optBoolean("gallery",false)&&GalleryExport.supported(mime)){
                    SaveSession s=new SaveSession(size,id,proxy);save=s;s.busy=true;
                    final String format=mime;
                    io.execute(()->{
                        String failure=null;
                        try{
                            s.galleryUri=GalleryExport.begin(getContentResolver(),name,format);
                            s.out=getContentResolver().openOutputStream(s.galleryUri,"wt");
                            if(s.out==null)throw new IOException("Cannot open media destination");
                        }catch(Exception e){failure="Cannot create media export";GalleryExport.discard(getContentResolver(),s.galleryUri);s.galleryUri=null;}
                        final String err=failure;
                        runOnUiThread(()->{if(destroyed)return;s.busy=false;if(err!=null){closeAsync(s);reply(s.beginReply,s.id,false,err);}else reply(s.beginReply,s.id,true,null);});
                    });
                    return;
                }
                Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);intent.setType(mime);
                intent.putExtra(Intent.EXTRA_TITLE,name);
                save=new SaveSession(size,id,proxy);
                try{startActivityForResult(intent,SAVE_FILE);}catch(Exception e){save=null;throw e;}
                return;
            }
            SaveSession s=save;
            if(s==null)throw new IOException("No active save");
            if(s.busy)throw new IOException("Save busy");
            final String request=id;
            if("chunk".equals(op)){
                byte[] bytes=Base64.decode(msg.getString("data"),Base64.NO_WRAP);
                if(bytes.length>MAX_CHUNK||s.written+bytes.length>s.size)throw new IOException("Invalid chunk length");
                if(s.out==null)throw new IOException("File not open");
                s.busy=true;
                io.execute(()->{
                    String failure=null;
                    try{s.out.write(bytes);}catch(IOException e){failure="Write failed; output may be incomplete";}
                    final String err=failure;
                    runOnUiThread(()->{if(destroyed)return;s.busy=false;if(err==null){s.written+=bytes.length;reply(proxy,request,true,null);}else{closeAsync(s);reply(proxy,request,false,err);}});
                });
            }else if("finish".equals(op)||"abort".equals(op)){
                boolean complete="finish".equals(op)&&s.written==s.size&&s.out!=null;
                s.busy=true;
                io.execute(()->{
                    String failure=complete?null:"Save cancelled or incomplete; check the destination";
                    try{
                        if(s.out!=null){try{s.out.flush();}finally{s.out.close();s.out=null;}}
                        if(s.galleryUri!=null&&complete)GalleryExport.publish(getContentResolver(),s.galleryUri);
                    }catch(Exception e){failure="Close or publish failed; export incomplete";}
                    finally{if(s.galleryUri!=null){if(failure!=null)GalleryExport.discard(getContentResolver(),s.galleryUri);s.galleryUri=null;}}
                    final String err=failure;
                    runOnUiThread(()->{if(destroyed)return;if(save==s)save=null;reply(proxy,request,err==null,err);});
                });
            }else throw new IOException("Unknown operation");
        }catch(Exception e){reply(proxy,id,false,e.getMessage()==null?"Save failed":e.getMessage());}
    }
    private void closeAsync(SaveSession s){
        if(save==s)save=null;
        io.execute(()->{try{if(s.out!=null)s.out.close();}catch(IOException ignored){}s.out=null;GalleryExport.discard(getContentResolver(),s.galleryUri);s.galleryUri=null;});
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==NativeVideoBridge.PICK_OUTPUT){videoBridge.onResult(result,data);return;}
        if(request==PICK_FILES){
            ValueCallback<Uri[]> cb=chooser;chooser=null;
            if(cb==null)return;
            ArrayList<Uri> uris=new ArrayList<>();
            if(result==RESULT_OK&&data!=null){
                if(data.getClipData()!=null)for(int i=0;i<Math.min(32,data.getClipData().getItemCount());i++){
                    Uri uri=data.getClipData().getItemAt(i).getUri();
                    if(uri!=null&&"content".equals(uri.getScheme()))uris.add(uri);
                }
                else if(data.getData()!=null&&"content".equals(data.getData().getScheme()))uris.add(data.getData());
            }
            try{cb.onReceiveValue(uris.isEmpty()?null:uris.toArray(new Uri[0]));}catch(RuntimeException e){android.util.Log.e("FlintImport","WebView file chooser callback failed",e);Toast.makeText(this,"Could not open selected media. Please try again.",Toast.LENGTH_LONG).show();}
        }else if(request==SAVE_FILE){
            SaveSession s=save;if(s==null)return;
            Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
            if(uri==null){save=null;reply(s.beginReply,s.id,false,"Save cancelled");return;}
            s.busy=true;
            io.execute(()->{
                String failure=null;
                try{s.out=getContentResolver().openOutputStream(uri,"wt");if(s.out==null)throw new IOException();}
                catch(Exception e){failure="Cannot open selected destination";}
                final String err=failure;
                runOnUiThread(()->{if(destroyed)return;s.busy=false;if(err!=null){closeAsync(s);reply(s.beginReply,s.id,false,err);}else reply(s.beginReply,s.id,true,null);});
            });
        }
    }
    @Override public void onBackPressed(){
        if(proxyBridge.active()){proxyBridge.cancel();Toast.makeText(this,"Cancelling proxy generation.",Toast.LENGTH_SHORT).show();return;}
        if(save!=null||videoBridge.active()||sourceBridge.active()){Toast.makeText(this,"Finish or cancel the current save first.",Toast.LENGTH_SHORT).show();return;}
        web.evaluateJavascript("(function(){var e=document.querySelector('[aria-label=\"Close inspector\"], [aria-label=\"Close browser\"]');if(e&&e.getClientRects().length){e.click();return true;}return false;})()",value->{
            if(!"true".equals(value))new AlertDialog.Builder(this).setMessage("Exit Flint Studio? Your most recent local autosave is retained.").setNegativeButton("Cancel",null).setPositiveButton("Exit",(d,w)->{checkpoint();finish();}).show();
        });
    }
    private void checkpoint(){if(web!=null&&!destroyed)web.evaluateJavascript("window.dispatchEvent(new Event('flint:checkpoint'))",null);}
    @Override public void onTrimMemory(int level){super.onTrimMemory(level);if(proxyBridge!=null)proxyBridge.cancel();if(web!=null&&!destroyed){checkpoint();web.evaluateJavascript("window.dispatchEvent(new CustomEvent('flint:memory',{detail:{critical:"+(level>=android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL&&level!=android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN)+"}}))",null);}}
    @Override public void onLowMemory(){super.onLowMemory();if(proxyBridge!=null)proxyBridge.cancel();if(web!=null&&!destroyed){checkpoint();web.evaluateJavascript("window.dispatchEvent(new CustomEvent('flint:memory',{detail:{critical:true}}))",null);}}
    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] results){
        super.onRequestPermissionsResult(requestCode,permissions,results);
        if(requestCode!=MIC_PERMISSION)return;
        PermissionRequest request=microphoneRequest;microphoneRequest=null;
        if(request==null)return;
        if(!destroyed&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED&&isLocal(request.getOrigin()))
            request.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else request.deny();
    }
    @Override protected void onPause(){foreground=false;if(web!=null&&!destroyed)web.evaluateJavascript("window.dispatchEvent(new Event('flint:background'))",null);if(proxyBridge!=null)proxyBridge.cancel();checkpoint();super.onPause();if(web!=null)web.onPause();}
    @Override protected void onResume(){super.onResume();foreground=true;if(web!=null)web.onResume();publishCurrentThermalStatus();}
    @Override protected void onDestroy(){
        destroyed=true;
        if(microphoneRequest!=null){microphoneRequest.deny();microphoneRequest=null;}
        if(Build.VERSION.SDK_INT>=29&&power!=null&&thermalListener!=null)try{power.removeThermalStatusListener(thermalListener);}catch(RuntimeException ignored){}
        thermalListener=null;
        if(videoBridge!=null)videoBridge.close();
        if(sourceBridge!=null)sourceBridge.close();
        if(proxyBridge!=null)proxyBridge.close();
        if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}
        if(save!=null)closeAsync(save);
        io.shutdown();
        if(web!=null){web.stopLoading();((android.view.ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}
        super.onDestroy();
    }
}

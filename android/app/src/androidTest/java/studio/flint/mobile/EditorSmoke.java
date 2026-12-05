package studio.flint.mobile;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Exercises the real bundled editor and IndexedDB in the Android host.
 * Run on a disposable test installation, never a user's working project. */
final class EditorSmoke {
    private final Instrumentation test;
    EditorSmoke(Instrumentation test){this.test=test;}
    private static WebView findWeb(View v){
        if(v instanceof WebView)return (WebView)v;
        if(v instanceof ViewGroup){
            ViewGroup g=(ViewGroup)v;
            for(int i=0;i<g.getChildCount();i++){WebView found=findWeb(g.getChildAt(i));if(found!=null)return found;}
        }
        return null;
    }
    private String eval(Activity activity,String js)throws Exception{
        CountDownLatch done=new CountDownLatch(1);
        AtomicReference<String> value=new AtomicReference<>();
        test.runOnMainSync(()->{
            WebView web=findWeb(activity.getWindow().getDecorView());
            if(web==null){done.countDown();return;}
            web.evaluateJavascript(js,r->{value.set(r);done.countDown();});
        });
        if(!done.await(10,TimeUnit.SECONDS))throw new AssertionError("WebView evaluation timed out");
        return value.get();
    }
    private void waitFor(Activity activity,String js,String label)throws Exception{
        long until=android.os.SystemClock.elapsedRealtime()+45000;
        do{
            if("true".equals(eval(activity,js)))return;
            Thread.sleep(200);
        }while(android.os.SystemClock.elapsedRealtime()<until);
        throw new AssertionError("Editor smoke timed out: "+label);
    }
    private Activity launch(){
        Intent intent=new Intent(test.getTargetContext(),MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return test.startActivitySync(intent);
    }
    private void close(Activity activity){
        test.runOnMainSync(activity::finish);
        test.waitForIdleSync();
    }
    void run(String expectedLayout)throws Exception{
        Activity a=null;
        String name="Flint alpha "+System.currentTimeMillis();
        try{
            a=launch();
            waitFor(a,"!!document.querySelector('.library-primary:not(:disabled)')","local library ready");
            eval(a,"document.querySelector('.library-primary').click()");
            waitFor(a,"!!document.querySelector('.library-name-label input')","new project dialog");
            eval(a,"(function(){var input=document.querySelector('.library-name-label input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'"+name+"');input.dispatchEvent(new Event('input',{bubbles:true}));})()");
            eval(a,"document.querySelector('.library-dialog-actions button[type=submit], .library-dialog-actions button:last-child').click()");
            waitFor(a,"!!document.querySelector('.app[data-layout=\""+expectedLayout+"\"] .timeline-scroll')","editor layout "+expectedLayout);
            if("phone".equals(expectedLayout)){
                eval(a,"Array.from(document.querySelectorAll('.phone-context button')).find(b=>b.textContent.trim()==='Text').click()");
                waitFor(a,"document.querySelectorAll('.clip-block').length===1","text layer created");
                eval(a,"(function(){var b=document.querySelector('[aria-label=\"Close inspector\"]');if(b)b.click();})()");
            }
            waitFor(a,"!!document.querySelector('[aria-label=\"Back to projects\"]:not(:disabled)')","home action ready");
            eval(a,"document.querySelector('[aria-label=\"Back to projects\"]').click()");
            String exists="!!Array.from(document.querySelectorAll('.library-open')).find(b=>b.getAttribute('aria-label')==='Open "+name+"')";
            waitFor(a,exists,"project saved to library");
            close(a);a=null;
            a=launch();
            waitFor(a,exists,"project retained across Activity restart");
            eval(a,"Array.from(document.querySelectorAll('.library-open')).find(b=>b.getAttribute('aria-label')==='Open "+name+"').click()");
            waitFor(a,"!!document.querySelector('.app[data-layout=\""+expectedLayout+"\"] .timeline-scroll')","saved editor reopened");
            if("phone".equals(expectedLayout))waitFor(a,"document.querySelectorAll('.clip-block').length===1","edited text layer retained");
            String widthCheck="document.documentElement.scrollWidth<=window.innerWidth+1";
            if(!"true".equals(eval(a,widthCheck)))throw new AssertionError("Editor overflows viewport");
        }finally{if(a!=null)close(a);}
    }
}

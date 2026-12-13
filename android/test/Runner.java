package dev.joi.smoke;

import android.app.*;
import android.content.Intent;
import android.os.Bundle;
import android.view.*;
import android.webkit.WebView;
import java.util.concurrent.*;

public final class Runner extends Instrumentation {
    private String revision;
    public void onCreate(Bundle args) {super.onCreate(args); revision=args.getString("revision"); start();}
    private WebView web(View v) {
        if(v instanceof WebView)return (WebView)v;
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++){WebView w=web(g.getChildAt(i));if(w!=null)return w;}}
        return null;
    }
    public void onStart() {
        Bundle output=new Bundle();
        try {
            Intent i=new Intent().setClassName("dev.joi.rift.test","dev.joi.rift.GameActivity").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity a=startActivitySync(i);
            String last="";
            for(int n=0;n<50;n++){
                Thread.sleep(700);
                ArrayBlockingQueue<String> result=new ArrayBlockingQueue<>(1);
                runOnMainSync(()->{
                    WebView w=web(a.getWindow().getDecorView());
                    if(w==null){result.offer("welcome");return;}
                    w.evaluateJavascript("(function(){var l=document.getElementById('launch'),p=document.getElementById('pause');if(l&&l.textContent&&p){p.click();return document.getElementById('dialogTag').textContent+'|'+l.textContent};return location.href+' '+document.body.innerText.slice(0,110)})()",value->result.offer(value==null?"null":value));
                });
                last=result.poll(2,TimeUnit.SECONDS);
                if(last!=null && last.contains("แพตช์ "+revision+"|เริ่มระลอก 1")){
                    output.putString("result","PATCH_OK "+revision+" "+last); finish(Activity.RESULT_OK,output);return;
                }
            }
            throw new AssertionError("WebView: "+last);
        }catch(Throwable t){output.putString("result",t.toString()); finish(Activity.RESULT_CANCELED,output);}
    }
}

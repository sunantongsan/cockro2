package dev.joi.smoke;

import android.app.*;
import android.content.Intent;
import android.os.Bundle;
import android.view.*;
import android.webkit.WebView;
import java.util.concurrent.*;

public final class Runner extends Instrumentation {
    private String revision;
    private boolean offline;
    private String probe() {
        // Waits for the duck puzzle, then (online only) walks one free duckling out of the nest.
        return "(function(){if(!window.PotDuck)return 'loading';"
            + "const enter=document.getElementById('enterNest');if(enter&&!document.getElementById('welcome').hidden){enter.click();return 'opening';}"
            + "if(document.body.dataset.ready!=='1')return 'loading';"
            + "const ver=document.getElementById('ver').textContent;if(!ver)return 'version';"
            + (offline ? "" : "const b=PotDuck.board,f=DuckRules.freeDuck(b);const n=DuckRules.ducklingsLeft(b);if(f&&n>0&&!window.__tapped){PotDuck.tap(f[0],f[1]);if(DuckRules.ducklingsLeft(b)===n)return 'arrival';window.__tapped=n;}"
                + "if(window.__tapped&&DuckRules.ducklingsLeft(b)!==window.__tapped-1)return 'tap failed';")
            + "return ver+'|ducks';})()";
    }
    public void onCreate(Bundle args) {super.onCreate(args); revision=args.getString("revision"); offline="offline".equals(args.getString("mode")); start();}
    private WebView web(View v) {
        if(v instanceof WebView)return (WebView)v;
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++){WebView w=web(g.getChildAt(i));if(w!=null)return w;}}
        return null;
    }
    private android.widget.Button startButton(View v) {
        if(v instanceof android.widget.Button && v.isShown() && v.isEnabled())return (android.widget.Button)v;
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++){
            android.widget.Button found=startButton(g.getChildAt(i));if(found!=null)return found;
        }}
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
                    View root=a.getWindow().getDecorView();
                    android.widget.Button enter=startButton(root);
                    if(enter!=null){enter.performClick();result.offer("starting");return;}
                    WebView w=web(root);
                    if(w!=null && w.getImportantForAccessibility()==View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS){
                        result.offer("checking patch");return;
                    }
                    if(w==null){result.offer("welcome");return;}
                    w.evaluateJavascript(probe(),value->result.offer(value==null?"null":value));
                });
                last=result.poll(2,TimeUnit.SECONDS);
                if(last!=null && last.contains("แพตช์ "+revision+"|ducks")){
                    output.putString("result","PATCH_OK "+revision+" "+last); finish(Activity.RESULT_OK,output);return;
                }
            }
            throw new AssertionError("WebView: "+last);
        }catch(Throwable t){output.putString("result",t.toString()); finish(Activity.RESULT_CANCELED,output);}
    }
}

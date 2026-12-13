package dev.joi.rift;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;
import org.json.JSONTokener;

public final class GameActivity extends Activity {
    private static final String ORIGIN="https://appassets.androidplatform.net/";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private static final Object PATCH_LOCK=new Object();
    private PatchStore patches;
    private WebView game;
    private TextView status;
    private ProgressBar bar;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView label(String value,int size){
        TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(0xffffefce);t.setGravity(Gravity.CENTER);return t;
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().getDecorView().setSystemUiVisibility(5894);
        FrameLayout welcome=new FrameLayout(this);
        welcome.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xff8fd8ef,0xff3fa7c9}));
        ImageView duck=new ImageView(this);duck.setImageResource(getApplicationInfo().icon);
        welcome.addView(duck,new FrameLayout.LayoutParams(dp(170),dp(170),Gravity.CENTER));
        LinearLayout panel=new LinearLayout(this);panel.setPadding(dp(24),dp(18),dp(24),dp(28));panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xee2d8bb0,0xff1f6a88}));
        panel.addView(label("เป็ดหัวหม้อ",26));status=label("กำลังตรวจสอบแพตช์…",15);panel.addView(status);
        bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);bar.setIndeterminate(true);panel.addView(bar,new LinearLayout.LayoutParams(-1,dp(12)));
        welcome.addView(panel,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));setContentView(welcome);
        worker.execute(()->{
            String message;
            try{
                synchronized(PATCH_LOCK){
                patches=new PatchStore(getApplicationContext());
                int before=patches.revision();
                patches.update(PatchStore::network,(text,pct)->runOnUiThread(()->{
                    if(isDestroyed())return;bar.setIndeterminate(false);bar.setProgress(pct);status.setText(text+"  "+pct+"%");
                }));
                message=patches.revision()>before?"อัปเดตเรียบร้อย · กำลังเข้าเกม":"เกมพร้อมแล้ว";
                }
            }catch(Exception e){message="ใช้เกมที่มีในเครื่อง · กำลังเข้าเกม";}
            final String ready=message;
            runOnUiThread(()->{if(isDestroyed())return;bar.setIndeterminate(false);bar.setProgress(100);status.setText(ready);status.postDelayed(()->{if(!isDestroyed())openGame();},350);});
        });
    }
    private void openGame(){
        game=new WebView(this);WebSettings settings=game.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);settings.setAllowUniversalAccessFromFileURLs(false);
        game.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest r){return !r.getUrl().toString().equals(ORIGIN+"index.html");}
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(ORIGIN)){
                    String path=url.substring(ORIGIN.length());
                    try{
                        if(!PatchStore.assetPath(path))throw new IOException();
                        String ext=path.substring(path.lastIndexOf('.')+1);
                        String mime=ext.equals("js")?"application/javascript":ext.equals("html")?"text/html":ext.equals("css")?"text/css":ext.equals("json")?"application/json":android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                        InputStream in=patches==null?getAssets().open(path):patches.open(path);
                        return page(mime==null?"application/octet-stream":mime,in);
                    }catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
        });
        setContentView(game);
        settings.setAllowFileAccess(false);game.loadUrl(ORIGIN+"index.html");
    }
    private WebResourceResponse page(String mime,InputStream data){
        return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),data);
    }
    @Override protected void onPause(){if(game!=null){game.evaluateJavascript("window.dispatchEvent(new Event('gamebackground'))",null);game.onPause();}super.onPause();}
    @Override protected void onResume(){super.onResume();if(game!=null)game.onResume();}
    @Override protected void onDestroy(){worker.shutdownNow();if(game!=null)game.destroy();super.onDestroy();}
}

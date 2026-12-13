package dev.joi.rift;

import android.app.Activity;
import android.os.Bundle;
import com.google.android.gms.ads.MobileAds;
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
    private TestLevelAds levelAds;
    private TextView status,version;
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
        android.animation.ObjectAnimator bob=android.animation.ObjectAnimator.ofFloat(duck,"translationY",0f,-dp(14));
        bob.setDuration(650);bob.setRepeatCount(-1);bob.setRepeatMode(android.animation.ValueAnimator.REVERSE);bob.start();
        LinearLayout panel=new LinearLayout(this);panel.setPadding(dp(24),dp(18),dp(24),dp(28));panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xee2d8bb0,0xff1f6a88}));
        panel.addView(label("เป็ดหัวหม้อ",26));
        version=label("",13);version.setAlpha(0.8f);panel.addView(version);
        status=label("กำลังตรวจสอบแพตช์…",15);status.setPadding(0,dp(10),0,dp(6));panel.addView(status);
        bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);bar.setIndeterminate(true);panel.addView(bar,new LinearLayout.LayoutParams(-1,dp(12)));
        welcome.addView(panel,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));setContentView(welcome);
        levelAds = new TestLevelAds(this);
        MobileAds.initialize(this, result -> runOnUiThread(() -> { levelAds.preload(); levelAds.hearts.preload(); }));
        final long shown=System.currentTimeMillis();
        worker.execute(()->{
            String message;
            try{
                synchronized(PATCH_LOCK){
                patches=new PatchStore(getApplicationContext());
                final int before=patches.revision();
                runOnUiThread(()->version.setText("แพตช์ในเครื่อง "+before));
                patches.update(PatchStore::network,(text,pct)->runOnUiThread(()->{
                    if(isDestroyed())return;bar.setIndeterminate(false);bar.setProgress(pct);status.setText(text+"  "+pct+"%");
                }));
                int now=patches.revision();
                message=now>before?"อัปเดตเป็นแพตช์ "+now+" เรียบร้อย":"แพตช์ล่าสุดแล้ว · กำลังเข้าเกม";
                final int current=now;runOnUiThread(()->version.setText("แพตช์ "+current));
                }
            }catch(Exception e){message="ออฟไลน์ · ใช้แพตช์ที่มีในเครื่อง";}
            final String ready=message;
            // keep the patch screen up long enough to read
            long wait=Math.max(600,1600-(System.currentTimeMillis()-shown));
            runOnUiThread(()->{if(isDestroyed())return;bar.setIndeterminate(false);bar.setProgress(100);status.setText(ready);status.postDelayed(()->{if(!isDestroyed()){bob.cancel();openGame();}},wait);});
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
        game.addJavascriptInterface(new Object() {
            @JavascriptInterface public void tap() {
                runOnUiThread(() -> {
                    if (game != null && !isDestroyed()) game.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
                });
            }
        }, "PotDuckTouch");
        game.addJavascriptInterface(levelAds, "PotDuckAds");
        setContentView(game);
        settings.setAllowFileAccess(false);game.loadUrl(ORIGIN+"index.html");
    }
    void finishHeartVideo(int request, int status) {
        if (game != null && !isDestroyed()) {
            game.evaluateJavascript("if(window.__potduckRewardDone) window.__potduckRewardDone(" + request + "," + status + ")", null);
        }
    }

    void finishLevelAd() {
        if (game != null && !isDestroyed()) {
            game.evaluateJavascript("if(window.__potduckAdDone) window.__potduckAdDone()", null);
        }
    }

    private WebResourceResponse page(String mime,InputStream data){
        return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),data);
    }
    @Override protected void onPause(){if(game!=null){game.evaluateJavascript("window.dispatchEvent(new Event('gamebackground'))",null);game.onPause();}super.onPause();}
    @Override protected void onResume(){super.onResume();if(game!=null)game.onResume();}
    @Override protected void onDestroy(){worker.shutdownNow();if(game!=null)game.destroy();super.onDestroy();}
}

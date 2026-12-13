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
    private static final String LEGACY="file:///android_asset/legacy-storage.html";
    private final ExecutorService worker=Executors.newSingleThreadExecutor();
    private static final Object PATCH_LOCK=new Object();
    private PatchStore patches;
    private WebView game;
    private TextView status;
    private ProgressBar bar;
    private String importPage;
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView label(String value,int size){
        TextView t=new TextView(this);t.setText(value);t.setTextSize(size);t.setTextColor(0xffffefce);t.setGravity(Gravity.CENTER);return t;
    }
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().getDecorView().setSystemUiVisibility(5894);
        FrameLayout welcome=new FrameLayout(this);welcome.setBackgroundColor(0xffa47e53);
        ImageView land=new ImageView(this);land.setScaleType(ImageView.ScaleType.CENTER_CROP);
        try(InputStream in=getAssets().open("art/desert-ground.webp")){land.setImageBitmap(BitmapFactory.decodeStream(in));}catch(IOException ignored){}
        welcome.addView(land,new FrameLayout.LayoutParams(-1,-1));
        ImageView home=new ImageView(this);
        try(InputStream in=getAssets().open("art/homestead-defense.webp")){
            Bitmap atlas=BitmapFactory.decodeStream(in);int w=atlas.getWidth()/2;
            home.setImageBitmap(Bitmap.createBitmap(atlas,w,w,w,w));
        }catch(IOException ignored){}
        welcome.addView(home,new FrameLayout.LayoutParams(dp(185),dp(185),Gravity.CENTER));
        LinearLayout panel=new LinearLayout(this);panel.setPadding(dp(24),dp(18),dp(24),dp(28));panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xee66503b,0xff35291f}));
        panel.addView(label("บ้านจ่อยกลางทะเลทราย",24));status=label("กำลังตรวจสอบแพตช์…",15);panel.addView(status);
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
                if(url.equals(LEGACY))return null;
                if(url.startsWith(ORIGIN)){
                    String path=url.substring(ORIGIN.length());
                    try{
                        if(path.equals("import.html")&&importPage!=null)return page("text/html",new ByteArrayInputStream(importPage.getBytes("UTF-8")));
                        if(!PatchStore.assetPath(path))throw new IOException();
                        String ext=path.substring(path.lastIndexOf('.')+1);
                        String mime=ext.equals("js")?"application/javascript":ext.equals("html")?"text/html":ext.equals("css")?"text/css":ext.equals("json")?"application/json":android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                        InputStream in=patches==null?getAssets().open(path):patches.open(path);
                        return page(mime==null?"application/octet-stream":mime,in);
                    }catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
            }
            @Override public void onPageFinished(WebView view,String url){
                if(!url.equals(LEGACY))return;
                view.evaluateJavascript("(function(){try{return localStorage.getItem('joi.rift-defense.v1')}catch(e){return null}})()",raw->{
                    String value="null";
                    try{Object v=new JSONTokener(raw).nextValue();if(v instanceof String)value=JSONObject.quote((String)v).replace("<","\\u003c");}catch(Exception ignored){}
                    importPage="<meta charset=utf-8><script>try{const v="+value+";if(v&&!localStorage.getItem('joi.rift-defense.v1'))localStorage.setItem('joi.rift-defense.v1',v)}finally{location.replace('index.html')}</script>";
                    view.getSettings().setAllowFileAccess(false);
                    getPreferences(MODE_PRIVATE).edit().putBoolean("originMigrated",true).apply();
                    view.loadUrl(ORIGIN+"import.html");
                });
            }
        });
        setContentView(game);
        boolean migrate=!getPreferences(MODE_PRIVATE).getBoolean("originMigrated",false);
        settings.setAllowFileAccess(migrate);game.loadUrl(migrate?LEGACY:ORIGIN+"index.html");
    }
    private WebResourceResponse page(String mime,InputStream data){
        return new WebResourceResponse(mime,"UTF-8",200,"OK",Collections.singletonMap("Cache-Control","no-store"),data);
    }
    @Override protected void onPause(){if(game!=null){game.evaluateJavascript("window.dispatchEvent(new Event('gamebackground'))",null);game.onPause();}super.onPause();}
    @Override protected void onResume(){super.onResume();if(game!=null)game.onResume();}
    @Override protected void onDestroy(){worker.shutdownNow();if(game!=null)game.destroy();super.onDestroy();}
}

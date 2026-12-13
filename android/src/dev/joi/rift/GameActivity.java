package dev.joi.rift;

import android.app.Activity;
import android.os.Bundle;
import com.google.android.gms.ads.MobileAds;
import com.google.android.ump.ConsentInformation;
import com.google.android.ump.ConsentRequestParameters;
import com.google.android.ump.UserMessagingPlatform;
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
    private FrameLayout root, welcome;
    private Button enter, privacy;
    private ConsentInformation consent;
    private boolean adsStarted;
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
        root=new FrameLayout(this);
        welcome=new FrameLayout(this);
        welcome.setClickable(true);
        welcome.setBackgroundColor(0xff074739);
        ImageView art=new ImageView(this);
        try(InputStream in=getAssets().open("welcome-pond.webp")){
            art.setImageBitmap(BitmapFactory.decodeStream(in));
        }catch(IOException ignored){}
        art.setScaleType(ImageView.ScaleType.CENTER_CROP);
        welcome.addView(art,new FrameLayout.LayoutParams(-1,-1));
        LinearLayout title=new LinearLayout(this);title.setOrientation(LinearLayout.VERTICAL);
        title.setPadding(0, getResources().getDisplayMetrics().heightPixels * 6 / 100,0,0);
        TextView english=label("Pot Duck",48);
        english.setTypeface(Typeface.SERIF,Typeface.BOLD);english.setTextColor(0xffffdf85);
        english.setShadowLayer(dp(4),0,dp(3),0xff4a4223);title.addView(english);
        TextView thai=label("เป็ดหัวหม้อ",28);thai.setTypeface(Typeface.DEFAULT_BOLD);
        thai.setShadowLayer(dp(3),0,dp(2),0xff194535);title.addView(thai);
        welcome.addView(title,new FrameLayout.LayoutParams(-1,-2,Gravity.TOP));
        LinearLayout panel=new LinearLayout(this);panel.setPadding(dp(32),dp(24),dp(32),getResources().getDisplayMetrics().heightPixels * 7 / 100);panel.setOrientation(LinearLayout.VERTICAL);
        panel.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x0005322b,0xee05322b}));
        version=label("",13);version.setAlpha(0.8f);panel.addView(version);
        status=label("กำลังตรวจสอบแพตช์…",15);status.setPadding(0,dp(10),0,dp(6));panel.addView(status);
        bar=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);bar.setIndeterminate(true);bar.setProgressTintList(android.content.res.ColorStateList.valueOf(0xffffcf65));panel.addView(bar,new LinearLayout.LayoutParams(-1,dp(12)));
        enter=new Button(this);
        enter.setText("เริ่มเล่น");enter.setTextSize(21);enter.setTextColor(0xff56340f);
        enter.setTypeface(Typeface.DEFAULT_BOLD);enter.setVisibility(View.GONE);
        GradientDrawable gold=new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0xffffde77,0xffffb33e});
        gold.setCornerRadius(dp(32));gold.setStroke(dp(2),0xfffff0a5);enter.setBackground(gold);
        LinearLayout.LayoutParams buttonSize=new LinearLayout.LayoutParams(
                Math.min(dp(260),getResources().getDisplayMetrics().widthPixels*72/100),dp(54));
        buttonSize.gravity=Gravity.CENTER_HORIZONTAL;panel.addView(enter,buttonSize);
        privacy=new Button(this);
        privacy.setText("ตัวเลือกความเป็นส่วนตัว");privacy.setVisibility(View.GONE);
        privacy.setOnClickListener(v->UserMessagingPlatform.showPrivacyOptionsForm(this, error->updateAdAccess()));
        panel.addView(privacy);
        welcome.addView(panel,new FrameLayout.LayoutParams(-1,-2,Gravity.BOTTOM));
        root.addView(welcome);setContentView(root);
        levelAds = new TestLevelAds(this);
        consent=UserMessagingPlatform.getConsentInformation(this);
        consent.requestConsentInfoUpdate(this,new ConsentRequestParameters.Builder().build(),
                ()->UserMessagingPlatform.loadAndShowConsentFormIfRequired(this,error->updateAdAccess()),
                error->updateAdAccess());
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
                message=now>before?"อัปเดตเป็นแพตช์ "+now+" เรียบร้อย":"แพตช์ล่าสุดแล้ว";
                final int current=now;runOnUiThread(()->version.setText("แพตช์ "+current));
                }
            }catch(Exception e){message="ออฟไลน์ · ใช้แพตช์ที่มีในเครื่อง";}
            final String ready=message;
            runOnUiThread(()->{if(isDestroyed())return;bar.setIndeterminate(false);bar.setProgress(100);status.setText(ready);openGame();});
        });
    }
    boolean adsAllowed(){
        return adsStarted && consent.canRequestAds() && !isFinishing() && !isDestroyed();
    }
    private void updateAdAccess(){
        if(isFinishing() || isDestroyed())return;
        privacy.setVisibility(consent.getPrivacyOptionsRequirementStatus()==ConsentInformation.PrivacyOptionsRequirementStatus.REQUIRED
                ? View.VISIBLE : View.GONE);
        if(adsStarted || !consent.canRequestAds())return;
        adsStarted=true;
        MobileAds.initialize(this,result->runOnUiThread(()->{levelAds.preload();levelAds.hearts.preload();}));
    }
    private void openGame(){
        game=new WebView(this);WebSettings settings=game.getSettings();
        settings.setJavaScriptEnabled(true);settings.setDomStorageEnabled(true);settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);settings.setAllowUniversalAccessFromFileURLs(false);
        // The native welcome button is the player's gesture to start music and play.
        settings.setMediaPlaybackRequiresUserGesture(false);
        game.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView view,String url){
                if(!url.equals(ORIGIN+"index.html") || isDestroyed())return;
                view.evaluateJavascript("document.getElementById('enterNest').textContent",value->{
                    if(isDestroyed())return;
                    try {
                        Object caption=new JSONTokener(value == null ? "null" : value).nextValue();
                        if(caption instanceof String)enter.setText((String)caption);
                    } catch(org.json.JSONException ignored) {}
                    bar.setVisibility(View.GONE);
                    enter.setVisibility(View.VISIBLE);
                });
            }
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
        root.addView(game,0,new FrameLayout.LayoutParams(-1,-1));
        game.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        enter.setOnClickListener(v->{
            enter.setEnabled(false);
            game.evaluateJavascript("document.getElementById('enterNest').click();document.body.dataset.ready==='1'",ready->{
                if(isDestroyed())return;
                if(!"true".equals(ready)){enter.setEnabled(true);return;}
                game.postVisualStateCallback(1,new WebView.VisualStateCallback(){
                    @Override public void onComplete(long requestId){
                        if(isDestroyed())return;
                        root.removeView(welcome);
                        game.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_AUTO);
                        game.requestFocus();
                    }
                });
            });
        });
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

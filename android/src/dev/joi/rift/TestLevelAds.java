package dev.joi.rift;

import android.os.SystemClock;
import android.webkit.JavascriptInterface;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.interstitial.InterstitialAd;
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback;

public final class TestLevelAds {
    private final GameActivity activity;
    final HeartVideo hearts;
    private InterstitialAd ready;
    private boolean loading, showing;
    private long loadedAt;

    TestLevelAds(GameActivity activity) { this.activity = activity; hearts = new HeartVideo(activity); }

    void preload() {
        if (!activity.adsAllowed() || loading || ready != null || activity.isDestroyed() || activity.isFinishing()) return;
        loading = true;
        InterstitialAd.load(activity, activity.getString(dev.joi.rift.test.R.string.interstitial_id), new AdRequest.Builder().build(), new InterstitialAdLoadCallback() {
            @Override public void onAdLoaded(InterstitialAd ad) {
                loading = false;
                if (!activity.isDestroyed()) {
                    ready = ad;
                    loadedAt = SystemClock.elapsedRealtime();
                }
            }
            @Override public void onAdFailedToLoad(LoadAdError error) { loading = false; }
        });
    }

    @JavascriptInterface public void showRewarded(int request) {
        activity.runOnUiThread(() -> hearts.show(request));
    }

    @JavascriptInterface public void showInterstitial() {
        activity.runOnUiThread(() -> {
            if (showing || activity.isDestroyed() || activity.isFinishing()) return;
            InterstitialAd ad = ready;
            ready = null;
            if (!activity.adsAllowed() || ad == null || SystemClock.elapsedRealtime() - loadedAt >= 3600000L) {
                activity.finishLevelAd();
                preload();
                return;
            }
            showing = true;
            ad.setFullScreenContentCallback(new FullScreenContentCallback() {
                @Override public void onAdDismissedFullScreenContent() { finish(); }
                @Override public void onAdFailedToShowFullScreenContent(AdError error) { finish(); }
            });
            try { ad.show(activity); } catch (RuntimeException e) { finish(); }
        });
    }

    private void finish() {
        if (!showing) return;
        showing = false;
        activity.finishLevelAd();
        preload();
    }
}

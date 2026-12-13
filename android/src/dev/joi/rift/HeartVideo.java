package dev.joi.rift;

import android.os.SystemClock;
import com.google.android.gms.ads.AdError;
import com.google.android.gms.ads.AdRequest;
import com.google.android.gms.ads.FullScreenContentCallback;
import com.google.android.gms.ads.LoadAdError;
import com.google.android.gms.ads.rewarded.RewardedAd;
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback;

public final class HeartVideo {
    private static final String TEST_UNIT = "ca-app-pub-3940256099942544/5224354917";
    private final GameActivity activity;
    private RewardedAd ready;
    private long loadedAt;
    private boolean loading;

    HeartVideo(GameActivity activity) { this.activity = activity; }

    void preload() {
        if (loading || ready != null || activity.isFinishing() || activity.isDestroyed()) return;
        loading = true;
        RewardedAd.load(activity, TEST_UNIT, new AdRequest.Builder().build(), new RewardedAdLoadCallback() {
            @Override public void onAdLoaded(RewardedAd ad) {
                loading = false; ready = ad; loadedAt = SystemClock.elapsedRealtime();
            }
            @Override public void onAdFailedToLoad(LoadAdError error) { loading = false; }
        });
    }

    void show(int request) {
        if (activity.isDestroyed() || activity.isFinishing()) return;
        RewardedAd ad = ready; ready = null;
        if (ad == null || SystemClock.elapsedRealtime() - loadedAt >= 3600000L) {
            activity.finishHeartVideo(request, 0); preload(); return;
        }
        class Session extends FullScreenContentCallback {
            boolean earned, finished;
            void finish(int status) {
                if (finished) return;
                finished = true; activity.finishHeartVideo(request, status); preload();
            }
            @Override public void onAdDismissedFullScreenContent() { finish(earned ? 2 : 1); }
            @Override public void onAdFailedToShowFullScreenContent(AdError error) { finish(0); }
        }
        Session session = new Session();
        ad.setFullScreenContentCallback(session);
        try { ad.show(activity, reward -> session.earned = true); }
        catch (RuntimeException e) { session.finish(0); }
    }
}

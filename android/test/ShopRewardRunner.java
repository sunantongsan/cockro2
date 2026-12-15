package dev.joi.smoke;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.Button;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.json.JSONTokener;

public final class ShopRewardRunner extends Instrumentation {
    private static final String PACKAGE = "com.sunantongsan.networkcokcro";
    private Activity game;
    private WebView page;
    private String revision;

    @Override public void onCreate(Bundle args) {
        super.onCreate(args);
        revision = args.getString("revision");
        start();
    }

    private <T extends View> T find(View view, Class<T> type) {
        if (type.isInstance(view) && view.isShown()) return type.cast(view);
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)view;
            for (int i = 0; i < group.getChildCount(); i++) {
                T match = find(group.getChildAt(i), type);
                if (match != null) return match;
            }
        }
        return null;
    }

    private String evaluate(String expression) throws Exception {
        ArrayBlockingQueue<String> answer = new ArrayBlockingQueue<>(1);
        runOnMainSync(() -> page.evaluateJavascript(expression, answer::offer));
        String result = answer.poll(5, TimeUnit.SECONDS);
        if (result == null) throw new AssertionError("WebView did not respond");
        return String.valueOf(new JSONTokener(result).nextValue());
    }

    private void enterGame() throws Exception {
        Intent intent = new Intent().setClassName(PACKAGE, "dev.joi.rift.GameActivity");
        game = startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        long deadline = SystemClock.elapsedRealtime() + 90000;
        while (SystemClock.elapsedRealtime() < deadline) {
            runOnMainSync(() -> {
                View root = game.getWindow().getDecorView();
                Button enter = find(root, Button.class);
                if (enter != null && enter.isEnabled() &&
                        !"ตัวเลือกความเป็นส่วนตัว".contentEquals(enter.getText())) {
                    Log.i("PotDuckSmoke", "Pressing native start: " + enter.getText());
                    enter.performClick();
                }
                WebView web = find(root, WebView.class);
                if (web != null && web.getImportantForAccessibility() == View.IMPORTANT_FOR_ACCESSIBILITY_AUTO) page = web;
            });
            if (page != null && "true".equals(evaluate("document.body.dataset.ready==='1' && !!window.PotDuck.board && document.getElementById('ver').textContent==='แพตช์ " + revision + "'"))) {
                Log.i("PotDuckSmoke", "GAME_READY patch " + revision);
                return;
            }
            SystemClock.sleep(600);
        }
        throw new AssertionError("Could not enter the bundled game");
    }

    private void checkShopReward() throws Exception {
        evaluate("document.getElementById('menu').click();document.getElementById('shopBtn').click()");
        String button = evaluate("document.getElementById('starVideo').innerText");
        if (!button.contains("+3")) throw new AssertionError("Unexpected shop button: " + button);
        String balance = "Number(JSON.parse(localStorage.getItem('potduck.v1')).bonus||0)";
        int before = Integer.parseInt(evaluate(balance));
        ActivityMonitor monitor = addMonitor("com.google.android.gms.ads.AdActivity", null, false);
        Activity ad = null;
        for (int attempt = 0; attempt < 8 && ad == null; attempt++) {
            evaluate("document.getElementById('starVideo').click()");
            ad = waitForMonitorWithTimeout(monitor, 8000);
            if (ad == null) monitor = addMonitor("com.google.android.gms.ads.AdActivity", null, false);
        }
        if (ad == null) throw new AssertionError("Shop rewarded ad never appeared: " + evaluate("document.getElementById('dlgBody').innerText"));
        Log.i("PotDuckSmoke", "SHOP_REWARDED_AD_VISIBLE");
        SystemClock.sleep(65000);
        // Dismiss the completed video without clicking its advertising content.
        sendKeyDownUpSync(KeyEvent.KEYCODE_BACK);
        for (int poll = 0; poll < 20; poll++) {
            if (Integer.parseInt(evaluate(balance)) == before + 3) {
                if (!evaluate("document.getElementById('dlgBody').innerText").contains("ได้ ★ 3 แล้ว")) {
                    throw new AssertionError("Missing shop reward receipt");
                }
                return;
            }
            SystemClock.sleep(1000);
        }
        throw new AssertionError("Three stars were not credited after dismissal");
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            enterGame();
            checkShopReward();
            result.putString("result", "SHOP_REWARD_OK +3");
            finish(Activity.RESULT_OK, result);
        } catch (Throwable error) {
            result.putString("result", error.toString());
            finish(Activity.RESULT_CANCELED, result);
        }
    }
}

package io.github.ahmadelhaj0.thikr;

import android.app.AlertDialog;
import android.content.pm.PackageInfo;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {

    private final StringBuilder diag = new StringBuilder();
    private boolean checked = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrayerAlarmPlugin.class);
        registerPlugin(ThikrWidgetPlugin.class);
        registerPlugin(Tasmee3Plugin.class);
        registerPlugin(QuranAudioPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        startDiagnostics();
    }

    /** إذا ما فتحت الصفحة خلال ٨ ثواني: منطلّع رسالة فيها معلومات لنعرف شو المشكلة. */
    private void startDiagnostics() {
        try {
            PackageInfo wv = WebView.getCurrentWebViewPackage();
            diag.append("WebView: ").append(wv == null ? "none" : wv.packageName + " " + wv.versionName).append('\n');
        } catch (Exception e) {
            diag.append("WebView: ? ").append(e).append('\n');
        }
        diag.append("Android SDK: ").append(android.os.Build.VERSION.SDK_INT)
            .append(" | ").append(android.os.Build.MANUFACTURER).append(' ').append(android.os.Build.MODEL).append('\n');
        try {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageStarted(WebView webView) { diag.append("page started\n"); }

                @Override
                public void onPageLoaded(WebView webView) { diag.append("page loaded: ").append(webView.getUrl()).append('\n'); }

                @Override
                public void onReceivedError(WebView webView) { diag.append("load ERROR\n"); }

                @Override
                public void onReceivedHttpError(WebView webView) { diag.append("http ERROR\n"); }

                @Override
                public boolean onRenderProcessGone(WebView webView, RenderProcessGoneDetail detail) {
                    diag.append("renderer CRASHED\n");
                    return false;
                }
            });
        } catch (Exception e) {
            diag.append("listener: ").append(e).append('\n');
        }
        new Handler(Looper.getMainLooper()).postDelayed(this::checkBooted, 8000);
    }

    private void checkBooted() {
        if (checked || isFinishing()) return;
        checked = true;
        try {
            WebView w = getBridge().getWebView();
            diag.append("url: ").append(w.getUrl()).append(" | size: ").append(w.getWidth()).append('x').append(w.getHeight()).append('\n');
            w.evaluateJavascript(
                "(function(){try{return JSON.stringify({booted:!!window.__booted,ready:document.readyState,html:document.documentElement.outerHTML.length,cap:!!window.Capacitor,sb:!!window.supabase,adhan:!!window.adhan,app:(document.getElementById('app')||{}).innerHTML ? document.getElementById('app').innerHTML.slice(0,80) : ''})}catch(e){return 'js error: '+e}})()",
                res -> {
                    if (res != null && res.contains("\\\"booted\\\":true")) return; // كلّو تمام
                    diag.append("js: ").append(res).append('\n');
                    showDiag();
                });
        } catch (Exception e) {
            diag.append("check: ").append(e).append('\n');
            showDiag();
        }
    }

    private void showDiag() {
        try {
            new AlertDialog.Builder(this)
                .setTitle("ذِكر — معلومات للتصليح")
                .setMessage("صوّر هالرسالة وابعتها:\n\n" + diag)
                .setPositiveButton("تمام", null)
                .show();
        } catch (Exception ignored) {}
    }
}

package io.github.ahmadelhaj0.thikr;

import android.Manifest;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.getcapacitor.JSArray;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import org.json.JSONObject;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * التسميع: سماع متواصل بلا وقفات.
 * أندرويد بيسكّر السماع بعد كل جملة، فنحنا منرجّع نفتحو فوراً من هون (بلا ما نرجع عالـ JavaScript)،
 * ومنطلب منو يستنّى سكوت أطول قبل ما يسكّر، حتى المدود والوقفات القصيرة ما تقطع القراءة.
 */
@CapacitorPlugin(name = "Tasmee3", permissions = { @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "mic") })
public class Tasmee3Plugin extends Plugin {

    private final Handler main = new Handler(Looper.getMainLooper());
    private SpeechRecognizer sr;
    private boolean active = false;
    private int errorsInRow = 0;
    private WhisperEngine whisper;
    private boolean useWhisper = false;
    private AtomicBoolean dlCancel;

    @PluginMethod
    public void start(PluginCall call) {
        useWhisper = "whisper".equals(call.getString("engine", "google"));
        if (getPermissionState("mic") != PermissionState.GRANTED) {
            requestPermissionForAlias("mic", call, "micResult");
            return;
        }
        begin(call);
    }

    @PermissionCallback
    private void micResult(PluginCall call) {
        if (getPermissionState("mic") == PermissionState.GRANTED) begin(call);
        else call.reject("لازم تسمح بالميكروفون", "PERMISSION");
    }

    private void begin(PluginCall call) {
        if (useWhisper) {
            if (whisper == null) whisper = new WhisperEngine(getContext(), new WhisperEngine.Listener() {
                @Override public void onPartial(String t) { JSObject o = new JSObject(); o.put("text", t); notifyListeners("partial", o); }
                @Override public void onFinal(String t) { JSObject o = new JSObject(); o.put("text", t); notifyListeners("final", o); }
                @Override public void onState(String st) { notifyState(st); }
                @Override public void onError(String m) { JSObject o = new JSObject(); o.put("message", m); notifyListeners("error", o); }
            });
            active = true;
            whisper.start();
            call.resolve();
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) {
            call.reject("التعرّف عالصوت مش متوفّر عهالتلفون (بدّو تطبيق Google)", "UNAVAILABLE");
            return;
        }
        active = true;
        errorsInRow = 0;
        main.post(this::listen);
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        active = false;
        if (whisper != null) whisper.stop();
        main.post(this::destroy);
        call.resolve();
    }

    @Override
    protected void handleOnPause() {
        if (active) {
            active = false;
            if (whisper != null) whisper.stop();
            main.post(this::destroy);
            notifyState("stopped");
        }
    }

    @Override
    protected void handleOnDestroy() {
        active = false;
        if (whisper != null) { whisper.release(); whisper = null; }
        destroy();
    }

    private void destroy() {
        if (sr != null) {
            try { sr.cancel(); } catch (Exception ignored) {}
            try { sr.destroy(); } catch (Exception ignored) {}
            sr = null;
        }
    }

    private void listen() {
        if (!active) return;
        try {
            if (sr == null) {
                sr = SpeechRecognizer.createSpeechRecognizer(getContext());
                sr.setRecognitionListener(listener);
            }
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-SA");
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-SA");
            i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getContext().getPackageName());
            // سكوت أطول قبل ما يسكّر: المدّ والوقف عند رأس الآية ما بيقطعو السماع
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 4000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 3000L);
            i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 15000L);
            sr.startListening(i);
        } catch (Exception e) {
            destroy();
            retry(400);
        }
    }

    private void retry(long ms) {
        if (active) main.postDelayed(this::listen, ms);
    }

    private void notifyState(String s) {
        JSObject o = new JSObject();
        o.put("status", s);
        notifyListeners("state", o);
    }

    private String first(Bundle b) {
        if (b == null) return "";
        ArrayList<String> m = b.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        return (m == null || m.isEmpty() || m.get(0) == null) ? "" : m.get(0);
    }

    // ---------- حفظ التلاوة عالتلفون ----------
    private File audioRoot() { File d = new File(getContext().getFilesDir(), "audio"); d.mkdirs(); return d; }

    /** صورة للمشاركة (آية اليوم…): data = PNG base64 — بترجع رابط file:// بفولدر الـ cache */
    @PluginMethod
    public void saveShareImage(PluginCall call) {
        String b64 = call.getString("data");
        if (b64 == null) { call.reject("no data"); return; }
        try {
            byte[] bytes = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
            File dir = new File(getContext().getCacheDir(), "share");
            dir.mkdirs();
            File f = new File(dir, "thikr.png");
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(bytes); }
            JSObject r = new JSObject();
            r.put("url", "file://" + f.getAbsolutePath());
            call.resolve(r);
        } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
    }

    @PluginMethod
    public void audioDir(PluginCall call) {
        JSObject o = new JSObject();
        o.put("path", audioRoot().getAbsolutePath());
        call.resolve(o);
    }

    /** items: [{url, path}] — path نسبي جوّا فولدر audio. بيبعت 'audioDl' {id, done, total}. */
    @PluginMethod
    public void downloadFiles(PluginCall call) {
        final String id = call.getString("id", "");
        final JSArray items = call.getArray("items");
        if (items == null) { call.reject("no items"); return; }
        new Thread(() -> {
            try {
                File root = audioRoot();
                int n = items.length();
                for (int i = 0; i < n; i++) {
                    JSONObject it = items.getJSONObject(i);
                    String rel = it.getString("path");
                    if (rel.contains("..")) throw new Exception("bad path");
                    File out = new File(root, rel);
                    if (!(out.exists() && out.length() > 0)) {
                        out.getParentFile().mkdirs();
                        File part = new File(out.getPath() + ".part");
                        String err = null;
                        for (int t = 0; t < 3; t++) { err = fetch(it.getString("url"), part); if (err == null) break; Thread.sleep(1500); }
                        if (err != null) { part.delete(); throw new Exception(err); }
                        if (!part.renameTo(out)) throw new Exception("ما قدرنا نحفظ الملف");
                    }
                    JSObject o = new JSObject();
                    o.put("id", id); o.put("done", i + 1); o.put("total", n);
                    notifyListeners("audioDl", o);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("ما زبط الحفظ: " + e.getMessage());
            }
        }, "thikr-audio-dl").start();
    }

    private static String fetch(String url, File to) {
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(url).openConnection();
            con.setInstanceFollowRedirects(true);
            con.setConnectTimeout(20000);
            con.setReadTimeout(30000);
            int code = con.getResponseCode();
            if (code / 100 != 2) return "السيرفر ردّ " + code;
            long total = con.getContentLengthLong();
            try (InputStream in = con.getInputStream(); OutputStream os = new FileOutputStream(to)) {
                byte[] buf = new byte[1 << 16]; int r;
                while ((r = in.read(buf)) > 0) os.write(buf, 0, r);
            }
            if (total > 0 && to.length() != total) return "التنزيل ما كمل";
            return null;
        } catch (Exception e) {
            return e.getMessage();
        } finally {
            if (con != null) con.disconnect();
        }
    }

    @PluginMethod
    public void deleteAudio(PluginCall call) {
        JSArray paths = call.getArray("paths");
        int n = 0;
        try {
            File root = audioRoot();
            for (int i = 0; paths != null && i < paths.length(); i++) {
                String rel = paths.getString(i);
                if (!rel.contains("..") && new File(root, rel).delete()) n++;
            }
        } catch (Exception ignored) {}
        JSObject o = new JSObject();
        o.put("deleted", n);
        call.resolve(o);
    }

    // ---------- التسميع الدقيق: ملف النموذج ----------
    @PluginMethod
    public void modelStatus(PluginCall call) {
        JSObject o = new JSObject();
        o.put("supported", WhisperEngine.supported());
        o.put("ready", WhisperEngine.modelReady(getContext()));
        o.put("size", WhisperEngine.modelFile(getContext()).length());
        call.resolve(o);
    }

    @PluginMethod
    public void downloadModel(PluginCall call) {
        String url = call.getString("url");
        if (url == null) { call.reject("no url"); return; }
        if (!WhisperEngine.supported()) { call.reject("التسميع الدقيق مش مدعوم عهالتلفون"); return; }
        dlCancel = new AtomicBoolean(false);
        final AtomicBoolean cancel = dlCancel;
        new Thread(() -> {
            String err = WhisperEngine.download(getContext(), url, (done, total) -> {
                JSObject o = new JSObject();
                o.put("done", done);
                o.put("total", total);
                notifyListeners("download", o);
            }, cancel);
            if (err == null) call.resolve(); else call.reject(err);
        }, "thikr-dl").start();
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        if (dlCancel != null) dlCancel.set(true);
        call.resolve();
    }

    @PluginMethod
    public void deleteModel(PluginCall call) {
        if (whisper != null) { whisper.release(); whisper = null; }
        boolean ok = WhisperEngine.modelFile(getContext()).delete();
        JSObject o = new JSObject();
        o.put("deleted", ok);
        call.resolve(o);
    }

    private final RecognitionListener listener = new RecognitionListener() {
        @Override public void onReadyForSpeech(Bundle params) { notifyState("listening"); }
        @Override public void onBeginningOfSpeech() {}
        @Override public void onRmsChanged(float rmsdB) {}
        @Override public void onBufferReceived(byte[] buffer) {}
        @Override public void onEndOfSpeech() {}
        @Override public void onEvent(int eventType, Bundle params) {}

        @Override
        public void onPartialResults(Bundle b) {
            String t = first(b);
            if (t.isEmpty()) return;
            JSObject o = new JSObject();
            o.put("text", t);
            notifyListeners("partial", o);
        }

        @Override
        public void onResults(Bundle b) {
            errorsInRow = 0;
            JSObject o = new JSObject();
            o.put("text", first(b));
            notifyListeners("final", o);
            // منرجع نسمع فوراً
            if (active) main.post(Tasmee3Plugin.this::listen);
        }

        @Override
        public void onError(int error) {
            if (!active) return;
            if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                active = false;
                JSObject o = new JSObject();
                o.put("message", "لازم تسمح بالميكروفون");
                notifyListeners("error", o);
                notifyState("stopped");
                return;
            }
            errorsInRow++;
            if (errorsInRow > 12) {
                active = false;
                destroy();
                JSObject o = new JSObject();
                o.put("message", "الميكروفون وقف — اكبس 🎤 مرّة تانية");
                notifyListeners("error", o);
                notifyState("stopped");
                return;
            }
            // ما سمع شي أو انتهى الوقت: منكمّل. مشغول: منعيد إنشاءه.
            if (error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY || error == SpeechRecognizer.ERROR_CLIENT) {
                destroy();
                retry(300);
            } else {
                retry(error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_SERVER ? 800 : 50);
            }
        }
    };
}

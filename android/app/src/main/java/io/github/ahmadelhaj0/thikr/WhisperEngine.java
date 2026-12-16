package io.github.ahmadelhaj0.thikr;

import android.annotation.SuppressLint;
import android.content.Context;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.util.Log;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * التسميع الدقيق: نموذج ترتيل (whisper) شغّال عالتلفون نفسو، بلا نت.
 * منسجّل الصوت، منقطّعو عند السكتات (أو كل ٧ ثواني)، ومنبعت كل قطعة للنموذج.
 */
public class WhisperEngine {

    public interface Listener {
        void onPartial(String text);
        void onFinal(String text);
        void onState(String status);
        void onError(String message);
    }

    private static final String TAG = "ThikrWhisper";
    private static final int SR = 16000;
    private static final int FRAME = 480;                 // ٣٠ ملّي ثانية
    private static final int SILENCE_END_MS = 650;         // سكتة بتنهي القطعة
    private static final int MAX_CHUNK = SR * 7;           // أطول قطعة
    private static final int PREROLL = SR * 3 / 10;        // منحتفظ بـ٣٠٠ms قبل الحكي
    private static final int PARTIAL_EVERY = SR * 6 / 5;   // نتيجة مبدئية كل ١.٢ ثانية

    private static Boolean libOk = null;
    private static long ctx = 0;

    private static native long nInit(String path);
    private static native void nFree(long ctx);
    private static native byte[] nTranscribe(long ctx, float[] pcm, int threads, int audioCtx);
    private static native String nSystemInfo();

    public static synchronized boolean supported() {
        if (libOk == null) {
            try { System.loadLibrary("thikrwhisper"); libOk = true; }
            catch (Throwable t) { Log.w(TAG, "no native lib", t); libOk = false; }
        }
        return libOk;
    }

    public static File modelFile(Context c) { return new File(c.getFilesDir(), "quran-whisper.bin"); }

    public static boolean modelReady(Context c) {
        File f = modelFile(c);
        if (!f.exists() || f.length() < 10_000_000L) return false;
        try (InputStream in = new FileInputStream(f)) {
            byte[] m = new byte[4];
            if (in.read(m) != 4) return false;
            // ggml magic 0x67676d6c (little-endian)
            return (m[0] & 0xff) == 0x6c && (m[1] & 0xff) == 0x6d && (m[2] & 0xff) == 0x67 && (m[3] & 0xff) == 0x67;
        } catch (Exception e) { return false; }
    }

    public static String systemInfo() { return supported() ? nSystemInfo() : "unsupported"; }

    // ---------- تنزيل النموذج ----------
    public interface Progress { void on(long done, long total); }

    /** بيرجّع null إذا زبط، وإلّا رسالة الغلط. */
    public static String download(Context c, String url, Progress p, AtomicBoolean cancel) {
        File out = modelFile(c), part = new File(c.getFilesDir(), "quran-whisper.part");
        HttpURLConnection con = null;
        try {
            con = (HttpURLConnection) new URL(url).openConnection();
            con.setInstanceFollowRedirects(true);
            con.setConnectTimeout(20000);
            con.setReadTimeout(30000);
            int code = con.getResponseCode();
            if (code / 100 != 2) return "السيرفر ردّ " + code;
            long total = con.getContentLengthLong(), done = 0, lastTick = 0;
            try (InputStream in = con.getInputStream(); OutputStream os = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                int n;
                while ((n = in.read(buf)) > 0) {
                    if (cancel != null && cancel.get()) { part.delete(); return "انلغى"; }
                    os.write(buf, 0, n);
                    done += n;
                    long now = System.currentTimeMillis();
                    if (now - lastTick > 250) { lastTick = now; p.on(done, total); }
                }
            }
            if (total > 0 && part.length() != total) { part.delete(); return "التنزيل ما كمل"; }
            if (out.exists()) out.delete();
            if (!part.renameTo(out)) return "ما قدرنا نحفظ الملف";
            p.on(out.length(), out.length());
            if (!modelReady(c)) { out.delete(); return "الملف اللي نزل مش صالح"; }
            return null;
        } catch (Exception e) {
            part.delete();
            return "ما قدرنا ننزّل: " + e.getMessage();
        } finally {
            if (con != null) con.disconnect();
        }
    }

    // ---------- التسجيل والتعرّف ----------
    private final Context context;
    private final Listener listener;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final AtomicBoolean busy = new AtomicBoolean(false);
    private final AtomicInteger pendingFinals = new AtomicInteger(0);
    private volatile boolean running = false;
    private volatile int chunkId = 0;
    private Thread recThread;

    public WhisperEngine(Context c, Listener l) { context = c.getApplicationContext(); listener = l; }

    public boolean isRunning() { return running; }

    public void start() {
        if (running) return;
        running = true;
        worker.execute(() -> {
            if (!ensureModel()) { running = false; listener.onState("stopped"); return; }
            recThread = new Thread(this::recordLoop, "thikr-rec");
            recThread.start();
        });
    }

    public void stop() { running = false; }

    public void release() {
        running = false;
        worker.execute(() -> { synchronized (WhisperEngine.class) { if (ctx != 0) { nFree(ctx); ctx = 0; } } });
        worker.shutdown();
    }

    private boolean ensureModel() {
        synchronized (WhisperEngine.class) {
            if (ctx != 0) return true;
            if (!supported()) { listener.onError("التسميع الدقيق مش مدعوم عهالتلفون"); return false; }
            if (!modelReady(context)) { listener.onError("لازم تنزّل ملف التسميع الدقيق أوّل"); return false; }
            listener.onState("loading");
            ctx = nInit(modelFile(context).getAbsolutePath());
            if (ctx == 0) { listener.onError("ما قدرنا نشغّل النموذج — جرّب تنزّلو من جديد"); return false; }
            return true;
        }
    }

    private int threads() { return Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors())); }

    // منقصّر «نافذة» النموذج على قدّ القطعة: أسرع بكتير
    private int audioCtx(int samples) {
        int frames = (int) Math.ceil(samples / (double) SR * 50.0) + 64;
        return Math.min(1500, Math.max(256, frames));
    }

    private void submit(float[] pcm, boolean fin, int id) {
        if (fin) pendingFinals.incrementAndGet();
        else if (!busy.compareAndSet(false, true)) return;   // النتيجة المبدئية: بس إذا المحرّك فاضي
        worker.execute(() -> {
            try {
                long t0 = System.currentTimeMillis();
                byte[] b;
                synchronized (WhisperEngine.class) {
                    if (ctx == 0) return;
                    b = nTranscribe(ctx, pcm, threads(), audioCtx(pcm.length));
                }
                String text = b == null ? "" : new String(b, StandardCharsets.UTF_8).trim();
                Log.i(TAG, (fin ? "final " : "partial ") + pcm.length / (SR / 1000) + "ms audio, " + (System.currentTimeMillis() - t0) + "ms: " + text);
                if (fin) listener.onFinal(text);
                else if (id == chunkId && pendingFinals.get() == 0 && running) listener.onPartial(text);
            } catch (Throwable t) {
                Log.e(TAG, "transcribe", t);
            } finally {
                if (fin) pendingFinals.decrementAndGet(); else busy.set(false);
            }
        });
    }

    @SuppressLint("MissingPermission")
    private void recordLoop() {
        int min = AudioRecord.getMinBufferSize(SR, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord rec;
        try {
            rec = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, SR, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min, SR * 2));
            if (rec.getState() != AudioRecord.STATE_INITIALIZED) throw new IllegalStateException("mic");
            rec.startRecording();
        } catch (Throwable t) {
            running = false;
            listener.onError("ما قدرنا نفتح الميكروفون");
            listener.onState("stopped");
            return;
        }
        listener.onState("listening");

        short[] sb = new short[FRAME];
        float[] frame = new float[FRAME];
        float[] chunk = new float[MAX_CHUNK + SR];
        int len = 0;
        float[] pre = new float[PREROLL];
        int preLen = 0;
        boolean speech = false;
        int silenceMs = 0, sinceSpeech = 0;
        int lastPartialAt = 0;
        float noise = 0.004f;

        while (running) {
            int got = 0;
            while (got < FRAME && running) {
                int r = rec.read(sb, got, FRAME - got);
                if (r <= 0) break;
                got += r;
            }
            if (got < FRAME) continue;
            double sum = 0;
            for (int i = 0; i < FRAME; i++) { frame[i] = sb[i] / 32768f; sum += frame[i] * frame[i]; }
            float rms = (float) Math.sqrt(sum / FRAME);
            boolean voiced = rms > Math.max(0.012f, noise * 3f);
            if (!voiced) noise = noise * 0.98f + rms * 0.02f;

            if (!speech) {
                // منحتفظ بآخر ٣٠٠ms حتى ما يروح أوّل الكلمة
                if (preLen + FRAME > PREROLL) { int drop = preLen + FRAME - PREROLL; System.arraycopy(pre, drop, pre, 0, preLen - drop); preLen -= drop; }
                System.arraycopy(frame, 0, pre, preLen, FRAME); preLen += FRAME;
                if (voiced) {
                    speech = true; silenceMs = 0;
                    System.arraycopy(pre, 0, chunk, 0, preLen); len = preLen; preLen = 0;
                    lastPartialAt = len; chunkId++;
                }
                continue;
            }

            System.arraycopy(frame, 0, chunk, len, FRAME); len += FRAME;
            silenceMs = voiced ? 0 : silenceMs + 30;

            if (silenceMs >= SILENCE_END_MS) {
                // خلصت الجملة
                int keep = Math.max(SR / 2, len - (silenceMs - 200) * SR / 1000);
                float[] out = new float[keep];
                System.arraycopy(chunk, 0, out, 0, keep);
                submit(out, true, chunkId);
                chunkId++;
                speech = false; len = 0; silenceMs = 0;
            } else if (len >= MAX_CHUNK) {
                // قطعة طويلة بلا وقف: منقصّ عند أهدى نقطة بآخر ثانية ونص
                int cut = quietestCut(chunk, len);
                float[] out = new float[cut];
                System.arraycopy(chunk, 0, out, 0, cut);
                submit(out, true, chunkId);
                chunkId++;
                System.arraycopy(chunk, cut, chunk, 0, len - cut);
                len -= cut;
                lastPartialAt = len;
            } else if (len - lastPartialAt >= PARTIAL_EVERY && len >= SR) {
                lastPartialAt = len;
                float[] out = new float[len];
                System.arraycopy(chunk, 0, out, 0, len);
                submit(out, false, chunkId);
            }
        }
        try { rec.stop(); } catch (Throwable ignored) {}
        rec.release();
        // آخر قطعة
        if (speech && len > SR / 3) {
            float[] out = new float[len];
            System.arraycopy(chunk, 0, out, 0, len);
            submit(out, true, chunkId);
        }
        chunkId++;
        listener.onState("stopped");
    }

    private static int quietestCut(float[] a, int len) {
        int from = Math.max(SR, len - SR * 3 / 2), best = len, bestE = Integer.MAX_VALUE;
        for (int s = from; s + FRAME <= len; s += FRAME) {
            double e = 0;
            for (int i = s; i < s + FRAME; i++) e += a[i] * a[i];
            int ei = (int) (e * 1e6);
            if (ei < bestE) { bestE = ei; best = s + FRAME / 2; }
        }
        return best;
    }
}

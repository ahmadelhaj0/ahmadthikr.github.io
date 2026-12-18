package io.github.ahmadelhaj0.thikr;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * التلاوة بالخلفية: بتضلّ شغّالة لو طفيت الشاشة أو طلعت من التطبيق.
 * Foreground service مع إشعار فيه «إيقاف مؤقّت» و«إيقاف».
 * مشغّلين (MediaPlayer): الآية الجاية بتتحضّر وبتبلّش لحالها بلا وقفة (setNextMediaPlayer).
 */
public class QuranAudioService extends Service {

    public interface Listener {
        void onItem(int index);
        void onProgress(int index, int posMs);
        void onState(String state);
        void onError(int index, String msg);
    }

    static final String TAG = "ThikrAudio";
    static final String CHANNEL = "quran_audio";
    static final int NOTIF_ID = 7301;
    static final String ACT_PLAY = "thikr.audio.PLAY", ACT_PAUSE = "thikr.audio.PAUSE",
            ACT_RESUME = "thikr.audio.RESUME", ACT_STOP = "thikr.audio.STOP";

    static volatile Listener listener;
    static volatile QuranAudioService instance;

    static class Item { String url, title; int startMs; volatile File cached; volatile boolean dlFailed; }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Item> items = new ArrayList<>();
    private int index = 0;
    private MediaPlayer cur, next;
    private boolean curReady = false, paused = false;
    private String subtitle = "";
    private WifiManager.WifiLock wifiLock;
    private AudioManager am;
    private AudioFocusRequest focusReq;
    // تنزيل الآيات الجاية مسبقاً عالتلفون: إذا النت بطيء، ما بيعلّق الصوت بنصّ الآية
    private ExecutorService dl;
    private final Set<Integer> dlBusy = new HashSet<>();
    private int gen = 0;          // بيتغيّر مع كل لائحة جديدة، ليتجاهل التنزيلات القديمة
    private int retries = 0;      // إعادة محاولة للآية نفسها قبل ما نقول إنّو المصدر خربان
    static final int AHEAD = 5;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) { wifiLock = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "thikr:audio"); wifiLock.setReferenceCounted(false); }
        } catch (Throwable ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent == null ? null : intent.getAction();
        // لازم نطلّع الإشعار بسرعة (شرط أندرويد للـ foreground service)
        startFg(notification());
        if (ACT_PLAY.equals(act)) {
            try {
                JSONArray arr = new JSONArray(intent.getStringExtra("items"));
                items.clear();
                for (int i = 0; i < arr.length(); i++) {
                    JSONObject o = arr.getJSONObject(i);
                    Item it = new Item();
                    it.url = o.getString("url");
                    it.title = o.optString("title", "");
                    it.startMs = o.optInt("startMs", 0);
                    items.add(it);
                }
                gen++; dlBusy.clear(); retries = 0; clearCache();
                subtitle = intent.getStringExtra("subtitle") == null ? "" : intent.getStringExtra("subtitle");
                startAt(intent.getIntExtra("index", 0));
            } catch (Exception e) {
                Log.e(TAG, "bad playlist", e);
                stopAll();
            }
        } else if (ACT_PAUSE.equals(act)) pause();
        else if (ACT_RESUME.equals(act)) resume();
        else if (ACT_STOP.equals(act)) stopAll();
        return START_NOT_STICKY;
    }

    private void startFg(Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF_ID, n);
        } catch (Throwable t) { Log.e(TAG, "startForeground", t); }
    }

    // ---------- التشغيل ----------
    private MediaPlayer make() {
        MediaPlayer mp = new MediaPlayer();
        mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
        mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
        return mp;
    }

    private void release(MediaPlayer mp) { if (mp != null) try { mp.reset(); mp.release(); } catch (Throwable ignored) {} }

    private void startAt(int i) {
        release(cur); release(next); cur = null; next = null;
        if (i < 0 || i >= items.size()) { stopAll(); return; }
        index = i; paused = false; curReady = false;
        requestFocus();
        if (wifiLock != null) try { wifiLock.acquire(); } catch (Throwable ignored) {}
        final MediaPlayer mp = make();
        cur = mp;
        try {
            mp.setDataSource(srcOf(items.get(i)));
            mp.setOnPreparedListener(p -> {
                if (p != cur) return;
                curReady = true; retries = 0;
                int st = items.get(index).startMs;
                if (st > 0) p.seekTo(st);
                p.start();
                emitItem(); emitState("playing"); updateNotif();
                prepareNext();
            });
            wire(mp);
            mp.prepareAsync();
        } catch (Exception e) { fail(i, e); }
        updateNotif();
        tick();
        prefetch();
    }

    private void wire(MediaPlayer mp) {
        mp.setOnCompletionListener(p -> {
            if (p != cur) return;
            if (next != null) {
                // التالي بلّش لحالو (setNextMediaPlayer)
                MediaPlayer old = cur; cur = next; next = null; index++;
                release(old);
                emitItem(); updateNotif();
                prepareNext();
                prefetch();
            } else if (index + 1 < items.size()) {
                startAt(index + 1);   // ما لحق يتحضّر: منبلّش عادي
            } else {
                emitState("ended");
                stopAll();
            }
        });
        mp.setOnErrorListener((p, what, extra) -> {
            if (p == cur) fail(index, new Exception("media error " + what + "/" + extra));
            else if (p == next) { release(next); next = null; }
            return true;
        });
    }

    private void prepareNext() {
        final int ni = index + 1;
        if (ni >= items.size() || cur == null || next != null) return;
        Item it = items.get(ni);
        // إذا عم يتنزّل هلّق، منستنّاه (بيرجع بينادينا لمّا يخلص)
        if (isRemote(it) && it.cached == null && !it.dlFailed && dlBusy.contains(ni)) return;
        final MediaPlayer mp = make();
        next = mp;
        try {
            mp.setDataSource(srcOf(it));
            wire(mp);
            mp.setOnPreparedListener(p -> {
                if (p != next || cur == null) return;
                try { cur.setNextMediaPlayer(p); } catch (Throwable t) { Log.w(TAG, "setNext", t); }
            });
            mp.prepareAsync();
        } catch (Exception e) { release(mp); next = null; }
    }

    private void fail(int i, Exception e) {
        Log.e(TAG, "play failed " + i, e);
        // النت قطع لحظة؟ منرجع منجرّب نفس الآية مرّتين قبل ما نغيّر المصدر
        if (retries < 2 && i >= 0 && i < items.size()) {
            retries++;
            final int g = gen;
            release(cur); release(next); cur = null; next = null;
            main.postDelayed(() -> { if (g == gen && !paused) startAt(i); }, 1500L * retries);
            return;
        }
        retries = 0;
        Listener l = listener; if (l != null) l.onError(i, String.valueOf(e.getMessage()));
        stopAll();
    }

    private void pause() {
        if (cur != null && curReady) try { cur.pause(); } catch (Throwable ignored) {}
        paused = true; emitState("paused"); updateNotif();
    }

    private void resume() {
        if (cur != null && curReady) { requestFocus(); try { cur.start(); } catch (Throwable ignored) {} }
        paused = false; emitState("playing"); updateNotif(); tick();
    }

    void stopAll() {
        gen++; dlBusy.clear();
        release(cur); release(next); cur = null; next = null; items.clear();
        clearCache();
        if (wifiLock != null) try { wifiLock.release(); } catch (Throwable ignored) {}
        abandonFocus();
        emitState("stopped");
        try { stopForeground(true); } catch (Throwable ignored) {}
        stopSelf();
    }

    @Override public void onDestroy() {
        instance = null; release(cur); release(next);
        if (dl != null) dl.shutdownNow();
        super.onDestroy();
    }

    // ---------- تنزيل مسبق ----------
    private static boolean isRemote(Item it) { return it.url != null && it.url.startsWith("http") && it.startMs == 0; }
    private String srcOf(Item it) { File f = it.cached; return (f != null && f.length() > 0) ? f.getAbsolutePath() : it.url; }
    private File cacheDir() { File d = new File(getCacheDir(), "qa"); d.mkdirs(); return d; }
    private void clearCache() {
        File[] fs = new File(getCacheDir(), "qa").listFiles();
        if (fs != null) for (File f : fs) try { f.delete(); } catch (Throwable ignored) {}
    }

    private void prefetch() {
        if (items.size() < 2) return;       // سورة كاملة بملف واحد: منشغّلها عادي
        if (dl == null) dl = Executors.newFixedThreadPool(2);
        final int g = gen;
        for (int k = index; k < Math.min(items.size(), index + 1 + AHEAD); k++) {
            final Item it = items.get(k);
            if (!isRemote(it) || it.cached != null || it.dlFailed || dlBusy.contains(k)) continue;
            dlBusy.add(k);
            final int idx = k;
            dl.execute(() -> {
                File out = new File(cacheDir(), g + "_" + idx + ".mp3");
                boolean ok = download(it.url, out);
                main.post(() -> {
                    if (g != gen) { out.delete(); return; }
                    dlBusy.remove(idx);
                    if (ok) it.cached = out; else it.dlFailed = true;
                    if (idx == index + 1 && next == null && cur != null && curReady) prepareNext();
                });
            });
        }
    }

    private static boolean download(String url, File out) {
        File part = new File(out.getPath() + ".part");
        for (int t = 0; t < 3; t++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(10000); c.setReadTimeout(20000);
                c.setInstanceFollowRedirects(true);
                if (c.getResponseCode() / 100 != 2) { if (c.getResponseCode() == 404) return false; throw new Exception("http " + c.getResponseCode()); }
                try (InputStream in = c.getInputStream(); FileOutputStream fo = new FileOutputStream(part)) {
                    byte[] b = new byte[32768]; int n;
                    while ((n = in.read(b)) > 0) fo.write(b, 0, n);
                }
                if (part.length() > 1000 && part.renameTo(out)) return true;
            } catch (Throwable e) {
                Log.w(TAG, "prefetch " + url + " try " + t, e);
                try { Thread.sleep(1000L * (t + 1)); } catch (InterruptedException ie) { return false; }
            } finally { if (c != null) c.disconnect(); }
        }
        part.delete();
        return false;
    }

    // ---------- أحداث لـ JavaScript ----------
    private void emitItem() { Listener l = listener; if (l != null) l.onItem(index); }
    private void emitState(String s) { Listener l = listener; if (l != null) l.onState(s); }
    private void tick() {
        main.removeCallbacks(ticker);
        main.postDelayed(ticker, 500);
    }
    private final Runnable ticker = new Runnable() {
        @Override public void run() {
            if (cur == null || paused) return;
            try { if (curReady && cur.isPlaying()) { Listener l = listener; if (l != null) l.onProgress(index, cur.getCurrentPosition()); } } catch (Throwable ignored) {}
            main.postDelayed(this, 500);
        }
    };

    // ---------- صوت المكالمات وغيرها ----------
    private final AudioManager.OnAudioFocusChangeListener focus = change -> {
        if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) { if (!paused) pause(); }
    };
    private void requestFocus() {
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setOnAudioFocusChangeListener(focus).build();
            am.requestAudioFocus(focusReq);
        } else {
            am.requestAudioFocus(focus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
        }
    }
    private void abandonFocus() {
        if (am == null) return;
        if (Build.VERSION.SDK_INT >= 26) { if (focusReq != null) am.abandonAudioFocusRequest(focusReq); }
        else am.abandonAudioFocus(focus);
    }

    // ---------- الإشعار ----------
    private PendingIntent svc(String action, int code) {
        Intent i = new Intent(this, QuranAudioService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification notification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "تلاوة القرآن", NotificationManager.IMPORTANCE_LOW);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            b = new Notification.Builder(this, CHANNEL);
        } else {
            b = new Notification.Builder(this);
        }
        String title = (index < items.size()) ? items.get(index).title : "تلاوة القرآن";
        Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
        PendingIntent openPi = open == null ? null : PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        b.setSmallIcon(R.drawable.ic_stat_icon)
                .setContentTitle(title)
                .setContentText(subtitle)
                .setOngoing(!paused)
                .setOnlyAlertOnce(true)
                .setShowWhen(false);
        if (openPi != null) b.setContentIntent(openPi);
        if (paused) b.addAction(new Notification.Action.Builder(null, "▶️ كمّل", svc(ACT_RESUME, 2)).build());
        else b.addAction(new Notification.Action.Builder(null, "⏸️ وقفة", svc(ACT_PAUSE, 3)).build());
        b.addAction(new Notification.Action.Builder(null, "⏹️ إيقاف", svc(ACT_STOP, 4)).build());
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }

    private void updateNotif() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && !items.isEmpty()) try { nm.notify(NOTIF_ID, notification()); } catch (Throwable ignored) {}
    }
}

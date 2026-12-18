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
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.exoplayer.DefaultLoadControl;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory;
import androidx.media3.extractor.DefaultExtractorsFactory;
import java.io.File;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * التلاوة بالخلفية: بتضلّ شغّالة لو طفيت الشاشة أو طلعت من التطبيق.
 * منستعمل ExoPlayer (نفس مشغّل يوتيوب): بيشغّل الآيات ورا بعض كلائحة وحدة،
 * بيحضّر الجايين من قبل (لحدّ دقيقتين)، فما في تقطيش لا بآخر الآية ولا إذا النت بطّأ.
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

    static class Item { String url, title; int startMs; }

    private final Handler main = new Handler(Looper.getMainLooper());
    private final List<Item> items = new ArrayList<>();
    private int index = 0;
    private ExoPlayer player;
    private boolean paused = false;
    private int retries = 0;
    private String subtitle = "";
    private AudioManager am;
    private AudioFocusRequest focusReq;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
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
                subtitle = intent.getStringExtra("subtitle") == null ? "" : intent.getStringExtra("subtitle");
                retries = 0;
                startAt(intent.getIntExtra("index", 0), -1);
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
    private static Uri uriOf(String url) {
        if (url.startsWith("/")) return Uri.fromFile(new File(url));   // ملف محفوظ عالتلفون
        return Uri.parse(url);
    }

    private ExoPlayer ensurePlayer() {
        if (player != null) return player;
        // منحضّر لقدّام كتير (دقيقتين): إذا النت بطّأ، الآيات الجايين بيكونو جاهزين
        DefaultLoadControl lc = new DefaultLoadControl.Builder()
                .setBufferDurationsMs(60000, 120000, 1500, 3000)
                .build();
        // السورة كاملة بملف واحد: منقفز لأوّل الآية بدقّة (ملفات mp3 بسرعة ثابتة)
        DefaultExtractorsFactory ef = new DefaultExtractorsFactory().setConstantBitrateSeekingEnabled(true);
        player = new ExoPlayer.Builder(this)
                .setLoadControl(lc)
                .setMediaSourceFactory(new DefaultMediaSourceFactory(this, ef))
                .build();
        player.setAudioAttributes(new androidx.media3.common.AudioAttributes.Builder()
                .setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_SPEECH).build(), false);
        player.setWakeMode(C.WAKE_MODE_NETWORK);   // بيخلّي التلفون والوايفاي صاحيين وقت التشغيل
        player.addListener(new Player.Listener() {
            @Override public void onMediaItemTransition(MediaItem mi, int reason) {
                if (player == null) return;
                index = player.getCurrentMediaItemIndex();
                emitItem(); updateNotif();
            }
            @Override public void onPlaybackStateChanged(int st) {
                if (st == Player.STATE_READY) retries = 0;
                if (st == Player.STATE_ENDED) { emitState("ended"); stopAll(); }
            }
            @Override public void onPlayerError(PlaybackException e) {
                int i = player == null ? index : player.getCurrentMediaItemIndex();
                long pos = player == null ? 0 : player.getCurrentPosition();
                fail(i, pos, e);
            }
        });
        return player;
    }

    private void startAt(int i, long posMs) {
        if (i < 0 || i >= items.size()) { stopAll(); return; }
        index = i; paused = false;
        requestFocus();
        ExoPlayer p = ensurePlayer();
        List<MediaItem> list = new ArrayList<>();
        for (Item it : items) list.add(MediaItem.fromUri(uriOf(it.url)));
        long start = posMs >= 0 ? posMs : items.get(i).startMs;
        p.setMediaItems(list, i, start);
        p.prepare();
        p.play();
        emitItem(); emitState("playing"); updateNotif();
        tick();
    }

    private void fail(int i, long pos, Exception e) {
        Log.e(TAG, "play failed " + i, e);
        // النت قطع لحظة؟ منرجع منكمّل من نفس المحلّ مرّتين قبل ما نقول إنّو المصدر خربان
        if (retries < 2 && i >= 0 && i < items.size()) {
            retries++;
            final int at = i; final long ps = pos;
            main.postDelayed(() -> { if (player != null && !paused) startAt(at, ps); }, 1500L * retries);
            return;
        }
        retries = 0;
        Listener l = listener; if (l != null) l.onError(i, String.valueOf(e.getMessage()));
        stopAll();
    }

    private void pause() {
        if (player != null) try { player.pause(); } catch (Throwable ignored) {}
        paused = true; emitState("paused"); updateNotif();
    }

    private void resume() {
        if (player != null) { requestFocus(); try { player.play(); } catch (Throwable ignored) {} }
        paused = false; emitState("playing"); updateNotif(); tick();
    }

    void stopAll() {
        main.removeCallbacksAndMessages(null);
        if (player != null) { try { player.release(); } catch (Throwable ignored) {} player = null; }
        items.clear();
        abandonFocus();
        emitState("stopped");
        try { stopForeground(true); } catch (Throwable ignored) {}
        stopSelf();
    }

    @Override public void onDestroy() {
        instance = null;
        if (player != null) { try { player.release(); } catch (Throwable ignored) {} player = null; }
        super.onDestroy();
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
            if (player == null || paused) return;
            try { if (player.isPlaying()) { Listener l = listener; if (l != null) l.onProgress(index, (int) player.getCurrentPosition()); } } catch (Throwable ignored) {}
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

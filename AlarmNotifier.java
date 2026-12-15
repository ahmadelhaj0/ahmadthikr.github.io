package io.github.ahmadelhaj0.thikr;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;

/** إشعار المنبّه: بيضل يرنّ (FLAG_INSISTENT) لحتى تكبس غفوة أو إيقاف، أو بعد ١٠ دقايق. */
public final class AlarmNotifier {
    static final String CHANNEL = "prayer_alarm";
    private static final int BASE_ID = 7000;
    private static final long RING_FOR_MS = 10 * 60 * 1000L;

    private AlarmNotifier() {}

    static Uri alarmSound() {
        Uri u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (u == null) u = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        return u;
    }

    static void ensureChannel(Context ctx) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "منبّه الصلاة", NotificationManager.IMPORTANCE_HIGH);
        ch.setDescription("منبّه بيضل يرنّ وقت الصلاة");
        ch.setSound(alarmSound(), new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build());
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[] {0, 600, 400, 600, 400, 600});
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        ch.setBypassDnd(true);
        nm.createNotificationChannel(ch);
    }

    private static PendingIntent action(Context ctx, String action, int id, String title, String body, int req) {
        Intent i = new Intent(ctx, AlarmReceiver.class)
            .setAction(action)
            .putExtra("id", id)
            .putExtra("title", title)
            .putExtra("body", body);
        return PendingIntent.getBroadcast(ctx, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    public static void ring(Context ctx, int id, String title, String body) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        ensureChannel(ctx);

        Intent full = new Intent(ctx, AlarmActivity.class)
            .putExtra("id", id)
            .putExtra("title", title)
            .putExtra("body", body)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        PendingIntent fullPi = PendingIntent.getActivity(
            ctx, BASE_ID + id, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent snoozePi = action(ctx, AlarmReceiver.ACTION_SNOOZE, id, title, body, 100000 + id);
        PendingIntent stopPi = action(ctx, AlarmReceiver.ACTION_STOP, id, title, body, 200000 + id);
        Icon icon = Icon.createWithResource(ctx, R.drawable.ic_stat_icon);

        Notification n = new Notification.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_icon)
            .setColor(0xFF0F3D2E)
            .setContentTitle(title)
            .setContentText(body)
            .setCategory(Notification.CATEGORY_ALARM)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setShowWhen(true)
            .setTimeoutAfter(RING_FOR_MS)
            .setFullScreenIntent(fullPi, true)
            .setContentIntent(fullPi)
            .setDeleteIntent(stopPi)
            .addAction(new Notification.Action.Builder(icon, "غفوة ٥ دقايق", snoozePi).build())
            .addAction(new Notification.Action.Builder(icon, "إيقاف", stopPi).build())
            .build();
        n.flags |= Notification.FLAG_INSISTENT;
        nm.notify(BASE_ID + id, n);
    }

    public static void stop(Context ctx, int id) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(BASE_ID + id);
    }
}

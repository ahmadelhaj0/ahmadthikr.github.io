package io.github.ahmadelhaj0.thikr;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import java.util.ArrayList;
import java.util.List;

/** بيبرمج المنبّهات بـ AlarmManager (متل منبّه الساعة). */
public final class AlarmScheduler {
    public static final String ACTION_FIRE = "io.github.ahmadelhaj0.thikr.ALARM_FIRE";
    public static final long SNOOZE_MS = 5 * 60 * 1000L;

    private AlarmScheduler() {}

    static Intent fireIntent(Context ctx, AlarmStore.Alarm a) {
        return new Intent(ctx, AlarmReceiver.class)
            .setAction(ACTION_FIRE)
            .putExtra("id", a.id)
            .putExtra("title", a.title)
            .putExtra("body", a.body);
    }

    public static boolean canExact(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        return am != null && am.canScheduleExactAlarms();
    }

    public static void scheduleOne(Context ctx, AlarmStore.Alarm a) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent fire = PendingIntent.getBroadcast(
            ctx, a.id, fireIntent(ctx, a), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (canExact(ctx)) {
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open == null) open = new Intent(ctx, MainActivity.class);
            PendingIntent show = PendingIntent.getActivity(
                ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            try {
                am.setAlarmClock(new AlarmManager.AlarmClockInfo(a.at, show), fire);
                return;
            } catch (SecurityException ignored) {
                // ما في إذن للمنبّه الدقيق: منكمّل بالطريقة العادية تحت
            }
        }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, a.at, fire);
    }

    public static void cancelOne(Context ctx, AlarmStore.Alarm a) {
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        PendingIntent pi = PendingIntent.getBroadcast(
            ctx, a.id, fireIntent(ctx, a), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (am != null && pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    /** بيلغي كل المنبّهات القديمة وبيبرمج اللائحة الجديدة. */
    public static int replaceAll(Context ctx, List<AlarmStore.Alarm> alarms) {
        for (AlarmStore.Alarm old : AlarmStore.load(ctx)) cancelOne(ctx, old);
        long now = System.currentTimeMillis();
        List<AlarmStore.Alarm> keep = new ArrayList<>();
        for (AlarmStore.Alarm a : alarms) {
            if (a.at > now) {
                scheduleOne(ctx, a);
                keep.add(a);
            }
        }
        AlarmStore.save(ctx, keep);
        return keep.size();
    }

    /** بعد إعادة تشغيل التلفون أو تغيير الساعة. */
    public static void rescheduleAll(Context ctx) {
        long now = System.currentTimeMillis();
        List<AlarmStore.Alarm> keep = new ArrayList<>();
        for (AlarmStore.Alarm a : AlarmStore.load(ctx)) {
            if (a.at > now) {
                scheduleOne(ctx, a);
                keep.add(a);
            }
        }
        AlarmStore.save(ctx, keep);
    }

    public static void snooze(Context ctx, int id, String title, String body) {
        AlarmStore.Alarm a = new AlarmStore.Alarm(id, System.currentTimeMillis() + SNOOZE_MS, title, body);
        AlarmStore.put(ctx, a);
        scheduleOne(ctx, a);
    }
}

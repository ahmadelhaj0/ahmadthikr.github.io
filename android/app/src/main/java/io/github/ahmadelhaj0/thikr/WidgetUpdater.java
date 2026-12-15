package io.github.ahmadelhaj0.thikr;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

/** بيحدّث الودجتين، وبيبرمج التحديث الجاي على وقت الصلاة الجاية. */
public final class WidgetUpdater {
    static final String ACTION_REFRESH = "io.github.ahmadelhaj0.thikr.WIDGET_REFRESH";

    private WidgetUpdater() {}

    public static void refreshAll(Context ctx) {
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        int[] pIds = m.getAppWidgetIds(new ComponentName(ctx, PrayerWidget.class));
        if (pIds.length > 0) m.updateAppWidget(pIds, PrayerWidget.render(ctx));
        int[] aIds = m.getAppWidgetIds(new ComponentName(ctx, AdhkarWidget.class));
        if (aIds.length > 0) m.updateAppWidget(aIds, AdhkarWidget.render(ctx));
        if (pIds.length > 0 || aIds.length > 0) scheduleNext(ctx);
    }

    static PendingIntent openApp(Context ctx) {
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open == null) open = new Intent(ctx, MainActivity.class);
        return PendingIntent.getActivity(ctx, 4242, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** التحديث الجاي: عند الصلاة الجاية (أو بعد ساعة كحدّ أقصى). */
    static void scheduleNext(Context ctx) {
        long now = System.currentTimeMillis();
        long next = now + 60 * 60 * 1000L;
        long[] t = WidgetData.times(ctx, WidgetData.today());
        long[] tm = WidgetData.tomorrowTimes(ctx);
        for (long[] arr : new long[][] {t, tm}) {
            if (arr == null) continue;
            for (long x : arr) if (x > now + 1000 && x < next) next = x;
        }
        AlarmManager am = ctx.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(ctx, 4243,
            new Intent(ctx, PrayerWidget.class).setAction(ACTION_REFRESH),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.set(AlarmManager.RTC, next + 2000, pi);
    }
}

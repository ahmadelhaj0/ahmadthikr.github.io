package io.github.ahmadelhaj0.thikr;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;

/** ودجت مواقيت الصلاة. */
public class PrayerWidget extends AppWidgetProvider {
    private static final int[] BOX = {R.id.box0, R.id.box1, R.id.box2, R.id.box3, R.id.box4, R.id.box5};
    private static final int[] NAME = {R.id.name0, R.id.name1, R.id.name2, R.id.name3, R.id.name4, R.id.name5};
    private static final int[] TIME = {R.id.time0, R.id.time1, R.id.time2, R.id.time3, R.id.time4, R.id.time5};

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        WidgetUpdater.refreshAll(ctx);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (WidgetUpdater.ACTION_REFRESH.equals(intent.getAction())) WidgetUpdater.refreshAll(ctx);
    }

    static RemoteViews render(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_prayers);
        v.setOnClickPendingIntent(R.id.root, WidgetUpdater.openApp(ctx));
        String city = WidgetData.city(ctx);
        v.setTextViewText(R.id.city, "🕌 " + (city.isEmpty() ? "مواقيت الصلاة" : city));
        String hj = WidgetData.hijri(ctx, WidgetData.today());
        String greg = new SimpleDateFormat("EEEE d MMMM", WidgetData.AR).format(new Date());
        v.setTextViewText(R.id.date, hj.isEmpty() ? greg : greg + "  ·  " + hj);

        long[] t = WidgetData.times(ctx, WidgetData.today());
        if (t == null) {
            v.setTextViewText(R.id.next, "افتح التطبيق وحدّد موقعك");
            for (int i = 0; i < 6; i++) {
                v.setTextViewText(NAME[i], WidgetData.NAMES[i]);
                v.setTextViewText(TIME[i], "--");
                v.setInt(BOX[i], "setBackgroundResource", R.drawable.widget_cell);
            }
            return v;
        }
        long now = System.currentTimeMillis();
        int next = -1;
        for (int i : new int[] {0, 2, 3, 4, 5}) {
            if (t[i] > now) { next = i; break; }
        }
        for (int i = 0; i < 6; i++) {
            v.setTextViewText(NAME[i], WidgetData.NAMES[i]);
            v.setTextViewText(TIME[i], WidgetData.time(t[i]));
            v.setInt(BOX[i], "setBackgroundResource", i == next ? R.drawable.widget_cell_next : R.drawable.widget_cell);
        }
        if (next >= 0) {
            v.setTextViewText(R.id.next, "الجاية: " + WidgetData.NAMES[next]);
        } else {
            long[] tm = WidgetData.tomorrowTimes(ctx);
            v.setTextViewText(R.id.next, tm != null ? "الفجر بكرا " + WidgetData.time(tm[0]) : "");
        }
        return v;
    }
}

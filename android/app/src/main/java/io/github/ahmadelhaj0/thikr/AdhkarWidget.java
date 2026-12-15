package io.github.ahmadelhaj0.thikr;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

/** ودجت الأذكار: ذكر واحد بكل مرّة، و«قرأت ✓» بينقّص العدد وبينقل للي بعدو. */
public class AdhkarWidget extends AppWidgetProvider {
    static final String READ = "io.github.ahmadelhaj0.thikr.WIDGET_READ";
    static final String SKIP = "io.github.ahmadelhaj0.thikr.WIDGET_SKIP";
    static final String RESET = "io.github.ahmadelhaj0.thikr.WIDGET_RESET";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager m, int[] ids) {
        WidgetUpdater.refreshAll(ctx);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String a = intent.getAction();
        if (READ.equals(a) || SKIP.equals(a) || RESET.equals(a)) {
            handle(ctx, a);
            WidgetUpdater.refreshAll(ctx);
        }
    }

    static void handle(Context ctx, String action) {
        String day = WidgetData.today();
        String kind = WidgetData.kindNow(ctx);
        JSONArray list = WidgetData.adhkar(ctx, kind);
        if (list == null || list.length() == 0) return;
        if (RESET.equals(action)) {
            WidgetData.setLocalDone(ctx, day, kind, false);
            WidgetData.setProgress(ctx, day, kind, 0, WidgetData.count(list, 0));
            return;
        }
        int[] pr = WidgetData.progress(ctx, day, kind, list);
        int idx = pr[0], left = pr[1];
        if (idx >= list.length()) return;
        if (READ.equals(action)) {
            left--;
            buzz(ctx, left <= 0 ? 40 : 12);
        } else {
            left = 0;
        }
        if (left <= 0) {
            idx++;
            left = WidgetData.count(list, idx);
        }
        WidgetData.setProgress(ctx, day, kind, idx, left);
        if (idx >= list.length() && !WidgetData.isDone(ctx, day, kind)) {
            WidgetData.setLocalDone(ctx, day, kind, true);
            WidgetData.addPending(ctx, kind, day);
        }
    }

    private static void buzz(Context ctx, int ms) {
        try {
            Vibrator vb = ctx.getSystemService(Vibrator.class);
            if (vb != null) vb.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
        } catch (Exception ignored) {}
    }

    private static PendingIntent action(Context ctx, String a, int req) {
        return PendingIntent.getBroadcast(ctx, req, new Intent(ctx, AdhkarWidget.class).setAction(a),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static RemoteViews render(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_adhkar);
        String day = WidgetData.today();
        String kind = WidgetData.kindNow(ctx);
        boolean morning = "morning".equals(kind);
        v.setTextViewText(R.id.title, morning ? "🌅 أذكار الصباح" : "🌙 أذكار المساء");
        v.setOnClickPendingIntent(R.id.read, action(ctx, READ, 5101));
        v.setOnClickPendingIntent(R.id.skip, action(ctx, SKIP, 5102));
        v.setOnClickPendingIntent(R.id.reset, action(ctx, RESET, 5103));
        v.setOnClickPendingIntent(R.id.text, WidgetUpdater.openApp(ctx));

        JSONArray list = WidgetData.adhkar(ctx, kind);
        if (list == null || list.length() == 0) {
            v.setTextViewText(R.id.text, "افتح التطبيق مرّة لتنزل الأذكار هون 🤍");
            v.setTextViewText(R.id.sub, "");
            v.setTextViewText(R.id.count, "");
            v.setViewVisibility(R.id.read, View.GONE);
            v.setViewVisibility(R.id.skip, View.GONE);
            v.setViewVisibility(R.id.reset, View.GONE);
            return v;
        }
        int total = list.length();
        int[] pr = WidgetData.progress(ctx, day, kind, list);
        boolean done = WidgetData.isDone(ctx, day, kind) || pr[0] >= total;
        if (done) {
            v.setTextViewText(R.id.text, (morning ? "✓ خلّصت أذكار الصباح" : "✓ خلّصت أذكار المساء") + "\nالله يتقبّل منك 🤍");
            v.setTextViewText(R.id.sub, "");
            v.setTextViewText(R.id.count, WidgetData.num(total) + " / " + WidgetData.num(total));
            v.setProgressBar(R.id.progress, total, total, false);
            v.setViewVisibility(R.id.read, View.GONE);
            v.setViewVisibility(R.id.skip, View.GONE);
            v.setViewVisibility(R.id.reset, View.VISIBLE);
            return v;
        }
        JSONObject item = list.optJSONObject(pr[0]);
        String text = item == null ? "" : item.optString("x");
        String sub = item == null ? "" : item.optString("t");
        int count = WidgetData.count(list, pr[0]);
        v.setTextViewText(R.id.text, text);
        v.setTextViewText(R.id.sub, sub.isEmpty() ? (count > 1 ? "يُقال " + WidgetData.num(count) + " مرّات" : "") : sub);
        v.setTextViewText(R.id.count, WidgetData.num(pr[0] + 1) + " / " + WidgetData.num(total));
        v.setProgressBar(R.id.progress, total, pr[0], false);
        v.setTextViewText(R.id.read, count > 1 ? "قرأت ✓  (" + WidgetData.num(pr[1]) + ")" : "قرأت ✓");
        v.setViewVisibility(R.id.read, View.VISIBLE);
        v.setViewVisibility(R.id.skip, View.VISIBLE);
        v.setViewVisibility(R.id.reset, View.GONE);
        return v;
    }
}

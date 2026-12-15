package io.github.ahmadelhaj0.thikr;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** بيستقبل: رنّ المنبّه، غفوة، إيقاف. */
public class AlarmReceiver extends BroadcastReceiver {
    public static final String ACTION_SNOOZE = "io.github.ahmadelhaj0.thikr.ALARM_SNOOZE";
    public static final String ACTION_STOP = "io.github.ahmadelhaj0.thikr.ALARM_STOP";
    public static final String ACTION_CLOSE_UI = "io.github.ahmadelhaj0.thikr.ALARM_CLOSE_UI";

    @Override
    public void onReceive(Context ctx, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;
        int id = intent.getIntExtra("id", 0);
        String title = intent.getStringExtra("title");
        String body = intent.getStringExtra("body");
        switch (action) {
            case AlarmScheduler.ACTION_FIRE:
                AlarmStore.remove(ctx, id);
                AlarmNotifier.ring(ctx, id, title, body);
                break;
            case ACTION_SNOOZE:
                AlarmNotifier.stop(ctx, id);
                AlarmScheduler.snooze(ctx, id, title, body);
                closeUi(ctx);
                break;
            case ACTION_STOP:
                AlarmNotifier.stop(ctx, id);
                closeUi(ctx);
                break;
            default:
                break;
        }
    }

    private static void closeUi(Context ctx) {
        ctx.sendBroadcast(new Intent(ACTION_CLOSE_UI).setPackage(ctx.getPackageName()));
    }
}

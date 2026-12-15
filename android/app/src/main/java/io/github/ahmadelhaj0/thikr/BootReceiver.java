package io.github.ahmadelhaj0.thikr;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** بعد ما يرجع التلفون يشتغل (أو يتحدّث التطبيق أو تتغيّر الساعة): منرجع نبرمج المنبّهات. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        AlarmScheduler.rescheduleAll(ctx);
        WidgetUpdater.refreshAll(ctx);
    }
}

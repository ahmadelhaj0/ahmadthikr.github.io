package io.github.ahmadelhaj0.thikr;

import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

/** الجسر بين التطبيق (JavaScript) والمنبّه. */
@CapacitorPlugin(name = "PrayerAlarm")
public class PrayerAlarmPlugin extends Plugin {

    @PluginMethod
    public void setAlarms(PluginCall call) {
        JSArray arr = call.getArray("alarms", new JSArray());
        List<AlarmStore.Alarm> list = new ArrayList<>();
        try {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                list.add(new AlarmStore.Alarm(o.getInt("id"), o.getLong("at"), o.optString("title"), o.optString("body")));
            }
        } catch (Exception e) {
            call.reject("منبّهات غير صالحة");
            return;
        }
        int n = AlarmScheduler.replaceAll(getContext(), list);
        JSObject r = new JSObject();
        r.put("scheduled", n);
        call.resolve(r);
    }

    @PluginMethod
    public void test(PluginCall call) {
        long inMs = call.getInt("seconds", 10) * 1000L;
        AlarmStore.Alarm a = new AlarmStore.Alarm(999, System.currentTimeMillis() + inMs, "⏰ تجربة المنبّه", "إذا عم يرنّ، يعني المنبّه شغّال ✓");
        AlarmStore.put(getContext(), a);
        AlarmScheduler.scheduleOne(getContext(), a);
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        NotificationManager nm = getContext().getSystemService(NotificationManager.class);
        JSObject r = new JSObject();
        r.put("exact", AlarmScheduler.canExact(getContext()));
        r.put("fullScreen", Build.VERSION.SDK_INT < 34 || (nm != null && nm.canUseFullScreenIntent()));
        r.put("notifications", nm != null && nm.areNotificationsEnabled());
        r.put("count", AlarmStore.load(getContext()).size());
        call.resolve(r);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) open(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
        call.resolve();
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34) open(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
        call.resolve();
    }

    private void open(String action) {
        try {
            Intent i = new Intent(action, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        }
    }
}

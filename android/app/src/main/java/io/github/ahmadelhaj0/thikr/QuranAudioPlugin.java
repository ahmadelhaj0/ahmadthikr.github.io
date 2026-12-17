package io.github.ahmadelhaj0.thikr;

import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** الجسر بين JavaScript وخدمة التلاوة بالخلفية. */
@CapacitorPlugin(name = "QuranAudio")
public class QuranAudioPlugin extends Plugin {

    @Override
    public void load() {
        QuranAudioService.listener = new QuranAudioService.Listener() {
            @Override public void onItem(int index) { JSObject o = new JSObject(); o.put("index", index); notifyListeners("item", o); }
            @Override public void onProgress(int index, int pos) { JSObject o = new JSObject(); o.put("index", index); o.put("pos", pos); notifyListeners("progress", o); }
            @Override public void onState(String s) { JSObject o = new JSObject(); o.put("state", s); notifyListeners("state", o); }
            @Override public void onError(int index, String m) { JSObject o = new JSObject(); o.put("index", index); o.put("message", m); notifyListeners("error", o); }
        };
    }

    private void send(String action, Intent extra) {
        Intent i = extra != null ? extra : new Intent();
        i.setClass(getContext(), QuranAudioService.class);
        i.setAction(action);
        if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(i);
        else getContext().startService(i);
    }

    /** items: [{url, title, startMs}], index, subtitle */
    @PluginMethod
    public void play(PluginCall call) {
        JSArray items = call.getArray("items");
        if (items == null || items.length() == 0) { call.reject("no items"); return; }
        Intent i = new Intent();
        i.putExtra("items", items.toString());
        int idx = call.getInt("index", 0);          // int عادي، مش Integer
        i.putExtra("index", idx);
        i.putExtra("subtitle", call.getString("subtitle", ""));
        try { send(QuranAudioService.ACT_PLAY, i); call.resolve(); }
        catch (Exception e) { call.reject("ما قدرنا نشغّل التلاوة: " + e.getMessage()); }
    }

    @PluginMethod public void pause(PluginCall call) { if (QuranAudioService.instance != null) send(QuranAudioService.ACT_PAUSE, null); call.resolve(); }
    @PluginMethod public void resume(PluginCall call) { if (QuranAudioService.instance != null) send(QuranAudioService.ACT_RESUME, null); call.resolve(); }
    @PluginMethod public void stop(PluginCall call) { if (QuranAudioService.instance != null) send(QuranAudioService.ACT_STOP, null); call.resolve(); }
}

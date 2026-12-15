package io.github.ahmadelhaj0.thikr;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** التطبيق بيبعت المواقيت والأذكار للودجت، وبياخد منها شو انقرا. */
@CapacitorPlugin(name = "ThikrWidget")
public class ThikrWidgetPlugin extends Plugin {

    @PluginMethod
    public void update(PluginCall call) {
        JSObject d = call.getData();
        WidgetData.save(getContext(), d.optJSONArray("days"), d.optString("city", null), d.optJSONObject("adhkar"), d.optJSONObject("done"));
        WidgetUpdater.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void takeCompletions(PluginCall call) {
        JSObject r = new JSObject();
        r.put("items", WidgetData.takePending(getContext()));
        call.resolve(r);
    }
}

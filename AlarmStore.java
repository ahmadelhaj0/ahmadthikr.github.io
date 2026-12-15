package io.github.ahmadelhaj0.thikr;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** بيحفظ لائحة المنبّهات عالتلفون، لنرجع نبرمجها بعد إعادة التشغيل. */
public final class AlarmStore {
    private static final String PREFS = "thikr_alarms";
    private static final String KEY = "list";

    public static final class Alarm {
        public final int id;
        public final long at;
        public final String title;
        public final String body;

        public Alarm(int id, long at, String title, String body) {
            this.id = id;
            this.at = at;
            this.title = title == null ? "" : title;
            this.body = body == null ? "" : body;
        }
    }

    private AlarmStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static synchronized List<Alarm> load(Context ctx) {
        List<Alarm> out = new ArrayList<>();
        try {
            JSONArray arr = new JSONArray(prefs(ctx).getString(KEY, "[]"));
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.getJSONObject(i);
                out.add(new Alarm(o.getInt("id"), o.getLong("at"), o.optString("title"), o.optString("body")));
            }
        } catch (Exception ignored) {}
        return out;
    }

    public static synchronized void save(Context ctx, List<Alarm> list) {
        JSONArray arr = new JSONArray();
        try {
            for (Alarm a : list) {
                JSONObject o = new JSONObject();
                o.put("id", a.id);
                o.put("at", a.at);
                o.put("title", a.title);
                o.put("body", a.body);
                arr.put(o);
            }
        } catch (Exception ignored) {}
        prefs(ctx).edit().putString(KEY, arr.toString()).apply();
    }

    public static synchronized void put(Context ctx, Alarm alarm) {
        List<Alarm> list = load(ctx);
        List<Alarm> next = new ArrayList<>();
        for (Alarm a : list) if (a.id != alarm.id) next.add(a);
        next.add(alarm);
        save(ctx, next);
    }

    public static synchronized void remove(Context ctx, int id) {
        List<Alarm> list = load(ctx);
        List<Alarm> next = new ArrayList<>();
        for (Alarm a : list) if (a.id != id) next.add(a);
        save(ctx, next);
    }
}

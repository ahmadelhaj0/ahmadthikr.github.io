package io.github.ahmadelhaj0.thikr;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.NumberFormat;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** البيانات يلّي بيبعتها التطبيق للودجت: المواقيت (٣٠ يوم)، الأذكار، ومين انقرا اليوم. */
public final class WidgetData {
    private static final String PREFS = "thikr_widget";
    static final Locale AR = Locale.forLanguageTag("ar-LB");
    static final String[] NAMES = {"الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"};

    private WidgetData() {}

    static SharedPreferences p(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String day(long ms) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(ms));
    }

    static String today() {
        return day(System.currentTimeMillis());
    }

    static String time(long ms) {
        return new SimpleDateFormat("h:mm a", AR).format(new Date(ms));
    }

    static String num(int n) {
        return NumberFormat.getInstance(AR).format(n);
    }

    static synchronized void save(Context c, JSONArray days, String city, JSONObject adhkar, JSONObject done) {
        SharedPreferences.Editor e = p(c).edit();
        if (days != null) e.putString("days", days.toString());
        if (city != null) e.putString("city", city);
        if (adhkar != null) e.putString("adhkar", adhkar.toString());
        if (done != null) e.putString("done", done.toString());
        e.apply();
    }

    /** [الفجر، الشروق، الظهر، العصر، المغرب، العشاء] بالـ milliseconds، أو null. */
    static long[] times(Context c, String day) {
        try {
            JSONArray days = new JSONArray(p(c).getString("days", "[]"));
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.getJSONObject(i);
                if (day.equals(d.optString("d"))) {
                    JSONArray t = d.getJSONArray("t");
                    long[] out = new long[6];
                    for (int k = 0; k < 6; k++) out[k] = t.getLong(k);
                    return out;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    /** التاريخ الهجري لهاليوم (بيبعتو التطبيق). */
    static String hijri(Context c, String day) {
        try {
            JSONArray days = new JSONArray(p(c).getString("days", "[]"));
            for (int i = 0; i < days.length(); i++) {
                JSONObject d = days.getJSONObject(i);
                if (day.equals(d.optString("d"))) return d.optString("h", "");
            }
        } catch (Exception ignored) {}
        return "";
    }

    static long[] tomorrowTimes(Context c) {
        Calendar cal = Calendar.getInstance();
        cal.add(Calendar.DAY_OF_MONTH, 1);
        return times(c, day(cal.getTimeInMillis()));
    }

    static String city(Context c) {
        return p(c).getString("city", "");
    }

    /** الصباح من الفجر للعصر، وبعدها المسا. */
    static String kindNow(Context c) {
        long now = System.currentTimeMillis();
        long[] t = times(c, today());
        if (t != null) return (now >= t[0] && now < t[3]) ? "morning" : "evening";
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        return (h >= 4 && h < 15) ? "morning" : "evening";
    }

    static JSONArray adhkar(Context c, String kind) {
        try {
            return new JSONObject(p(c).getString("adhkar", "{}")).optJSONArray(kind);
        } catch (Exception e) {
            return null;
        }
    }

    static boolean isDone(Context c, String day, String kind) {
        if (p(c).getBoolean("local:" + day + ":" + kind, false)) return true;
        try {
            JSONObject d = new JSONObject(p(c).getString("done", "{}")).optJSONObject(day);
            return d != null && d.optBoolean(kind, false);
        } catch (Exception e) {
            return false;
        }
    }

    static void setLocalDone(Context c, String day, String kind, boolean v) {
        p(c).edit().putBoolean("local:" + day + ":" + kind, v).apply();
    }

    /** {رقم الذكر، كم مرّة باقي} */
    static int[] progress(Context c, String day, String kind, JSONArray list) {
        String s = p(c).getString("prog:" + day + ":" + kind, null);
        if (s != null) {
            String[] a = s.split(",");
            try {
                return new int[] {Integer.parseInt(a[0]), Integer.parseInt(a[1])};
            } catch (Exception ignored) {}
        }
        return new int[] {0, count(list, 0)};
    }

    static void setProgress(Context c, String day, String kind, int idx, int left) {
        p(c).edit().putString("prog:" + day + ":" + kind, idx + "," + left).apply();
    }

    static int count(JSONArray list, int idx) {
        if (list == null || idx >= list.length()) return 0;
        JSONObject o = list.optJSONObject(idx);
        return o == null ? 1 : Math.max(1, o.optInt("c", 1));
    }

    /** الأذكار يلّي خلصت من الودجت، لتنبعت للسيرفر لما ينفتح التطبيق. */
    static synchronized void addPending(Context c, String kind, String day) {
        try {
            JSONArray a = new JSONArray(p(c).getString("pending", "[]"));
            JSONObject o = new JSONObject();
            o.put("kind", kind);
            o.put("day", day);
            a.put(o);
            p(c).edit().putString("pending", a.toString()).apply();
        } catch (Exception ignored) {}
    }

    static synchronized JSONArray takePending(Context c) {
        JSONArray a;
        try {
            a = new JSONArray(p(c).getString("pending", "[]"));
        } catch (Exception e) {
            a = new JSONArray();
        }
        p(c).edit().putString("pending", "[]").apply();
        return a;
    }
}

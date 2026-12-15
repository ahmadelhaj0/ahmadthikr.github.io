package io.github.ahmadelhaj0.thikr;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.text.DateFormat;
import java.util.Date;

/** شاشة المنبّه: بتطلع فوق قفل الشاشة، مع زرّين: غفوة وإيقاف. */
public class AlarmActivity extends Activity {
    private int id;
    private String title;
    private String body;
    private final BroadcastReceiver closer = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        readExtras(getIntent());

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(0xFF0F3D2E);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        root.setPadding(dp(24), dp(24), dp(24), dp(24));

        root.addView(text("🕌", 72, Color.WHITE, false));
        root.addView(text(title, 28, Color.WHITE, true));
        root.addView(text(body, 18, 0xFFF3E6C2, false));
        root.addView(text(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()), 40, 0xFFC9A24A, true));

        Button snooze = button("غفوة ٥ دقايق", 0xFFC9A24A, 0xFF1B1405);
        snooze.setOnClickListener(v -> send(AlarmReceiver.ACTION_SNOOZE));
        Button stop = button("إيقاف", Color.WHITE, 0xFF0F3D2E);
        stop.setOnClickListener(v -> send(AlarmReceiver.ACTION_STOP));
        root.addView(snooze);
        root.addView(stop);
        setContentView(root);

        IntentFilter f = new IntentFilter(AlarmReceiver.ACTION_CLOSE_UI);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(closer, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(closer, f);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        readExtras(intent);
    }

    @Override
    protected void onDestroy() {
        try {
            unregisterReceiver(closer);
        } catch (Exception ignored) {}
        super.onDestroy();
    }

    private void readExtras(Intent i) {
        id = i.getIntExtra("id", 0);
        title = i.getStringExtra("title");
        body = i.getStringExtra("body");
        if (title == null) title = "حان وقت الصلاة";
        if (body == null) body = "";
    }

    private void send(String action) {
        sendBroadcast(new Intent(this, AlarmReceiver.class)
            .setAction(action)
            .putExtra("id", id)
            .putExtra("title", title)
            .putExtra("body", body));
        finish();
    }

    private int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setPadding(0, dp(6), 0, dp(6));
        return t;
    }

    private Button button(String s, int bg, int fg) {
        Button b = new Button(this);
        b.setText(s);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 20);
        b.setTextColor(fg);
        b.setAllCaps(false);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bg);
        d.setCornerRadius(dp(18));
        b.setBackground(d);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(64));
        lp.topMargin = dp(16);
        b.setLayoutParams(lp);
        return b;
    }
}

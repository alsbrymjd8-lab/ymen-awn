package com.awn.yemen;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    static final int LIGHT_BG_COLOR = Color.parseColor("#F4F5F7");
    static final int DARK_BG_COLOR = Color.parseColor("#0E1014");

    static final String DEFAULT_PUSH_CHANNEL_ID = "awn_orders";

    // null means follow Android system night mode until JS sends an explicit light/dark override.
    private Boolean explicitDarkMode = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AwnSystemBarPlugin.class);
        super.onCreate(savedInstanceState);

        ensureDefaultPushChannel();

        boolean initialDark = isSystemDarkMode();
        SystemBarStyle barStyle = initialDark
            ? SystemBarStyle.dark(DARK_BG_COLOR)
            : SystemBarStyle.light(LIGHT_BG_COLOR, LIGHT_BG_COLOR);
        EdgeToEdge.enable(this, barStyle, barStyle);

        applySystemBarColors(initialDark);
    }

    @Override
    public void onResume() {
        super.onResume();
        boolean isDark = explicitDarkMode != null ? explicitDarkMode : isSystemDarkMode();
        applySystemBarColors(isDark);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        Window window = getWindow();
        if (window == null) {
            return;
        }
        // Run after Capacitor's SystemBars.handleOnConfigurationChanged posts decorView background reset.
        window.getDecorView().post(() -> {
            boolean isDark = explicitDarkMode != null
                ? explicitDarkMode
                : ((newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
            applySystemBarColors(isDark);
        });
    }

    void setThemePreference(boolean isDark, boolean followSystem) {
        explicitDarkMode = followSystem ? null : isDark;
        applySystemBarColors(isDark);
    }

    private boolean isSystemDarkMode() {
        int nightMode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMode == Configuration.UI_MODE_NIGHT_YES;
    }

    private void applySystemBarColors(boolean isDark) {
        int bgColor = isDark ? DARK_BG_COLOR : LIGHT_BG_COLOR;
        Window window = getWindow();
        if (window == null) {
            return;
        }

        View decorView = window.getDecorView();
        decorView.setBackgroundColor(bgColor);

        View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(bgColor);
        }

        if (bridge != null) {
            WebView webView = bridge.getWebView();
            if (webView != null) {
                webView.setBackgroundColor(bgColor);
            }
        }

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
        controller.setAppearanceLightStatusBars(!isDark);
        controller.setAppearanceLightNavigationBars(!isDark);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            applyLegacyBarColors(window, bgColor);
        }
    }

    @SuppressWarnings("deprecation")
    private void applyLegacyBarColors(Window window, int color) {
        window.setStatusBarColor(color);
        window.setNavigationBarColor(color);
    }

    private void ensureDefaultPushChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null) {
            return;
        }
        NotificationChannel existing = manager.getNotificationChannel(DEFAULT_PUSH_CHANNEL_ID);
        if (existing != null && existing.getImportance() >= NotificationManager.IMPORTANCE_HIGH) {
            return;
        }

        NotificationChannel channel = new NotificationChannel(
            DEFAULT_PUSH_CHANNEL_ID,
            "طلبات عون",
            NotificationManager.IMPORTANCE_HIGH
        );
        channel.setDescription("إشعارات الطلبات الجديدة وتحديثات الحالة");
        channel.enableVibration(true);
        channel.enableLights(true);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);

        AudioAttributes audioAttributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        channel.setSound(
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
            audioAttributes
        );

        manager.createNotificationChannel(channel);
    }
}

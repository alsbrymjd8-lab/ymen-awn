package com.awn.yemen;

import android.app.Activity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AwnSystemBar")
public class AwnSystemBarPlugin extends Plugin {

    @PluginMethod
    public void setTheme(final PluginCall call) {
        final Boolean isDarkObj = call.getBoolean("isDark");
        if (isDarkObj == null) {
            call.reject("Missing required boolean parameter: isDark");
            return;
        }
        final boolean isDark = isDarkObj;
        final boolean followSystem = Boolean.TRUE.equals(call.getBoolean("followSystem", false));

        getBridge().executeOnMainThread(() -> {
            Activity activity = getActivity();
            if (activity instanceof MainActivity) {
                ((MainActivity) activity).setThemePreference(isDark, followSystem);
            }
            call.resolve();
        });
    }
}

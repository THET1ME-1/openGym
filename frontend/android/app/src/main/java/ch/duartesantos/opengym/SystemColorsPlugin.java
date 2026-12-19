package ch.duartesantos.opengym;

import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The wallpaper colour for the app's theme (Settings → Look, "From the wallpaper"): Android 12 and
 * later build a palette from the wallpaper, and its pastel accent tone (system_accent1_200) is the
 * seed the page builds the whole theme from (lib/theme.js). Older Android answers nothing.
 */
@CapacitorPlugin(name = "SystemColors")
public class SystemColorsPlugin extends Plugin {

    @PluginMethod
    public void get(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int c = getContext().getResources().getColor(android.R.color.system_accent1_200, null);
            ret.put("accent", String.format("#%06x", c & 0xFFFFFF));
        }
        call.resolve(ret);
    }
}

package app.vercel.mochi_nu_ashen.twa;

import android.graphics.BitmapFactory;
import android.util.Base64;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;

@CapacitorPlugin(name = "MochiTableWidget")
public class MochiTableWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        String encoded = call.getString("png");
        if (encoded == null || encoded.length() > 2_300_000) {
            call.reject("Invalid room image");
            return;
        }
        try {
            byte[] bytes = Base64.decode(encoded, Base64.DEFAULT);
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            boolean legacySize = bounds.outWidth == 320 && (bounds.outHeight == 320 || bounds.outHeight == 184);
            boolean fullSize = bounds.outWidth > 0 && bounds.outHeight > 0
                    && Math.max(bounds.outWidth, bounds.outHeight) == 640;
            if ((!legacySize && !fullSize) || !"image/png".equals(bounds.outMimeType)) {
                call.reject("Invalid room image");
                return;
            }
            MochiTableWidget.save(getContext(), bytes);
            call.resolve();
        } catch (IllegalArgumentException | IOException error) {
            call.reject("Unable to update room widget", error);
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        MochiTableWidget.clear(getContext());
        call.resolve();
    }
}

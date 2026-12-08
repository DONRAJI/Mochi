package app.vercel.mochi_nu_ashen.twa;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.graphics.Bitmap;
import android.net.Uri;
import android.util.AtomicFile;
import android.view.View;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;

public class MochiTableWidget extends AppWidgetProvider {
    private static AtomicFile snapshot(Context context) {
        return new AtomicFile(new File(context.getFilesDir(), "mochi_table_widget.png"));
    }

    static void save(Context context, byte[] image) throws IOException {
        AtomicFile file = snapshot(context);
        FileOutputStream stream = file.startWrite();
        try {
            stream.write(image);
            file.finishWrite(stream);
        } catch (IOException error) {
            file.failWrite(stream);
            throw error;
        }
        refresh(context);
    }

    static void clear(Context context) {
        snapshot(context).delete();
        refresh(context);
    }

    private static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, MochiTableWidget.class));
        update(context, manager, ids);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        update(context, manager, ids);
    }

    private static void update(Context context, AppWidgetManager manager, int[] ids) {
        if (ids.length == 0) return;
        Bitmap image = null;
        try (FileInputStream stream = snapshot(context).openRead()) {
            image = BitmapFactory.decodeStream(stream);
        } catch (IOException ignored) {
            // 이미지가 없는 식탁에는 앱으로 가는 안내를 표시한다.
        }

        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("mochi://table"), context, MainActivity.class);
        PendingIntent click = PendingIntent.getActivity(
            context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_mochi_table);
        views.setOnClickPendingIntent(R.id.mochi_table_widget, click);
        views.setViewVisibility(R.id.mochi_table_picture, image == null ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.mochi_table_empty, image == null ? View.VISIBLE : View.GONE);
        if (image != null) views.setImageViewBitmap(R.id.mochi_table_picture, image);
        manager.updateAppWidget(ids, views);
    }
}

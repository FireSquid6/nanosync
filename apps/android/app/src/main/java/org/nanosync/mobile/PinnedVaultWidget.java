package org.nanosync.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.DateFormat;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.Date;

public final class PinnedVaultWidget extends AppWidgetProvider {
    private static final String TAG = "PinnedVaultWidget";
    static final String PINNED_ID = "pinnedVaultId";
    static final String OPEN_VAULT = "org.nanosync.mobile.OPEN_PINNED_VAULT";

    record Snapshot(String id, String name, String status, Instant lastSuccess) {}

    static Snapshot snapshot(JSONObject config) {
        JSONObject vault = AppStore.findVault(config, config.optString(PINNED_ID));
        if (vault == null) return null;
        Instant lastSuccess = lastSuccess(vault.opt("lastSuccess"));
        String name = vault.optString("name", "");
        return new Snapshot(vault.optString("id"), name.isBlank() ? "Vault" : name,
                status(vault, lastSuccess), lastSuccess);
    }

    private static String status(JSONObject vault, Instant lastSuccess) {
        if (vault.optBoolean("serverDeleted")) return "Removed on server";
        if (!vault.isNull("error") && !vault.optString("error").isEmpty()) return "Needs attention";
        JSONArray conflicts = vault.optJSONArray("conflicts");
        int count = conflicts == null ? 0 : conflicts.length();
        if (count > 0) return count == 1 ? "1 conflict" : count + " conflicts";
        if (vault.optBoolean("paused")) return "Paused";
        return lastSuccess == null ? "Not synced yet" : "Last sync OK";
    }

    private static Instant lastSuccess(Object value) {
        if (value instanceof Number && ((Number) value).longValue() > 0) {
            return Instant.ofEpochMilli(((Number) value).longValue());
        }
        if (!(value instanceof String)) return null;
        try { return Instant.parse((String) value); }
        catch (DateTimeParseException invalidTimestamp) {
            Log.w(TAG, "Saved widget timestamp is invalid");
            return null;
        }
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        PendingResult result = goAsync();
        new Thread(() -> {
            try {
                AppStore.get(context).refreshWidget(widgetIds);
            } catch (RuntimeException unavailable) {
                Log.w(TAG, "Saved widget status unavailable");
                refresh(context, null, widgetIds);
            } finally {
                result.finish();
            }
        }, "pinned-vault-widget").start();
    }

    static void refresh(Context context, Snapshot snapshot, int[] widgetIds) {
        try {
            AppWidgetManager widgets = AppWidgetManager.getInstance(context);
            if (widgetIds == null) {
                widgetIds = widgets.getAppWidgetIds(new ComponentName(context, PinnedVaultWidget.class));
            }
            if (widgetIds.length == 0) return;
            widgets.updateAppWidget(widgetIds, views(context, snapshot));
        } catch (RuntimeException failure) {
            Log.w(TAG, "Could not refresh home-screen widget");
        }
    }

    static RemoteViews views(Context context, Snapshot snapshot) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.pinned_vault_widget);
        Intent open = new Intent(context, MainActivity.class).setAction(OPEN_VAULT)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (snapshot != null) open.putExtra(PINNED_ID, snapshot.id());
        views.setTextViewText(R.id.widget_name,
                snapshot == null ? context.getString(R.string.widget_not_pinned) : snapshot.name());
        views.setTextViewText(R.id.widget_status,
                snapshot == null ? context.getString(R.string.widget_pin_hint) : snapshot.status());
        Instant lastSuccess = snapshot == null ? null : snapshot.lastSuccess();
        views.setViewVisibility(R.id.widget_last_success, lastSuccess == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_last_success,
                lastSuccess == null ? "" : formattedSuccess(context, lastSuccess));
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent tap = PendingIntent.getActivity(context, 0, open, flags);
        views.setOnClickPendingIntent(android.R.id.background, tap);
        return views;
    }

    private static String formattedSuccess(Context context, Instant instant) {
        DateFormat format = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.SHORT);
        return context.getString(R.string.widget_last_success, format.format(Date.from(instant)));
    }
}

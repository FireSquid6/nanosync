package org.nanosync.mobile;

import android.content.Context;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.time.Instant;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

@RunWith(AndroidJUnit4.class)
public final class PinnedVaultWidgetTest {
    @Test public void tileShowsStatusAndClearsOnRemoval() throws Exception {
        Instant success = Instant.parse("2025-01-02T09:41:00Z");
        JSONObject vault = new JSONObject().put("id", "notes").put("name", "Notes")
                .put("lastSuccess", success.toString()).put("rootPath", "/private/notes");
        JSONArray vaults = new JSONArray().put(vault);
        JSONObject server = new JSONObject().put("vaults", vaults);
        JSONObject config = new JSONObject().put("servers", new JSONArray().put(server))
                .put(PinnedVaultWidget.PINNED_ID, "notes");
        var synced = PinnedVaultWidget.snapshot(config);
        assertEquals(new PinnedVaultWidget.Snapshot("notes", "Notes", "Last sync OK", success), synced);
        vault.put("paused", true).put("conflicts", new JSONArray().put("private.md"));
        var conflict = PinnedVaultWidget.snapshot(config);
        assertEquals(new PinnedVaultWidget.Snapshot("notes", "Notes", "1 conflict", success), conflict);
        vaults.remove(0);
        assertNull(PinnedVaultWidget.snapshot(config));

        var instrumentation = InstrumentationRegistry.getInstrumentation();
        Context context = instrumentation.getTargetContext();
        instrumentation.runOnMainSync(() -> {
            RemoteViews views = PinnedVaultWidget.views(context, conflict);
            View tile = views.apply(context, new FrameLayout(context));
            TextView name = tile.findViewById(R.id.widget_name);
            TextView status = tile.findViewById(R.id.widget_status);
            TextView time = tile.findViewById(R.id.widget_last_success);
            assertEquals("Notes", name.getText().toString());
            assertEquals("1 conflict", status.getText().toString());
            assertEquals(View.VISIBLE, time.getVisibility());
            PinnedVaultWidget.views(context, null).reapply(context, tile);
            assertEquals(context.getString(R.string.widget_not_pinned), name.getText().toString());
            assertEquals(context.getString(R.string.widget_pin_hint), status.getText().toString());
            assertEquals(View.GONE, time.getVisibility());
            assertEquals("", time.getText().toString());
        });
    }
}

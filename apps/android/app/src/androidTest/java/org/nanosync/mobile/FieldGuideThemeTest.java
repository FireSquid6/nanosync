package org.nanosync.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Instrumentation;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.view.ContextThemeWrapper;
import android.view.LayoutInflater;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;

import java.lang.reflect.Method;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public final class FieldGuideThemeTest {
    @Test public void lightScreensAndDialogsUseFieldGuideColors() {
        checkTheme(Configuration.UI_MODE_NIGHT_NO, "#fbf1c7", "#3c3836", "#9d0006");
    }

    @Test public void darkScreensAndDialogsUseFieldGuideColors() {
        checkTheme(Configuration.UI_MODE_NIGHT_YES, "#282828", "#ebdbb2", "#ff6655");
    }

    @Test public void ordinaryAndSecretInputsAllowLongPressAndPaste() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        Activity activity = instrumentation.startActivitySync(new Intent(
                instrumentation.getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        Method inputMethod = MainActivity.class.getDeclaredMethod("input", LinearLayout.class, String.class, boolean.class);
        inputMethod.setAccessible(true);
        try {
            instrumentation.runOnMainSync(() -> {
                ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
                try {
                    clipboard.setPrimaryClip(ClipData.newPlainText("test", "pasted value"));
                    for (boolean secret : new boolean[]{false, true}) {
                        EditText input;
                        try {
                            input = (EditText) inputMethod.invoke(activity, new LinearLayout(activity), "Test input", secret);
                        } catch (ReflectiveOperationException e) {
                            throw new AssertionError(e);
                        }
                        assertTrue("Long-press must allow the native paste menu", input.isLongClickable());
                        assertTrue(input.onTextContextMenuItem(android.R.id.paste));
                        assertEquals("pasted value", input.getText().toString());
                        if (secret) {
                            assertFalse(input.isSaveEnabled());
                            assertTrue(input.getTransformationMethod() instanceof android.text.method.PasswordTransformationMethod);
                        }
                    }
                } finally {
                    clipboard.clearPrimaryClip();
                }
            });
        } finally {
            instrumentation.runOnMainSync(activity::finish);
            instrumentation.waitForIdleSync();
        }
    }

    private void checkTheme(int nightMode, String background, String text, String accent) {
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
            Configuration config = new Configuration(target.getResources().getConfiguration());
            config.uiMode = (config.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | nightMode;
            Context themed = new ContextThemeWrapper(
                    target.createConfigurationContext(config), R.style.FieldGuideTheme);
            assertEquals(Color.parseColor(background), themed.getColor(R.color.fg_bg));
            assertEquals(Color.parseColor(text), color(themed, android.R.attr.textColorPrimary));
            Button button = new Button(themed);
            assertEquals(Color.parseColor(accent), button.getCurrentTextColor());
            assertEquals(Typeface.MONOSPACE, button.getTypeface());
            assertTrue(button.getBackground() instanceof RippleDrawable);
            int minimumTouchHeight = Math.round(48 * themed.getResources().getDisplayMetrics().density);
            assertTrue(button.getMinHeight() >= minimumTouchHeight);
            EditText input = new EditText(themed);
            assertEquals(Color.parseColor(text), input.getCurrentTextColor());
            assertEquals(Typeface.MONOSPACE, input.getTypeface());
            Spinner spinner = new Spinner(themed);
            ArrayAdapter<String> choices = new ArrayAdapter<>(themed, android.R.layout.simple_spinner_dropdown_item,
                    new String[]{"Wi-Fi only"});
            spinner.setAdapter(choices);
            assertEquals(Color.parseColor(text), ((TextView) choices.getView(0, null, spinner)).getCurrentTextColor());
            assertEquals(Color.parseColor(text), ((TextView) choices.getDropDownView(0, null, spinner)).getCurrentTextColor());
            AlertDialog dialog = new AlertDialog.Builder(themed).setTitle("Connect vault").create();
            Context dialogTheme = dialog.getContext();
            assertEquals(Color.parseColor(background), color(dialogTheme, android.R.attr.colorBackground));
            assertEquals(Color.parseColor(text), color(dialogTheme, android.R.attr.textColorPrimary));
            assertEquals(Color.parseColor(accent), color(dialogTheme, android.R.attr.colorAccent));
            TextView vaultChoice = (TextView) LayoutInflater.from(dialogTheme)
                    .inflate(android.R.layout.select_dialog_item, null);
            assertEquals(Color.parseColor(text), vaultChoice.getCurrentTextColor());
        });
    }

    private int color(Context context, int attribute) {
        TypedValue value = new TypedValue();
        assertTrue(context.getTheme().resolveAttribute(attribute, value, true));
        if (value.resourceId == 0) return value.data;
        return context.getColorStateList(value.resourceId).getDefaultColor();
    }
}

package org.nanosync.mobile;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.text.method.PasswordTransformationMethod;
import android.view.ContextThemeWrapper;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.LinearLayout;

import androidx.core.graphics.ColorUtils;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import com.google.android.material.R.attr;
import com.google.android.material.appbar.MaterialToolbar;
import com.google.android.material.color.DynamicColors;
import com.google.android.material.color.MaterialColors;
import com.google.android.material.dialog.MaterialAlertDialogBuilder;
import com.google.android.material.shape.MaterialShapeDrawable;
import com.google.android.material.textfield.TextInputEditText;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.lang.reflect.Method;

import static androidx.appcompat.R.attr.colorPrimary;
import static org.junit.Assert.*;

@RunWith(AndroidJUnit4.class)
public final class MaterialThemeTest {
    @Test public void fallbackAndSystemPalettesFollowLightAndDarkMode() {
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            Context target = InstrumentationRegistry.getInstrumentation().getTargetContext();
            for (int mode : new int[]{Configuration.UI_MODE_NIGHT_NO, Configuration.UI_MODE_NIGHT_YES}) {
                Configuration config = new Configuration(target.getResources().getConfiguration());
                config.uiMode = (config.uiMode & ~Configuration.UI_MODE_NIGHT_MASK) | mode;
                Context fallback = new ContextThemeWrapper(target.createConfigurationContext(config), R.style.NanosyncTheme);
                Context system = DynamicColors.wrapContextIfAvailable(fallback);
                for (Context theme : new Context[]{fallback, system}) {
                    int surface = color(theme, attr.colorSurface);
                    assertEquals(mode == Configuration.UI_MODE_NIGHT_NO, ColorUtils.calculateLuminance(surface) > 0.5);
                    assertContrast(color(theme, attr.colorOnSurface), surface);
                    assertContrast(color(theme, attr.colorOnSurfaceVariant), surface);
                    assertContrast(color(theme, attr.colorOnPrimary), color(theme, colorPrimary));
                    var dialog = new MaterialAlertDialogBuilder(theme);
                    assertTrue(dialog.getBackground() instanceof MaterialShapeDrawable);
                    assertEquals(color(theme, colorPrimary), color(dialog.getContext(), colorPrimary));
                }
                assertContrast(fallback.getColor(R.color.widget_on_surface), fallback.getColor(R.color.widget_surface));
                assertContrast(fallback.getColor(R.color.widget_on_surface_variant), fallback.getColor(R.color.widget_surface));
            }
        });
    }

    @Test public void ordinaryAndSecretMaterialInputsAllowLongPressAndPaste() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        Activity activity = instrumentation.startActivitySync(new Intent(
                instrumentation.getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        try {
            Method inputMethod = MainActivity.class.getDeclaredMethod("input", LinearLayout.class, String.class, boolean.class);
            inputMethod.setAccessible(true);
            instrumentation.runOnMainSync(() -> {
                assertTrue(activity.findViewById(R.id.toolbar) instanceof MaterialToolbar);
                Context fallback = new ContextThemeWrapper(activity.getApplicationContext(), R.style.NanosyncTheme);
                Context system = DynamicColors.wrapContextIfAvailable(fallback);
                assertEquals(color(system, colorPrimary), color(activity, colorPrimary));
                assertTrue((activity.getWindow().getAttributes().flags & WindowManager.LayoutParams.FLAG_SECURE) != 0);
                ClipboardManager clipboard = activity.getSystemService(ClipboardManager.class);
                try {
                    clipboard.setPrimaryClip(ClipData.newPlainText("test", "pasted value"));
                    for (boolean secret : new boolean[]{false, true}) {
                        TextInputEditText input;
                        try {
                            input = (TextInputEditText) inputMethod.invoke(activity, new LinearLayout(activity), "Test input", secret);
                        } catch (ReflectiveOperationException e) {
                            throw new AssertionError(e);
                        }
                        assertTrue("Long-press must allow the native paste menu", input.isLongClickable());
                        assertTrue(input.onTextContextMenuItem(android.R.id.paste));
                        assertEquals("pasted value", input.getText().toString());
                        if (secret) {
                            assertFalse(input.isSaveEnabled());
                            assertTrue(input.getTransformationMethod() instanceof PasswordTransformationMethod);
                            assertEquals(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS,
                                    input.getImportantForAutofill());
                            assertTrue((input.getImeOptions() & EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0);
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

    private static int color(Context context, int attribute) {
        return MaterialColors.getColor(context, attribute, "Material theme");
    }

    private static void assertContrast(int foreground, int background) {
        assertTrue("Normal text must meet WCAG AA contrast", ColorUtils.calculateContrast(foreground, background) >= 4.5);
    }
}

package dev.blood.mobile.onboardingsync

import android.app.Instrumentation
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Rect
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.accessibility.AccessibilityNodeInfo
import dev.blood.mobile.BridgeActivity
import dev.blood.mobile.FixtureResult
import java.util.concurrent.CompletableFuture

internal class BridgeDriver(private val test: Instrumentation) {
    private val ui = test.uiAutomation
    private val context = test.targetContext

    fun run(expected: FixtureResult, nativeWork: suspend () -> String): String {
        val activity = test.startActivitySync(Intent(context, BridgeActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as BridgeActivity
        val report = CompletableFuture<String>()
        test.runOnMainSync {
            activity.armFixture {
                report.complete(nativeWork())
                expected
            }
        }
        val button = awaitView("Run native fixture")
        val clickable = generateSequence(button) { it.parent }.first { it.isClickable && it.isEnabled }
        val bounds = Rect().also(clickable::getBoundsInScreen)
        check(!bounds.isEmpty)
        tap(bounds)
        awaitView(expected.label)
        check(view("Run native fixture") == null)
        if (expected == FixtureResult.PUBLISHED) capture()
        return checkNotNull(report.getNow(null))
    }

    private fun view(label: String): AccessibilityNodeInfo? {
        val root = ui.rootInActiveWindow ?: return null
        if (root.packageName != context.packageName) return null
        return findText(root, label)
    }

    private fun findText(node: AccessibilityNodeInfo, label: String): AccessibilityNodeInfo? {
        if (node.isVisibleToUser && node.text?.toString() == label) return node
        for (index in 0 until node.childCount) {
            val child = node.getChild(index) ?: continue
            findText(child, label)?.let { return it }
        }
        return null
    }

    private fun awaitView(label: String): AccessibilityNodeInfo {
        val deadline = SystemClock.uptimeMillis() + 100_000
        do {
            view(label)?.let { return it }
            check(view(FixtureResult.ERROR.label) == null)
            val remaining = deadline - SystemClock.uptimeMillis()
            check(remaining > 0)
            ui.waitForIdle(100, remaining)
        } while (true)
    }

    private fun tap(bounds: Rect) {
        val down = SystemClock.uptimeMillis()
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
            val event = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action,
                bounds.exactCenterX(), bounds.exactCenterY(), 0)
            try {
                event.source = InputDevice.SOURCE_TOUCHSCREEN
                check(ui.injectInputEvent(event, true))
            } finally {
                event.recycle()
            }
        }
    }

    private fun capture() {
        ui.waitForIdle(200, 5_000)
        val bitmap = checkNotNull(ui.takeScreenshot())
        try {
            context.openFileOutput("bridge-published.png", 0).use {
                check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it))
            }
        } finally {
            bitmap.recycle()
        }
    }
}

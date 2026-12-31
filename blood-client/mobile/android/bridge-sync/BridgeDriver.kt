package dev.blood.mobile.onboardingsync

import android.app.Instrumentation
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Rect
import android.net.TrafficStats
import android.os.Process
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.accessibility.AccessibilityNodeInfo
import dev.blood.mobile.BridgeActivity
import dev.blood.mobile.EntryKind
import dev.blood.mobile.FixtureResult
import java.util.concurrent.CompletableFuture
import java.util.concurrent.atomic.AtomicBoolean

internal class BridgeDriver(private val test: Instrumentation, private val mark: (String) -> Unit) {
    private val ui = test.uiAutomation
    private val context = test.targetContext

    private fun launch() = test.startActivitySync(Intent(context, BridgeActivity::class.java)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) as BridgeActivity

    fun status(expected: String): String {
        val uid = Process.myUid()
        val rx = TrafficStats.getUidRxBytes(uid)
        val tx = TrafficStats.getUidTxBytes(uid)
        check(rx >= 0 && tx >= 0)
        val launcher = checkNotNull(context.packageManager.getLaunchIntentForPackage(context.packageName))
        check(launcher.component?.className == "dev.blood.mobile.StatusActivity")
        test.startActivitySync(launcher.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        mark("status-tap")
        check(view("Run native fixture") == null)
        tap("Sync status")
        val summary = when (expected) {
            "empty" -> "No local sync result available."
            "published" -> "Locally applied revision: 2."
            else -> error("unsupported status proof")
        }
        mark("status-frame")
        awaitView(summary)
        awaitView("Last successful sync: Not recorded.")
        mark("status-back")
        tap("Back")
        awaitView("Read the status of this app’s private replica.")
        check(view(summary) == null && view("Run native fixture") == null)
        mark("status-network")
        check(TrafficStats.getUidRxBytes(uid) == rx && TrafficStats.getUidTxBytes(uid) == tx)
        return "PASS status=$expected pid=${Process.myPid()} taps=2 uid-network-delta=0"
    }

    fun run(expected: FixtureResult, input: EntryKind?, inject: (() -> ByteArray)?,
            nativeWork: suspend (ByteArray?) -> String): String {
        val activity = launch()
        val report = CompletableFuture<String>()
        val invoked = AtomicBoolean(false)
        test.runOnMainSync {
            activity.armFixture(input) { submitted ->
                check(invoked.compareAndSet(false, true) && expected != FixtureResult.ERROR)
                report.complete(nativeWork(submitted))
                expected
            }
        }
        mark("bridge-run")
        tap("Run native fixture")
        if (input != null) {
            mark("native-bounds")
            awaitReady { nativeBounds(activity) }
            if (inject != null) {
                mark("native-inject")
                val bytes = inject()
                try {
                    test.runOnMainSync { activity.fillNativeField(bytes) }
                } finally { bytes.fill(0) }
            }
            check(!invoked.get())
            mark("native-submit")
            tap(awaitReady { nativeBounds(activity) })
            mark("native-result")
        }
        if (expected == FixtureResult.ERROR) mark("refusal-frame")
        awaitView(expected.label)
        test.runOnMainSync { check(activity.nativeSubmitBounds() == null) }
        check(view("Run native fixture") == null)
        if (expected == FixtureResult.ERROR) {
            check(!invoked.get())
            return "REFUSED native-empty pid=${android.os.Process.myPid()}"
        }
        if (expected == FixtureResult.PUBLISHED) {
            awaitView("Sync status")
            capture()
        }
        return checkNotNull(report.getNow(null))
    }

    private fun nativeBounds(activity: BridgeActivity): Rect? {
        var bounds: Rect? = null
        test.runOnMainSync { bounds = activity.nativeSubmitBounds() }
        return bounds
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

    private fun awaitView(label: String): AccessibilityNodeInfo =
        awaitReady(allowError = label == FixtureResult.ERROR.label) { view(label) }

    private fun <T : Any> awaitReady(allowError: Boolean = false, read: () -> T?): T {
        val deadline = SystemClock.uptimeMillis() + 100_000
        do {
            read()?.let { return it }
            check(allowError || view(FixtureResult.ERROR.label) == null)
            val remaining = deadline - SystemClock.uptimeMillis()
            check(remaining > 0)
            ui.waitForIdle(100, remaining)
        } while (true)
    }

    private fun tap(label: String) {
        val button = awaitView(label)
        val clickable = generateSequence(button) { it.parent }.first {
            it.isVisibleToUser && it.isClickable && it.isEnabled && it.packageName == context.packageName
        }
        val bounds = Rect().also(clickable::getBoundsInScreen)
        val window = checkNotNull(ui.rootInActiveWindow)
        val windowBounds = Rect().also(window::getBoundsInScreen)
        check(window.packageName == context.packageName && !bounds.isEmpty && windowBounds.contains(bounds))
        tap(bounds)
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

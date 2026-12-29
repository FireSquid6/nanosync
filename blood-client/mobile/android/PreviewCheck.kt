package dev.blood.mobile

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle

class PreviewCheck : Instrumentation() {
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val report = Bundle()
        val result = try {
            verifyPreview()
            report.putString("stream", "Nanosync JNI preview checks passed\n")
            Activity.RESULT_OK
        } catch (error: Throwable) {
            report.putString("stream", error.stackTraceToString())
            Activity.RESULT_CANCELED
        }
        finish(result, report)
    }

    private fun verifyPreview() {
        val preview = PreviewSession()
        check(preview.dispatch("").root.children.first().label == "Nanosync mobile platform preview")
        val android = preview.dispatch("android")
        check(android.route == "android" && android.root.children.first().label == "Android adapter not connected")
        check(preview.dispatch("lifecycle") == android)
        check(runCatching { preview.dispatch("unsupported") }.exceptionOrNull() is IllegalArgumentException)
        check(preview.frame == android)
        check(preview.dispatch("back").route.isEmpty())
        check(preview.dispatch("ios").root.children.first().label == "iOS adapter not connected")
        val status = preview.dispatch("sync-status")
        check(status.route == "sync-status" && status.root.children.first().label == "Sync status")
        check(status.root.children.any { it.label == "No local sync result available." })
        check(status.root.children.any { it.label == "Last successful sync: Not recorded." })
        check(preview.dispatch("back").route.isEmpty())
        check(PreviewSession().dispatch("").route.isEmpty())

        val input = """{"app":"nanosync","action":"android","value":""}""".encodeToByteArray()
        val short = byteArrayOf(42)
        check(MobileBridge.step(input, byteArrayOf(), short) > short.size && short.single() == 42.toByte())
        val demo = """{"app":"counter","action":"","value":""}""".encodeToByteArray()
        check(MobileBridge.step(demo, byteArrayOf(), short) == 0L && short.single() == 42.toByte())

        val root = """"root":{"kind":"column","key":"overview"}"""
        for (frame in listOf("{$root,\"persist\":true}",
            """{$root,"effects":[{"id":"x","op":"timer","args":{}}]}""")) {
            val packet = ByteArray(Int.SIZE_BYTES) + frame.encodeToByteArray()
            check(runCatching { decodePreviewPacket(packet, packet.size.toLong()) }
                .exceptionOrNull() is IllegalArgumentException)
        }
        val truncated = byteArrayOf(10, 0, 0, 0, 0)
        check(runCatching { decodePreviewPacket(truncated, truncated.size.toLong()) }
            .exceptionOrNull() is IllegalArgumentException)
    }
}

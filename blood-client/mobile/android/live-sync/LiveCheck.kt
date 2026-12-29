package dev.blood.mobile.livesync

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.os.Process
import android.util.Base64
import dev.blood.mobile.Recovery
import dev.blood.mobile.synccrypto.SyncCrypto
import dev.blood.mobile.transport.AndroidHttp
import org.json.JSONObject

private const val DIGEST = "a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567"
private val uuid = Regex("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}")
private val bearerShape = Regex("[A-Za-z0-9_-]{43}")
private val chunks = Regex("[0-9a-f]{128}")

class LiveCheck : Instrumentation() {
    private external fun lockHome(): Int
    private external fun consume(anchor: Int): ByteArray?
    private external fun runPass(anchor: Int, crypto: Class<*>, phase: Int, writer: Boolean, port: Int,
                                 vault: ByteArray, device: ByteArray, uploader: ByteArray, bearer: ByteArray,
                                 master: ByteArray, report: ByteArray): Int

    private var phase = -1
    private var port = 0
    private var point = "launch"

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        phase = arguments?.getString("phase")?.toIntOrNull() ?: -1
        port = arguments?.getString("port")?.toIntOrNull() ?: 0
        start()
    }

    override fun onStart() {
        val (status, report) = try {
            check(phase in 0..9 && port in 1..65535)
            System.loadLibrary("live_jni")
            point = "anchor"
            val anchor = lockHome()
            if (anchor < 0) {
                point = "anchor-$anchor"
                error("private anchor refused")
            }
            val ids = ParcelFileDescriptor.adoptFd(anchor).use { sync(it.fd) }
            val pid = Process.myPid()
            Activity.RESULT_OK to if (phase < 3) "PASS phase=$phase pid=$pid chunks=$ids sha256=$DIGEST"
                else "PASS scenario=$phase pid=$pid"
        } catch (_: Throwable) {
            Activity.RESULT_CANCELED to "FAIL phase=$phase check=$point"
        }
        finish(status, Bundle().apply { putString("stream", "\n$report\n") })
    }

    private fun sync(anchor: Int): String {
        point = "input"
        val input = checkNotNull(consume(anchor))
        val fixture = try { JSONObject(input.decodeToString(throwOnInvalidSequence = true)) }
            finally { input.fill(0) }
        val vault = fixture.getString("vault").also { check(uuid.matches(it)) }
        val writer = Credential(fixture.getJSONObject("writer"))
        val reader = Credential(fixture.getJSONObject("reader"))
        check(writer.device != reader.device)
        val vaultBytes = vault.encodeToByteArray()
        val wrap = Base64.decode(fixture.getString("wrap"), Base64.NO_WRAP)
        val display = Base64.decode(fixture.getString("recovery"), Base64.NO_WRAP)
        val master = ByteArray(32)
        try {
            point = "recovery"
            check(Recovery.unlock(display, wrap, vaultBytes, master) == 1)
            val firstWriter = phase in listOf(0, 4, 6, 9)
            val ids = run(anchor, firstWriter, if (firstWriter) writer else reader, writer, vaultBytes, master)
            if (phase in listOf(2, 3, 7, 8)) {
                val writerIds = run(anchor, true, writer, writer, vaultBytes, master)
                check(ids == writerIds)
            }
            return if (phase < 3) "${ids.substring(0, 64)},${ids.substring(64)}" else ""
        } finally {
            display.fill(0)
            master.fill(0)
        }
    }

    private fun run(anchor: Int, writer: Boolean, device: Credential, uploader: Credential,
                    vault: ByteArray, master: ByteArray): String {
        point = "transport"
        val http = AndroidHttp(targetContext, "http://127.0.0.1:$port", port)
        val bearer = device.token.encodeToByteArray()
        val ids = ByteArray(128)
        val status = try {
            http.run {
                runPass(anchor, SyncCrypto::class.java, phase, writer, port, vault, device.device.encodeToByteArray(),
                    uploader.device.encodeToByteArray(), bearer, master, ids)
            }
        } finally { bearer.fill(0) }
        point = "blood-${status ?: -1}"
        check(status == 0)
        return if (phase < 3) ids.decodeToString().also { check(chunks.matches(it)) } else ""
    }

    private class Credential(value: JSONObject) {
        val device = value.getString("device").also { check(uuid.matches(it)) }
        val token = value.getString("token").also { check(bearerShape.matches(it)) }
    }
}

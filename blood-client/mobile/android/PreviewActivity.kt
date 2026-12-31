package dev.blood.mobile

import android.os.Bundle
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val TAG = "NanosyncPreview"
private const val MAX_PACKET = 8 * 1024 * 1024
private val routes = setOf("", "android", "ios", "sync-status")
private val buttons = setOf("android", "ios", "sync-status", "back")

internal data class PreviewFrame(val route: String, val root: Node)

internal fun decodePreviewPacket(packet: ByteArray, size: Long): PreviewFrame {
    val prefix = Int.SIZE_BYTES
    require(size in (prefix + 1L)..minOf(packet.size, MAX_PACKET).toLong())
    val length = ByteBuffer.wrap(packet).order(ByteOrder.LITTLE_ENDIAN).int
    require(length in 0..minOf(32, size.toInt() - prefix - 1))
    val frameStart = prefix + length
    val route = packet.decodeToString(prefix, frameStart, throwOnInvalidSequence = true)
    require(route in routes)
    val frame = Frame.decode(packet.decodeToString(frameStart, size.toInt(), throwOnInvalidSequence = true))
    require(!frame.persist && frame.effects.isEmpty())
    require(frame.root.kind == "column" && frame.root.children.all { node ->
        node.children.isEmpty() && (node.kind == "text" || (node.kind == "button" && node.key in buttons))
    })
    return PreviewFrame(route, frame.root)
}

internal class PreviewSession {
    private var packet = ByteArray(256)
    var frame: PreviewFrame? by mutableStateOf(null)
        private set

    fun dispatch(action: String): PreviewFrame {
        val input = JSONObject().put("app", "nanosync").put("action", action)
            .put("value", "").toString().encodeToByteArray()
        val state = frame?.route.orEmpty().encodeToByteArray()
        var size = MobileBridge.step(input, state, packet)
        if (size in (packet.size + 1L)..MAX_PACKET.toLong()) {
            packet = ByteArray(size.toInt())
            size = MobileBridge.step(input, state, packet)
        }
        return decodePreviewPacket(packet, size).also { frame = it }
    }
}

class PreviewActivity : ComponentActivity() {
    private val preview = PreviewSession()
    private var failed by mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        send("")
        setContent {
            val colors = if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()
            MaterialTheme(colorScheme = colors) {
                val frame = preview.frame
                BackHandler(enabled = !frame?.route.isNullOrEmpty()) { send("back") }
                MobileScreen(frame?.root, failed) { action, _ -> send(action) }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        send("lifecycle")
    }

    private fun send(action: String) {
        failed = try {
            preview.dispatch(action)
            Log.i(TAG, "Nanosync read-only frame accepted")
            false
        } catch (_: Exception) {
            Log.e(TAG, "Nanosync preview rejected a transition")
            true
        } catch (_: LinkageError) {
            Log.e(TAG, "Nanosync preview could not load JNI")
            true
        }
    }
}

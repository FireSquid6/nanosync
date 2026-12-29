package dev.blood.mobile

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder

private const val RUN = "run-fixture"
private const val BUTTON = "Run native fixture"
private const val TITLE = "Nanosync · Android sync proof"
private const val MAX_PACKET = 8 * 1024 * 1024
private const val OFFLINE = "offline"
private const val OFFLINE_STATUS = "offline-status"
private const val STATUS_LABEL = "Read the status of this app’s private replica."
private val fixtureEffect = Effect("fixture", "nanosync.android.fixture", emptyMap())

enum class FixtureResult(val snapshot: String, val label: String) {
    PENDING("pending", "Enrollment pending approval."),
    APPROVED("approved", "Enrollment approved. Incorrect recovery input refused."),
    RECOVERED("recovered", "Vault recovered in Android Keystore."),
    PUBLISHED("published", "Sync complete. The private replica published to the test server."),
    ERROR("error", "Native fixture failed.");
}

private data class LocalStatus(val applied: Long, val accepted: Long, val conflicts: Long) {
    companion object {
        fun decode(report: ByteArray?): LocalStatus? {
            if (report?.size != 3 * Long.SIZE_BYTES) return null
            val bytes = ByteBuffer.wrap(report).order(ByteOrder.LITTLE_ENDIAN)
            val status = LocalStatus(bytes.long, bytes.long, bytes.long)
            return status.takeIf {
                it.applied >= 0 && it.accepted >= it.applied && it.conflicts >= 0 &&
                    (it.accepted != 0L || it.conflicts != 0L)
            }
        }
    }
}

class BridgeActivity : ComponentActivity() {
    private var root by mutableStateOf<Node?>(null)
    private var failed by mutableStateOf(false)
    private var state = byteArrayOf()
    private var packet = ByteArray(256)
    private var worker: (suspend (ByteArray?) -> FixtureResult)? = null
    private var kind: EntryKind? = null
    private var entry: SecureEntry? = null
    private var secureJob: Job? = null
    private var statusJob: Job? = null
    private var statusOnly = false
    private var active = false

    private external fun readStatus(): ByteArray?

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                MobileScreen(root, failed) { action, value ->
                    if (value.isEmpty()) {
                        when {
                            !statusOnly && action == RUN -> startFixture()
                            statusOnly && action == "sync-status" && root?.key == "bridge-sync" -> showStatus()
                            statusOnly && action == "back" && root?.key == "sync-status" ->
                                dispatch("back", OFFLINE, STATUS_LABEL)
                            else -> Unit
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        active = true
    }

    override fun onPause() {
        active = false
        entry?.dismiss()
        secureJob?.cancel()
        super.onPause()
    }

    internal fun armFixture(input: EntryKind?, run: suspend (ByteArray?) -> FixtureResult) {
        check(state.isEmpty() && worker == null && !statusOnly)
        kind = input
        worker = run
        check(dispatch("", "ready", "Ready to run the private emulator fixture."))
    }

    internal fun openStatusOnly() {
        check(state.isEmpty() && worker == null && !statusOnly)
        statusOnly = true
        check(dispatch("status-only", OFFLINE, STATUS_LABEL))
    }

    private fun showStatus() {
        if (statusJob?.isActive == true) return
        statusJob = lifecycleScope.launch {
            val local = withContext(Dispatchers.IO) {
                try {
                    System.loadLibrary("live_jni")
                    LocalStatus.decode(readStatus())
                } catch (_: LinkageError) {
                    null
                }
            }
            dispatch("status:result", OFFLINE_STATUS, "", local)
        }
    }

    internal fun nativeSubmitBounds() = if (active) entry?.submitBounds() else null

    internal fun fillNativeField(input: ByteArray) {
        check(active)
        checkNotNull(entry).fillField(input)
    }

    private fun startFixture() {
        val run = worker ?: return
        val inputKind = kind
        if (inputKind != null && !active) return
        if (!dispatch(RUN, "working", "Running native worker…")) return
        worker = null
        if (inputKind == null) {
            launchWorker(run, null)
            return
        }
        entry = SecureEntry(this, inputKind) { input ->
            entry = null
            if (!active || input == null) {
                input?.fill(0)
                complete(FixtureResult.ERROR)
            } else {
                secureJob = launchWorker(run, input)
            }
        }.also { it.show() }
    }

    private fun launchWorker(run: suspend (ByteArray?) -> FixtureResult, input: ByteArray?) =
        lifecycleScope.launch(start = CoroutineStart.UNDISPATCHED) {
            val result = try {
                withContext(Dispatchers.IO) {
                    ensureActive()
                    run(input)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                FixtureResult.ERROR
            } catch (_: LinkageError) {
                FixtureResult.ERROR
            } finally {
                input?.fill(0)
            }
            complete(result)
        }

    private fun complete(result: FixtureResult) {
        dispatch("fixture:${result.snapshot}", result.snapshot, result.label)
    }

    private fun dispatch(action: String, expected: String, label: String, local: LocalStatus? = null): Boolean = try {
        val value = local?.let { "${it.applied} ${it.accepted} ${it.conflicts}" }.orEmpty()
        val input = JSONObject().put("app", "nanosync").put("action", action)
            .put("value", value).toString().encodeToByteArray()
        var size = MobileBridge.step(input, state, packet)
        if (size in (packet.size + 1L)..MAX_PACKET.toLong()) {
            packet = ByteArray(size.toInt())
            size = MobileBridge.step(input, state, packet)
        }
        val prefix = Int.SIZE_BYTES
        require(size in (prefix + 1L)..packet.size.toLong())
        val length = ByteBuffer.wrap(packet).order(ByteOrder.LITTLE_ENDIAN).int
        require(length in 1..minOf(32, size.toInt() - prefix - 1))
        val start = prefix + length
        val next = packet.copyOfRange(prefix, start)
        require(next.contentEquals(expected.encodeToByteArray()))
        val json = packet.decodeToString(start, size.toInt(), throwOnInvalidSequence = true)
        require(JSONObject(json).getString("state").isEmpty())
        val frame = Frame.decode(json)
        require(!frame.persist && frame.effects == if (action == RUN) listOf(fixtureEffect) else emptyList())
        validateRoot(frame.root, expected, label)
        state = next
        root = frame.root
        true
    } catch (_: Exception) {
        failed = true
        false
    } catch (_: LinkageError) {
        failed = true
        false
    }

    private fun validateRoot(node: Node, route: String, label: String) {
        val inStatus = route == OFFLINE_STATUS
        require(node.kind == "column" && node.key == (if (inStatus) "sync-status" else "bridge-sync") &&
            node.label.isEmpty())
        require((node.children + node).all {
            it.value.isEmpty() && it.hint.isEmpty() && it.icon.isEmpty() && !it.selectable && !it.disabled
        } && node.children.all { it.children.isEmpty() })
        if (inStatus) {
            val back = node.children.last()
            require(back.kind == "button" && back.key == "back" && back.label == "Back")
            val texts = node.children.dropLast(1)
            val keys = texts.map { it.key }
            require(texts.all { it.kind == "text" } && keys.first() == "title" && keys[1] == "summary" &&
                keys.last() == "last-success" && keys.size == keys.toSet().size &&
                keys.all { it in setOf("title", "summary", "pending", "conflicts", "last-success") })
            return
        }
        val views = buildList {
            add(Triple("text", "title", TITLE))
            add(Triple("text", "status", label))
            if (route == "ready") add(Triple("button", RUN, BUTTON))
            if (route == OFFLINE) add(Triple("button", "sync-status", "Sync status"))
        }
        require(node.children.map { Triple(it.kind, it.key, it.label) } == views)
    }
}

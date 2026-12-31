package dev.blood.mobile.enrollment

import android.app.Activity
import android.app.Instrumentation
import android.content.ContextWrapper
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.os.Process
import android.security.NetworkSecurityPolicy
import android.system.Os
import android.system.OsConstants
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.security.MessageDigest
import java.util.Base64
import java.util.UUID
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

open class EnrollmentCheck : Instrumentation() {
    private var phase: String? = null
    internal var vaultId: String? = null
        private set
    private var livePort: String? = null

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        phase = arguments?.getString("phase")
        livePort = arguments?.getString("liveLoopbackPort")
        vaultId = arguments?.getString("vaultId")
        start()
    }

    override fun onStart() {
        val report = Bundle()
        val result = try {
            val proof = File(targetContext.noBackupFilesDir, "enrollment-test-proof")
            val summary = when (phase) {
                "start" -> startCheck(proof)
                "resume" -> resumeCheck(proof)
                "live-start" -> liveCheck(start = true)
                "live-resume" -> liveCheck(start = false)
                else -> extraPhase(phase)
            }
            report.putString("stream", "\n$summary\n")
            Activity.RESULT_OK
        } catch (error: Throwable) {
            val frame = error.stackTrace.firstOrNull { it.fileName == "EnrollmentCheck.kt" }
            val code = (error as? EnrollmentFailure)?.code ?: error.javaClass.simpleName
            report.putString("stream", "\nFAIL: enrollment $phase: $code at $frame\n")
            Activity.RESULT_CANCELED
        }
        finish(result, report)
    }

    internal fun liveWorker(): EnrollmentWorker {
        val port = checkNotNull(livePort?.toIntOrNull())
        check(port in 1..65535 && port.toString() == livePort)
        return EnrollmentWorker(targetContext, "http://127.0.0.1:$port", developmentLoopbackPort = port)
    }

    private fun liveCheck(start: Boolean): String {
        val worker = liveWorker()
        val expected = if (start) EnrollmentReceipt.Status.PENDING else EnrollmentReceipt.Status.APPROVED
        val receipt = runBlocking {
            val result = if (start) {
                val password = LivePasswordInput.consume(targetContext.dataDir)
                worker.start(password, "Android enrollment fixture")
            } else worker.resume()
            check(result.status == expected && result.deviceId.version() == 4)
            afterLiveReceipt(worker, expected)
            result
        }
        return "$expected ${receipt.deviceId}\nPID ${Process.myPid()}"
    }

    internal open suspend fun afterLiveReceipt(worker: EnrollmentWorker, status: EnrollmentReceipt.Status) = Unit
    internal open fun extraPhase(phase: String?): String = error("Missing phase")

    private fun startCheck(proof: File): String = GuestFixture().use { fixture ->
        val worker = worker(fixture)
        val secureDir = File(targetContext.noBackupFilesDir, "blood_secure")
        val server = fixture.script {
            password { authReply(version = 2) }
            password { authReply(expiry = 9_007_199_254_740_992L) }
            password {
                rejects("busy") { worker(fixture).start(PASSWORD, DEVICE_NAME) }
                check(secureDir.delete() && secureDir.createNewFile())
                authReply()
            }
            password { authReply() }
            val first = enrollment { post, _ ->
                val encrypted = secureDir.listFiles()?.single()?.readBytes() ?: error("Missing protected record")
                check(encrypted.size > post.body.size)
                val raw = encrypted.decodeToString()
                check(listOf(SESSION, PASSWORD, DEVICE_NAME, post.body.decodeToString()).none { it in raw })
                null // Accept the whole request, then close without sending a response.
            }
            proof.writeText("${fixture.port}\n${Process.myPid()}\n${digest(first.body)}")
        }
        verifyScope(fixture)
        rejects("no_record", worker::resume)
        rejects("input") { worker.start("", DEVICE_NAME) }
        rejects("input") { worker.start("a".repeat(1025), DEVICE_NAME) }
        rejects("input") { worker.start(PASSWORD, "name\u0085") }
        repeat(2) { rejects("invalid_reply") { worker.start(PASSWORD, DEVICE_NAME) } }
        rejects("secure_storage") { worker.start(PASSWORD, DEVICE_NAME) }
        check(secureDir.isFile && secureDir.delete())
        rejects("network") { worker.start(PASSWORD, DEVICE_NAME) }
        val replacement = worker(fixture)
        rejects("already_recorded") { replacement.start(PASSWORD, DEVICE_NAME) }
        await(server)
        "PASS: 4 password POSTs, 1 enrollment POST with no reply; failed write sent no enrollment\n" +
            "PASS: guest listener closed; start PID ${Process.myPid()}\n" +
            "PASS: enrollment start (reply lost)"
    }

    private fun resumeCheck(proof: File): String {
        val (port, pid, fingerprint) = proof.readLines()
        check(Process.myPid() != pid.toInt())
        val count = GuestFixture(port.toInt()).use { fixture ->
            val worker = worker(fixture)
            val replays = listOf(
                Replay("network") { id -> enrollmentReply(id).copy(length = 256) },
                Replay("invalid_reply") { enrollmentReply("00000000-0000-0000-0000-000000000000") },
                Replay("invalid_reply") { id -> enrollmentReply(id, version = 2) },
                Replay("invalid_reply") { id -> enrollmentReply(id, status = "unknown") },
                Replay("invalid_reply") { id -> enrollmentReply(id, code = 200) },
                Replay("invalid_reply") { id -> enrollmentReply(id, status = "approved") },
                Replay("redirect") { Reply(307, header = "Location: /must-not-follow\r\n") },
                Replay("body_size") { Reply(202, ByteArray(4097) { 32 }) },
                Replay("body_size") { Reply(202, ByteArray(4097) { 32 }, length = null) },
                Replay("invalid_reply") { id -> enrollmentReply(id).copy(mime = "text/plain") },
                Replay("invalid_reply") { Reply(202, byteArrayOf(-1)) },
                Replay("http_401") { Reply(401, header = "WWW-Authenticate: Basic realm=\"test\"\r\n") },
                Replay(status = EnrollmentReceipt.Status.DENIED) { id -> enrollmentReply(id, "denied") },
                Replay(status = EnrollmentReceipt.Status.EXPIRED) { id -> enrollmentReply(id, "expired") },
                Replay(status = EnrollmentReceipt.Status.APPROVED) { id -> enrollmentReply(id, "approved", 200) },
                Replay(status = EnrollmentReceipt.Status.PENDING) { id ->
                    val reply = enrollmentReply(id)
                    val padded = reply.body + ByteArray(4096 - reply.body.size) { 32 }
                    reply.copy(body = padded, length = null)
                }
            )
            val server = fixture.script {
                for (replay in replays) enrollment { post, id ->
                    check(digest(post.body) == fingerprint)
                    replay.respond(id)
                }
            }
            rejects("no_record") { EnrollmentWorker(targetContext, "https://example.invalid").resume() }
            rejects("already_recorded") { worker.start(PASSWORD, DEVICE_NAME) }
            var id: UUID? = null
            for ((index, replay) in replays.withIndex()) {
                val attempt = if (index == replays.lastIndex) worker(fixture) else worker
                if (replay.rejection != null) {
                    rejects(replay.rejection, attempt::resume)
                } else {
                    val receipt = runBlocking { attempt.resume() }
                    check(receipt.status == replay.status && (id == null || receipt.deviceId == id))
                    id = receipt.deviceId
                }
            }
            await(server)
            val encrypted = File(targetContext.noBackupFilesDir, "blood_secure").listFiles()!!.single()
            val corrupt = encrypted.readBytes()
            corrupt[corrupt.lastIndex] = (corrupt.last().toInt() xor 1).toByte()
            encrypted.writeBytes(corrupt)
            rejects("secure_storage", worker::resume)
            rejects("secure_storage") { worker.start(PASSWORD, DEVICE_NAME) }
            check(encrypted.readBytes().contentEquals(corrupt))
            replays.size
        }
        check(proof.delete())
        return "PASS: $count exact replay POSTs with same session; no password, cookies or redirect follow\n" +
            "PASS: new worker replayed in resume process; corrupt record not replaced\n" +
            "PASS: guest listener closed; resume PID ${Process.myPid()}\n" +
            "PASS: enrollment resume (fresh process)"
    }

    private fun worker(fixture: GuestFixture) = EnrollmentWorker(targetContext, fixture.origin,
        developmentLoopbackPort = fixture.port)

    private fun verifyScope(fixture: GuestFixture) {
        val policy = NetworkSecurityPolicy.getInstance()
        check(!policy.isCleartextTrafficPermitted("example.invalid"))
        check(!policy.isCleartextTrafficPermitted("localhost"))
        val release = object : ContextWrapper(targetContext) {
            override fun getApplicationContext() = this
            override fun getApplicationInfo() = ApplicationInfo(baseContext.applicationInfo).apply {
                flags = flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
            }
        }
        rejects("origin") { EnrollmentWorker(release, fixture.origin, developmentLoopbackPort = fixture.port) }
        rejects("origin") { EnrollmentWorker(targetContext, fixture.origin) }
        rejects("origin") { EnrollmentWorker(targetContext, fixture.origin, developmentLoopbackPort = 0) }
        val port = fixture.port
        val other = if (port == 65535) port - 1 else port + 1
        for (origin in listOf("http://localhost:$port", "http://127.0.0.1:$other", "http://[::1]:$port",
            "http://user@127.0.0.1:$port", "http://127.0.0.1:0$port", "${fixture.origin}/", "${fixture.origin}?",
            "${fixture.origin}#", "https://a.invalid/other", "https://a.invalid:", "https://user@a.invalid")) {
            rejects("origin") { EnrollmentWorker(targetContext, origin, developmentLoopbackPort = port) }
        }
        check(scopedEnrollmentOrigin("HTTPS://Example.invalid:443/", null, false) == "https://example.invalid")
    }
}

// Only the test APK contains this run-as entry point; the target app owns the sandbox.
internal object LivePasswordInput {
    private const val MODE = 0x180 // 0600
    private val password = Input(".enrollment-check-password", 1..1024)
    private val recovery = Input(".enrollment-check-recovery", 70..70)
    private class Input(val name: String, val size: IntRange)

    @JvmStatic
    fun main(args: Array<String>) {
        val input = when {
            args.isEmpty() -> password
            args.contentEquals(arrayOf("recovery")) -> recovery
            else -> error("Unknown input")
        }
        val bytes = System.`in`.readNBytes(input.size.last + 1)
        try {
            check(bytes.size in input.size)
            val flags = OsConstants.O_WRONLY or OsConstants.O_CREAT or OsConstants.O_EXCL or OsConstants.O_NOFOLLOW
            val descriptor = Os.open(input.name, flags, MODE)
            try {
                Os.fchmod(descriptor, MODE)
                FileOutputStream(descriptor).write(bytes)
            } finally {
                Os.close(descriptor)
            }
        } finally {
            bytes.fill(0)
        }
    }

    fun consume(sandbox: File): String = consume(sandbox, password) { bytes ->
        check(bytes.none { it == 0.toByte() || it == 10.toByte() || it == 13.toByte() })
        bytes.decodeToString(throwOnInvalidSequence = true)
    }

    suspend fun consumeRecovery(sandbox: File, use: suspend (ByteArray) -> Unit) =
        consume(sandbox, recovery) { bytes -> use(bytes) }

    private inline fun <T> consume(sandbox: File, input: Input, use: (ByteArray) -> T): T {
        val path = File(sandbox, input.name).path
        val flags = OsConstants.O_RDONLY or OsConstants.O_NOFOLLOW or OsConstants.O_NONBLOCK
        val descriptor = Os.open(path, flags, 0)
        try {
            val metadata = Os.fstat(descriptor)
            check(OsConstants.S_ISREG(metadata.st_mode) && metadata.st_uid == Process.myUid())
            check(metadata.st_nlink == 1L && metadata.st_mode and 0xfff == MODE)
            check(metadata.st_size in input.size.first.toLong()..input.size.last.toLong())
            Os.remove(path)
            val bytes = FileInputStream(descriptor).readNBytes(input.size.last + 1)
            try {
                check(bytes.size.toLong() == metadata.st_size)
                return use(bytes)
            } finally {
                bytes.fill(0)
            }
        } finally {
            Os.close(descriptor)
        }
    }
}

private const val PASSWORD = "synthetic enrollment password only"
private const val DEVICE_NAME = "Guest enrollment fixture"
private val SESSION = Base64.getUrlEncoder().withoutPadding().encodeToString(ByteArray(32) { 7 })
private const val FIXTURE_TIMEOUT_MS = 15_000

private class Replay(
    val rejection: String? = null,
    val status: EnrollmentReceipt.Status? = null,
    val respond: (String) -> Reply
)

private class Post(val body: ByteArray, val json: JSONObject)
private data class Reply(
    val code: Int,
    val body: ByteArray = byteArrayOf(),
    val length: Int? = body.size,
    val mime: String = "application/json",
    val header: String = ""
)

private class GuestFixture(port: Int = 0) : AutoCloseable {
    private val listener = ServerSocket().apply {
        reuseAddress = true
        soTimeout = FIXTURE_TIMEOUT_MS
        bind(InetSocketAddress("127.0.0.1", port))
    }
    val port = listener.localPort
    val origin = "http://127.0.0.1:${this.port}"
    private var thread: Thread? = null

    fun script(block: GuestFixture.() -> Unit): FutureTask<Unit> = FutureTask { block() }.also { task ->
        thread = thread(name = "enrollment-guest-fixture") { task.run() }
    }

    fun password(respond: () -> Reply) = exchange("/v1/auth/password", null) { post ->
        check(post.json.length() == 2 && post.json.getInt("protocolVersion") == 1)
        check(post.json.getString("password") == PASSWORD)
        respond()
    }

    fun enrollment(respond: (Post, String) -> Reply?) = exchange("/v1/auth/enrollments", "Bearer $SESSION") { post ->
        val id = post.json.getString("deviceId")
        val uuid = UUID.fromString(id)
        check(uuid.version() == 4 && id == uuid.toString())
        check(post.json.length() == 6 && post.json.getInt("protocolVersion") == 1)
        check(post.json.getString("displayName") == DEVICE_NAME)
        check(post.json.getString("platform") == "android" && post.json.getString("clientVersion") == "1")
        val fingerprint = post.json.getString("fingerprint")
        val bytes = Base64.getUrlDecoder().decode(fingerprint)
        check(bytes.size == 32 && Base64.getUrlEncoder().withoutPadding().encodeToString(bytes) == fingerprint)
        respond(post, id)
    }

    private fun exchange(path: String, bearer: String?, respond: (Post) -> Reply?): Post = listener.accept().use { socket ->
        socket.soTimeout = FIXTURE_TIMEOUT_MS
        val post = readPost(socket, path, bearer)
        respond(post)?.let { reply ->
            val length = reply.length?.let { "Content-Length: $it\r\n" }.orEmpty()
            val head = "HTTP/1.1 ${reply.code} Fixture\r\n${length}Content-Type: ${reply.mime}\r\n" +
                "${reply.header}Connection: close\r\n\r\n"
            socket.getOutputStream().apply { write(head.encodeToByteArray()); write(reply.body); flush() }
        }
        post
    }

    private fun readPost(socket: Socket, path: String, bearer: String?): Post {
        val input = socket.getInputStream().buffered()
        val lines = readHead(input).split("\r\n")
        check(lines.first() == "POST $path HTTP/1.1")
        val headers = lines.drop(1).groupBy({ it.substringBefore(':').lowercase() }, { it.substringAfter(':').trim() })
        check(headers["host"] == listOf("127.0.0.1:$port"))
        check(headers["accept"] == listOf("application/json") && headers["content-type"] == listOf("application/json"))
        check(headers["authorization"] == bearer?.let(::listOf))
        check(listOf("cookie", "cookie2", "proxy-authorization", "transfer-encoding").none(headers::containsKey))
        val length = headers["content-length"]!!.single().toInt()
        check(length in 1..REQUEST_LIMIT)
        val body = ByteArray(length)
        java.io.DataInputStream(input).readFully(body)
        return Post(body, JSONObject(body.decodeToString()))
    }

    override fun close() {
        listener.close()
        thread?.join(FIXTURE_TIMEOUT_MS.toLong())
        check(listener.isClosed && thread?.isAlive != true)
    }
}

private fun readHead(input: BufferedInputStream): String {
    val head = StringBuilder()
    val end = "\r\n\r\n"
    var matched = 0
    repeat(8192) {
        val byte = input.read()
        check(byte >= 0)
        val character = byte.toChar()
        head.append(character)
        matched = if (character == end[matched]) matched + 1 else if (character == '\r') 1 else 0
        if (matched == end.length) return head.dropLast(end.length).toString()
    }
    error("Fixture headers too large")
}

private fun authReply(version: Int = 1, expiry: Long = 1234): Reply = Reply(200,
    """{"protocolVersion":$version,"status":"authenticated","sessionToken":"$SESSION","expiresAtMs":$expiry}"""
        .encodeToByteArray(), header = "Set-Cookie: fixture=synthetic\r\n")

private fun enrollmentReply(id: String, status: String = "pending", code: Int = 202, version: Int = 1) = Reply(code,
    """{"protocolVersion":$version,"status":"$status","deviceId":"$id"}""".encodeToByteArray())

private fun rejects(expected: String, operation: suspend () -> Any) {
    val failure = runCatching { runBlocking { operation() } }.exceptionOrNull()
    check((failure as? EnrollmentFailure)?.code == expected)
}

private fun await(task: FutureTask<Unit>) {
    try {
        task.get(FIXTURE_TIMEOUT_MS.toLong(), TimeUnit.MILLISECONDS)
    } catch (failure: java.util.concurrent.ExecutionException) {
        throw failure.cause ?: failure
    }
}

private fun digest(bytes: ByteArray): String = Base64.getEncoder().encodeToString(
    MessageDigest.getInstance("SHA-256").digest(bytes)
)

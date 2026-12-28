package dev.blood.mobile.transport

import java.io.BufferedInputStream
import java.io.EOFException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

internal const val VAULT = "123e4567-e89b-42d3-a456-426614174000"
internal val objectId = "11".repeat(32)
private const val SHA256 = "fe329e99761e703bab83087d5ea44e80a1806ce96c8ed7bc1675c43a0464d095"
private val frame = ("4e534f424a3030310001000101000000123e4567e89b42d3a456426614174000" +
    "1111111111111111111111111111111111111111111111111111111111111111" +
    "00000000000000010000000000000001000102030405060708090a0b0c0d0e0f10").chunked(2)
    .map { it.toInt(16).toByte() }.toByteArray()
private val head = """{"protocolVersion":1,"status":"head","revisionId":"$VAULT","sequence":17}""".encodeToByteArray()
private val denial = """{"protocolVersion":1,"code":"UNAUTHORIZED","message":"Synthetic denial","retryAfterSeconds":2}"""
    .encodeToByteArray()
private val stored = """{"protocolVersion":1,"status":"stored"}""".encodeToByteArray()
private const val GET_HEAD = "GET /sync/v1/head HTTP/1.1"
private val objectPath = "/sync/v1/objects/chunk/$objectId"
private const val MIME = "Content-Type"
private const val DIGEST = "X-Nanosync-Ciphertext-Sha256"
private const val VERSION = "X-Nanosync-Protocol-Version"
private const val FORMAT = "X-Nanosync-Object-Format-Version"
private const val KIND = "X-Nanosync-Object-Type"
private val objectHeaders = mapOf(MIME to "application/octet-stream", VERSION to "1", FORMAT to "1",
    KIND to "chunk", DIGEST to SHA256)

internal data class Step(val name: String, val scenario: Int, val request: String = GET_HEAD, val status: Int = 200,
                         val body: ByteArray = head, val headers: Map<String, String> = emptyMap(),
                         val duplicate: String? = null, val chunked: Boolean = false, val hold: Boolean = false)

internal val steps = listOf(
    Step("shared head at exact 2048-byte cap", 1, body = head + ByteArray(2048 - head.size) { 32 },
        headers = mapOf(MIME to "Application/JSON; charset=utf-8", "Set-Cookie" to "fixture=reject; Path=/")),
    Step("shared remote error envelope", 2, status = 401, body = denial),
    Step("redirect not followed", 3, status = 302, headers = mapOf(MIME to "text/plain", "Location" to "/sync/v1/follow")),
    Step("JSON MIME lookalike rejected", 3, headers = mapOf(MIME to "application/json-extra")),
    Step("declared head cap", 4, body = ByteArray(2049)),
    Step("streaming head cap", 4, body = ByteArray(2049), chunked = true),
    Step("authentication challenge not replayed", 15, status = 401, body = denial,
        headers = mapOf("WWW-Authenticate" to "Basic realm=synthetic")),
    Step("non-identity encoding rejected", 3, headers = mapOf("Content-Encoding" to "gzip")),
    Step("JSON POST at exact 65536-byte cap", 5, request = "POST /sync/v1/probe HTTP/1.1",
        body = "{}".encodeToByteArray() + ByteArray(65_534) { 32 }),
    Step("JSON POST streaming cap", 18, request = "POST /sync/v1/probe HTTP/1.1",
        body = ByteArray(65_537), chunked = true),
    objectGet("shared frame with declared length", 6),
    objectGet("shared frame with chunked length", 6).copy(chunked = true),
    objectGet("object MIME exactness", 7, MIME to "application/octet-stream; charset=utf-8"),
    objectGet("object protocol version", 7, VERSION to "2"),
    objectGet("object format version", 7, FORMAT to "2"),
    objectGet("object kind", 7, KIND to "manifest"),
    objectGet("object checksum", 7, DIGEST to objectId),
    objectGet("object duplicate digest", 7).copy(duplicate = DIGEST),
    objectGet("object duplicate length", 7).copy(duplicate = "Content-Length"),
    objectGet("object wrong declared size", 7).copy(body = frame.copyOf(frame.size - 1)),
    objectGet("object wrong streamed size", 7).copy(body = frame.copyOf(frame.size - 1), chunked = true),
    objectGet("shared frame rejects wrong embedded vault", 7).copy(body = frame.copyOf().apply { this[16] = 0 }),
    Step("shared object PUT at exact 2048-byte reply cap", 8, request = "PUT $objectPath HTTP/1.1", status = 201,
        body = stored + ByteArray(2048 - stored.size) { 32 }),
    Step("object PUT reply streaming cap", 19, request = "PUT $objectPath HTTP/1.1", status = 201,
        body = ByteArray(2049), chunked = true),
    Step("in-flight cancellation", 14, hold = true),
)

private fun objectGet(name: String, scenario: Int, vararg overrides: Pair<String, String>) =
    Step(name, scenario, "GET $objectPath HTTP/1.1", body = frame, headers = objectHeaders + overrides)

internal class GuestFixture : AutoCloseable {
    private val listener = ServerSocket(0, 4, InetAddress.getByAddress(byteArrayOf(127, 0, 0, 1)))
    val port = listener.localPort
    val origin = "http://127.0.0.1:$port"
    val received = CountDownLatch(1)
    val disconnected = CountDownLatch(1)
    private val finished = CountDownLatch(1)
    private var completed = 0
    private var failure = false
    @Volatile var stage = "waiting"
        private set
    @Volatile private var client: Socket? = null
    private val worker = thread(name = "transport-guest-fixture", isDaemon = true) {
        try {
            for (step in steps) listener.accept().use { socket ->
                client = socket
                socket.soTimeout = 20_000 // Watchdog only; the cancellation test synchronizes on receipt.
                respond(socket, step)
                completed++
            }
            listener.accept().close()
            failure = true // No more requests should be seen, including redirects and replays.
        } catch (_: SocketException) {
            if (!listener.isClosed) failure = true
        } catch (_: Exception) {
            failure = true
        } finally {
            finished.countDown()
        }
    }

    private fun respond(socket: Socket, step: Step) {
        stage = "request line"
        val input = socket.getInputStream().buffered()
        check(input.line() == step.request)
        stage = "request headers"
        val requestHeaders = mutableMapOf<String, String>()
        while (true) {
            val line = input.line()
            if (line.isEmpty()) break
            check(':' in line)
            val name = line.substringBefore(':').lowercase()
            check(requestHeaders.put(name, line.substringAfter(':').trim()) == null)
        }
        val content = when (step.request.substringBefore(' ')) {
            "POST" -> """{"probe":true}""".encodeToByteArray()
            "PUT" -> frame
            else -> byteArrayOf()
        }
        val expected = mutableMapOf("host" to "127.0.0.1:$port", "authorization" to "Bearer " + "A".repeat(43),
            "x-nanosync-vault-id" to VAULT, "accept-encoding" to "identity")
        val forbidden = mutableListOf("cookie", "proxy-authorization", "transfer-encoding", "expect", KIND.lowercase())
        if (step.request.startsWith("PUT ")) {
            expected.putAll(mapOf("idempotency-key" to "sample-key", VERSION.lowercase() to "1",
                FORMAT.lowercase() to "1", DIGEST.lowercase() to SHA256))
        } else forbidden += listOf("idempotency-key", VERSION.lowercase(), FORMAT.lowercase(), DIGEST.lowercase())
        if (content.isNotEmpty()) {
            expected["content-type"] = if (step.request.startsWith("PUT ")) "application/octet-stream" else "application/json"
            expected["content-length"] = content.size.toString()
        } else forbidden += listOf("content-type", "content-length")
        check(expected.all { (name, value) -> requestHeaders[name] == value } && forbidden.none(requestHeaders::containsKey))
        stage = "request body"
        check(input.readNBytes(content.size).contentEquals(content))
        if (step.hold) {
            stage = "held request"
            received.countDown()
            // No response is sent until the client has closed the held request.
            try { check(input.read() == -1) } catch (_: SocketException) { /* Connection reset also closes it. */ }
            disconnected.countDown()
            return
        }
        stage = "fixture response"
        reply(socket, step)
    }

    private fun reply(socket: Socket, step: Step) {
        val framing = if (step.chunked) "Transfer-Encoding" to "chunked" else "Content-Length" to step.body.size.toString()
        val headers = mapOf(MIME to "application/json", "Connection" to "close", framing) + step.headers
        val wire = buildString {
            append("HTTP/1.1 ${step.status} Fixture\r\n")
            for ((name, value) in headers) {
                append("$name: $value\r\n")
                if (name == step.duplicate) append("$name: $value\r\n")
            }
            append("\r\n")
        }.encodeToByteArray()
        val output = socket.getOutputStream()
        try {
            output.write(wire)
            if (step.chunked) output.write("${step.body.size.toString(16)}\r\n".encodeToByteArray())
            output.write(step.body)
            if (step.chunked) output.write("\r\n0\r\n\r\n".encodeToByteArray())
        } catch (error: SocketException) {
            if (step.scenario in listOf(1, 2, 5, 6, 8)) throw error
        }
    }

    override fun close() {
        listener.close()
        client?.close()
        check(finished.await(25, TimeUnit.SECONDS))
        worker.join()
        check(!failure && completed == steps.size && disconnected.count == 0L) { "fixture traffic mismatch" }
    }
}

private fun BufferedInputStream.line(): String = buildString {
    while (length < 8192) {
        val byte = read()
        if (byte < 0) throw EOFException()
        if (byte == 13) {
            check(read() == 10)
            return@buildString
        }
        check(byte in 32..126)
        append(byte.toChar())
    }
    error("fixture line limit")
}

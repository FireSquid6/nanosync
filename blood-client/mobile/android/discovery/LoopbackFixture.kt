package dev.blood.mobile

import java.io.BufferedInputStream
import java.io.Closeable
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.FutureTask
import kotlin.concurrent.thread

internal data class FixtureCase(
    val label: String,
    val rejection: String? = null,
    val status: Int = 200,
    val body: ByteArray = capabilities(1),
    val header: String = ""
)

internal fun capabilities(version: Int): ByteArray = """
    {"protocolVersions":[$version],"revisionFormatVersions":[1],"objectFormatVersions":[1],
     "objectTypes":["chunk","manifest"],"webAdministration":{"enabled":false},"limits":{
     "maximumObjectCiphertextBytes":4194412,"maximumReferencesPerRevision":20000,
     "maximumParents":2,"maximumPresenceQuery":1000,"maximumPageSize":1000,
     "maximumJsonMetadataBytes":8388608,"maximumIdempotencyKeyLength":32,"chunkSizeBytes":4194304}}
""".trimIndent().encodeToByteArray()

private const val FIXTURE_TIMEOUT_MS = 15_000

internal class LoopbackFixture(cases: List<FixtureCase>) : Closeable {
    private val listener = ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))
    val port = listener.localPort
    val origin = "http://127.0.0.1:$port"
    private val traffic = FutureTask {
        for (response in cases) listener.accept().use { serve(it, response) }
        cases.size
    }
    private val worker = thread(name = "discovery-loopback-fixture") { traffic.run() }

    fun verifyTraffic(): Int {
        check(listener.isClosed)
        return traffic.get()
    }

    override fun close() {
        listener.close()
        worker.join()
        check(listener.isClosed)
    }

    private fun serve(socket: Socket, response: FixtureCase) {
        socket.soTimeout = FIXTURE_TIMEOUT_MS
        val input = socket.getInputStream().buffered()
        verifyRequest(input)
        val head = "HTTP/1.1 ${response.status} Fixture\r\n" +
            "Content-Type: application/json\r\nContent-Length: ${response.body.size}\r\n" +
            "${response.header}Connection: close\r\n\r\n"
        val output = socket.getOutputStream()
        output.write(head.encodeToByteArray())
        output.write(response.body)
        output.flush()
        socket.shutdownOutput()
        check(input.read() == -1) { "Unexpected request body" }
    }

    private fun verifyRequest(input: BufferedInputStream) {
        val lines = readHead(input).split("\r\n")
        check(lines.first() == "GET $CAPABILITY_PATH HTTP/1.1") { "Unexpected request line" }
        val headers = lines.drop(1).groupBy({ it.substringBefore(':').lowercase() }, {
            it.substringAfter(':').trim()
        })
        check(headers["host"] == listOf("127.0.0.1:$port")) { "Wrong fixture host or explicit port" }
        check(headers["accept"] == listOf("application/json")) { "Missing JSON Accept" }
        val forbidden = setOf("cookie", "cookie2", "authorization", "proxy-authorization", "transfer-encoding")
        check(forbidden.none(headers::containsKey)) { "Unexpected credential or transfer header" }
        check(headers["content-length"].let { it == null || it == listOf("0") }) { "Unexpected content length" }
    }
}

private fun readHead(input: BufferedInputStream): String {
    val boundary = "\r\n\r\n"
    val head = StringBuilder()
    var matched = 0
    repeat(8192) {
        val byte = input.read()
        check(byte != -1) { "Incomplete fixture request" }
        val char = byte.toChar()
        head.append(char)
        matched = if (char == boundary[matched]) matched + 1 else if (char == '\r') 1 else 0
        if (matched == boundary.length) return head.dropLast(boundary.length).toString()
    }
    error("Fixture request headers too large")
}

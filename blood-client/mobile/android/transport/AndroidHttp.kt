package dev.blood.mobile.transport

import android.content.Context
import android.content.pm.ApplicationInfo
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Looper
import java.io.IOException
import java.net.CookieHandler
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.SocketTimeoutException
import java.nio.ByteBuffer
import java.security.MessageDigest
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.CancellationException
import java.util.concurrent.ExecutionException
import java.util.concurrent.FutureTask
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import javax.net.ssl.HttpsURLConnection

private const val INPUT = -2L
private const val LIMIT = -3L
private const val UNEXPECTED = -4L
private const val CANCELLED = -5L
private const val DEADLINE = -6L
private const val NETWORK = -7L
private const val MAX_BODY = 8_388_608
private const val BINARY = "application/octet-stream"
private const val JSON = "application/json"
private const val PROTOCOL = "X-Nanosync-Protocol-Version"
private const val FORMAT = "X-Nanosync-Object-Format-Version"
private const val DIGEST = "X-Nanosync-Ciphertext-Sha256"
private const val KIND = "X-Nanosync-Object-Type"

/** Scope one synchronous Blood entry on its original native worker. The host loads the linked JNI library. */
class AndroidHttp(context: Context, baseURL: String, developmentLoopbackPort: Int? = null) {
    private val context = context.applicationContext
    private val loopbackPort = developmentLoopbackPort?.takeIf {
        it in 1..65535 && context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
    }
    private val base = Endpoint.parse(baseURL, loopbackPort, canonicalize = true)
        ?: throw IllegalArgumentException("Invalid HTTP scope")
    private val lock = Any()
    private var running = false
    private var stopped = false
    private var active: Flight? = null

    fun <T : Any> run(operation: () -> T): T? {
        if (Looper.myLooper() == Looper.getMainLooper() || !bound) return null
        synchronized(lock) {
            if (stopped || running) return null
            running = true
        }
        try {
            var result: T? = null
            enter { result = operation() }
            return synchronized(lock) { if (stopped) null else result }
        } finally {
            synchronized(lock) { running = false }
        }
    }

    fun cancel() {
        val flight = synchronized(lock) {
            stopped = true
            active
        }
        flight?.abort()
    }

    private external fun enter(operation: Runnable)

    private companion object {
        @JvmStatic private external fun bind(): Boolean
        val bound by lazy { bind() }
    }

    @Suppress("unused") // From provider.c; buffers are borrowed only during the callback.
    private fun endpoint(address: ByteBuffer, output: ByteBuffer?): Int {
        val text = address.strictText() ?: return 0
        val parsed = Endpoint.parse(text, loopbackPort, canonicalize = output != null) ?: return 0
        if (output == null) return 1
        val bytes = parsed.uri.toASCIIString().encodeToByteArray()
        if (bytes.size > output.remaining()) return 0
        output.put(bytes)
        return bytes.size
    }

    @Suppress("unused") // From provider.c, using the shared Blood layer's validated request inputs.
    private fun request(address: ByteBuffer, token: ByteBuffer, vault: ByteBuffer, timeout: Int,
                        payload: ByteBuffer, kind: ByteBuffer, digest: ByteBuffer, expected: Long,
                        key: ByteBuffer, output: ByteBuffer): Long {
        val deadline = System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(timeout.toLong())
        val text = address.strictText() ?: return INPUT
        val target = Endpoint.parse(text, loopbackPort) ?: return INPUT
        if (!base.permits(target) || timeout !in 1..120_000 || output.remaining() !in 1..MAX_BODY ||
            payload.remaining() > MAX_BODY || expected !in 0..output.remaining().toLong()) return INPUT
        val checksum = digest.strictText() ?: return INPUT
        val idempotency = key.strictText() ?: return INPUT
        val bearer = token.strictText() ?: return INPUT
        val vaultId = vault.strictText() ?: return INPUT
        val objectKind = kind.strictText() ?: return INPUT
        val body = ByteArray(payload.remaining()).also { payload.get(it) }
        if (idempotency.isNotEmpty() && (body.isEmpty() || sha256(body) != checksum)) return INPUT
        val headers = mutableMapOf("Accept-Encoding" to "identity", "Connection" to "close")
        if (bearer.isNotEmpty()) headers["Authorization"] = "Bearer $bearer"
        if (vaultId.isNotEmpty()) headers["X-Nanosync-Vault-Id"] = vaultId
        val method = when {
            idempotency.isNotEmpty() -> "PUT"
            body.isNotEmpty() -> "POST"
            else -> "GET"
        }
        if (body.isNotEmpty()) headers["Content-Type"] = if (method == "PUT") BINARY else JSON
        if (method == "PUT") headers.putAll(mapOf(DIGEST to checksum, "Idempotency-Key" to idempotency,
            PROTOCOL to "1", FORMAT to "1"))
        val objectReply = if (objectKind.isEmpty()) null else ObjectReply(objectKind, checksum, expected.toInt())
        val limit = output.remaining()
        // No worker owns a borrowed JNI buffer. Publication happens below on the invoking thread.
        val connection = try { connect(target) } catch (_: IOException) { return NETWORK }
            catch (_: SecurityException) { return NETWORK }
        val flight = Flight(connection) { exchange(connection, method, headers, body, timeout, limit, objectReply) }
        return await(flight, output, deadline)
    }

    private fun await(flight: Flight, output: ByteBuffer, deadline: Long): Long {
        try {
            synchronized(lock) {
                if (stopped || active != null) return CANCELLED
                if (deadline - System.nanoTime() <= 0) return DEADLINE
                active = flight
                workers.execute(flight.task)
            }
            val reply = flight.task.get(deadline - System.nanoTime(), TimeUnit.NANOSECONDS)
            return synchronized(lock) {
                if (stopped) return CANCELLED
                if (deadline - System.nanoTime() <= 0) return DEADLINE
                output.put(reply.body, 0, reply.size)
                (reply.status.toLong() shl 32) or ((if (reply.json) 1L else 0L) shl 24) or reply.size.toLong()
            }
        } catch (_: CancellationException) {
            return CANCELLED
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            return CANCELLED
        } catch (_: TimeoutException) {
            return DEADLINE
        } catch (_: RejectedExecutionException) {
            return NETWORK
        } catch (error: ExecutionException) {
            return synchronized(lock) {
                if (stopped) CANCELLED else when (val cause = error.cause) {
                    is Refused -> cause.code
                    is SocketTimeoutException -> DEADLINE
                    else -> NETWORK
                }
            }
        } finally {
            synchronized(lock) { if (active === flight) active = null }
            if (!flight.task.isDone) flight.abort()
        }
    }

    private fun connect(target: Endpoint): HttpURLConnection {
        val url = target.uri.toURL()
        if (url.protocol == "http") return url.openConnection(Proxy.NO_PROXY) as HttpURLConnection
        // shortcut: standalone scope binds directly to Wi-Fi until the host supplies per-vault routing policy.
        val manager = context.getSystemService(ConnectivityManager::class.java) ?: throw IOException()
        val network = manager.activeNetwork ?: throw IOException()
        val caps = manager.getNetworkCapabilities(network) ?: throw IOException()
        if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
            !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)) throw IOException()
        return network.openConnection(url, Proxy.NO_PROXY) as? HttpsURLConnection ?: throw IOException()
    }
}

private val workers = ThreadPoolExecutor(2, 2, 30, TimeUnit.SECONDS, ArrayBlockingQueue(2), { task ->
    Thread(task, "nanosync-http").apply { isDaemon = true }
}).apply { allowCoreThreadTimeOut(true) }

private class Flight(val connection: HttpURLConnection, exchange: () -> Reply) {
    val task = FutureTask {
        try { exchange() } finally { connection.disconnect() }
    }

    fun abort() {
        task.cancel(true)
        workers.remove(task)
        connection.disconnect()
    }
}

private class Refused(val code: Long) : IOException()
private class Reply(val status: Int, val json: Boolean, val body: ByteArray, val size: Int)

private class ObjectReply(val kind: String, val digest: String, val size: Int) {
    fun verify(headers: Map<String?, List<String>>, length: String?) {
        if ((length != null && length != size.toString()) || headers.single("Content-Type") != BINARY ||
            headers.single(PROTOCOL) != "1" || headers.single(FORMAT) != "1" ||
            headers.single(KIND) != kind || headers.single(DIGEST) != digest) throw Refused(UNEXPECTED)
    }
}

private fun exchange(connection: HttpURLConnection, method: String, headers: Map<String, String>,
                     body: ByteArray, timeout: Int, limit: Int, objectReply: ObjectReply?): Reply {
    // Android offers no per-connection Authenticator API; the host must leave it unset.
    if (Thread.currentThread().isInterrupted) throw Refused(CANCELLED)
    if (CookieHandler.getDefault() != null) throw Refused(NETWORK)
    connection.instanceFollowRedirects = false
    connection.useCaches = false
    connection.connectTimeout = timeout
    connection.readTimeout = timeout
    connection.requestMethod = method
    for ((name, value) in headers) connection.setRequestProperty(name, value)
    if (Thread.currentThread().isInterrupted) throw Refused(CANCELLED)
    if (body.isNotEmpty()) {
        connection.doOutput = true
        connection.setFixedLengthStreamingMode(body.size)
        connection.outputStream.use { it.write(body) }
    }
    return receive(connection, limit, objectReply)
}

private fun Map<String?, List<String>>.single(name: String): String? {
    val matching = entries.filter { it.key.equals(name, ignoreCase = true) }.flatMap { it.value }
    if (matching.size > 1) throw Refused(UNEXPECTED)
    return matching.singleOrNull()
}

private fun receive(connection: HttpURLConnection, limit: Int, objectReply: ObjectReply?): Reply {
    val status = connection.responseCode
    if (status !in 100..599) throw Refused(UNEXPECTED)
    val headers = connection.headerFields
    if ((status == 401 && headers.single("WWW-Authenticate") != null) || status == 407) throw Refused(NETWORK)
    val encoding = headers.single("Content-Encoding")
    if (encoding != null && !encoding.equals("identity", ignoreCase = true)) throw Refused(UNEXPECTED)
    val length = headers.single("Content-Length")
    val declared = length?.let {
        if (it.isEmpty() || it.any { char -> char !in '0'..'9' } || headers.single("Transfer-Encoding") != null) {
            throw Refused(UNEXPECTED)
        }
        it.toLongOrNull() ?: throw Refused(LIMIT)
    }
    if (declared != null && declared > limit) throw Refused(LIMIT)
    val expected = if (status == 200) objectReply else null
    expected?.verify(headers, length)
    val mime = headers.single("Content-Type")?.substringBefore(';')?.trimEnd(' ', '\t')
    val stream = if (status >= 400) connection.errorStream else connection.inputStream
    val bytes = ByteArray(limit)
    var size = 0
    if (stream != null) {
        while (size < limit) {
            if (Thread.currentThread().isInterrupted) throw Refused(CANCELLED)
            val count = stream.read(bytes, size, limit - size)
            if (count < 0) break
            size += count
        }
        if (size == limit && stream.read() != -1) throw Refused(LIMIT)
    }
    if (expected != null && size != expected.size) throw Refused(UNEXPECTED)
    if (declared != null && size.toLong() != declared && status != 304) throw Refused(UNEXPECTED)
    return Reply(status, mime.equals(JSON, ignoreCase = true), bytes, size)
}

private fun sha256(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256").digest(bytes)
    .joinToString("") { (it.toInt() and 255).toString(16).padStart(2, '0') }

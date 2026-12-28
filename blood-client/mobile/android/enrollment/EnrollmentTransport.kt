package dev.blood.mobile.enrollment

import android.content.Context
import android.content.pm.ApplicationInfo
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.io.IOException
import java.net.CookieHandler
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URI
import java.util.concurrent.ScheduledThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.HttpsURLConnection

internal enum class EnrollmentRoute(val path: String) {
    PASSWORD("/v1/auth/password"), ENROLLMENTS("/v1/auth/enrollments")
}

internal class EnrollmentTransport(
    private val context: Context,
    rawOrigin: String,
    private val allowsCellularAccess: Boolean,
    developmentLoopbackPort: Int?
) {
    val origin = scopedEnrollmentOrigin(rawOrigin, developmentLoopbackPort,
        context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)

    class Reply(val status: Int, val body: ByteArray)

    fun post(route: EnrollmentRoute, body: ByteArray, session: String? = null): Reply {
        if (body.size !in 1..REQUEST_LIMIT) fail("input")
        check((route == EnrollmentRoute.ENROLLMENTS) == (session != null))
        if (CookieHandler.getDefault() != null) fail("cookie_handler")
        try {
            val socket = connect(route)
            val expired = AtomicBoolean()
            val deadline = deadlines.schedule({
                expired.set(true)
                socket.disconnect()
            }, TIMEOUT_MS.toLong(), TimeUnit.MILLISECONDS)
            try {
                socket.instanceFollowRedirects = false
                socket.useCaches = false
                socket.connectTimeout = TIMEOUT_MS
                socket.readTimeout = TIMEOUT_MS
                socket.requestMethod = "POST"
                socket.doOutput = true
                // Streaming mode prevents automatic authentication/redirect replay of the POST body.
                socket.setFixedLengthStreamingMode(body.size)
                socket.setRequestProperty("Content-Type", "application/json")
                socket.setRequestProperty("Accept", "application/json")
                socket.setRequestProperty("Accept-Encoding", "identity")
                socket.setRequestProperty("Connection", "close")
                if (session != null) socket.setRequestProperty("Authorization", "Bearer $session")
                socket.outputStream.use { it.write(body) }
                val reply = read(socket, route)
                if (expired.get()) fail("network")
                return reply
            } finally {
                deadline.cancel(false)
                socket.disconnect()
            }
        } catch (error: EnrollmentFailure) {
            throw error
        } catch (_: IOException) {
            fail("network")
        } catch (_: SecurityException) {
            fail("network")
        }
    }

    private fun connect(route: EnrollmentRoute): HttpURLConnection {
        val url = URI(origin + route.path).toURL()
        if (url.protocol == "http") return url.openConnection(Proxy.NO_PROXY) as HttpURLConnection
        val connection = if (allowsCellularAccess) url.openConnection(Proxy.NO_PROXY) else {
            val manager = context.getSystemService(ConnectivityManager::class.java) ?: fail("wifi_required")
            val network = manager.activeNetwork ?: fail("wifi_required")
            val caps = manager.getNetworkCapabilities(network) ?: fail("wifi_required")
            if (!caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) fail("wifi_required")
            network.openConnection(url, Proxy.NO_PROXY)
        }
        return connection as? HttpsURLConnection ?: fail("network")
    }

    private fun read(socket: HttpURLConnection, route: EnrollmentRoute): Reply {
        val status = socket.responseCode
        if (status in 300..399) fail("redirect")
        if (status !in 100..599) fail("network")
        if (status != 200 && !(route == EnrollmentRoute.ENROLLMENTS && status == 202)) fail("http_$status")
        if (!socket.contentType?.substringBefore(';')?.trim().equals("application/json", ignoreCase = true)) {
            fail("invalid_reply")
        }
        val encoding = socket.contentEncoding
        if (encoding != null && !encoding.equals("identity", ignoreCase = true)) fail("invalid_reply")
        val length = socket.getHeaderField("Content-Length")?.let {
            it.toLongOrNull()?.takeIf { size -> size >= 0 } ?: fail("invalid_reply")
        }
        if (length != null && length > REPLY_LIMIT) fail("body_size")
        val buffer = ByteArray(REPLY_LIMIT + 1)
        var size = 0
        socket.inputStream.use { input ->
            while (size < buffer.size) {
                val count = input.read(buffer, size, buffer.size - size)
                if (count < 0) break
                size += count
            }
            if (size > REPLY_LIMIT) fail("body_size")
            if (length != null && size.toLong() != length) fail("network")
        }
        return Reply(status, buffer.copyOf(size))
    }

    private companion object {
        const val TIMEOUT_MS = 10_000
        const val REPLY_LIMIT = 4096
        val deadlines = ScheduledThreadPoolExecutor(1) { task ->
            Thread(task, "enrollment-deadline").apply { isDaemon = true }
        }.apply { removeOnCancelPolicy = true }
    }
}

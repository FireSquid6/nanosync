package dev.blood.mobile.enrollment

import android.content.Context
import android.util.JsonReader
import android.util.JsonToken
import dev.blood.mobile.ServiceError
import dev.blood.mobile.Services
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.StringReader
import java.net.URI
import java.nio.channels.FileChannel
import java.nio.channels.OverlappingFileLockException
import java.nio.file.StandardOpenOption
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

internal class EnrollmentFailure(val code: String) : IOException(code)

internal data class EnrollmentReceipt(val deviceId: UUID, val status: Status) {
    enum class Status { PENDING, APPROVED, DENIED, EXPIRED }
}

// Native-only API; the returned receipt never includes the session or frozen request.
internal class EnrollmentWorker(
    context: Context,
    origin: String,
    allowsCellularAccess: Boolean = false,
    developmentLoopbackPort: Int? = null
) {
    private val app = context.applicationContext
    private val transport = EnrollmentTransport(app, origin, allowsCellularAccess, developmentLoopbackPort)
    private val origin = transport.origin
    private val key = "nanosync.enrollment.v1:" + base64Url(
        MessageDigest.getInstance("SHA-256").digest(this.origin.encodeToByteArray())
    )

    suspend fun start(password: String, deviceName: String): EnrollmentReceipt = locked { services ->
        if (load(services) != null) fail("already_recorded")
        if (password.length !in 1..1024 || !validName(deviceName)) fail("input")
        if (inputBytes(password).size > 1024) fail("input")
        val authBody = jsonBytes(JSONObject().put("protocolVersion", 1).put("password", password))
        val auth = decodeObject(transport.post(EnrollmentRoute.PASSWORD, authBody).body, "invalid_reply")
        val token = auth["sessionToken"] as? String ?: fail("invalid_reply")
        val expiry = auth["expiresAtMs"] as? Long ?: fail("invalid_reply")
        if (auth["protocolVersion"] != 1L || auth["status"] != "authenticated" ||
            !tokenShape(token) || expiry !in 0L..9_007_199_254_740_991L) fail("invalid_reply")

        val id = UUID.randomUUID()
        val fingerprint = ByteArray(32).also(SecureRandom()::nextBytes)
        val body = jsonBytes(JSONObject().put("protocolVersion", 1).put("deviceId", id.toString())
            .put("displayName", deviceName).put("platform", "android").put("clientVersion", "1")
            .put("fingerprint", base64Url(fingerprint)))
        val saved = JSONObject().put("origin", origin).put("session", token).put("body", base64Url(body))
        storage(services, "secure.put", mapOf("key" to key, "value" to saved.toString()))
        submit(Record(id, token, body))
    }

    suspend fun resume(): EnrollmentReceipt = locked { services ->
        submit(load(services) ?: fail("no_record"))
    }

    private fun submit(record: Record): EnrollmentReceipt {
        val response = transport.post(EnrollmentRoute.ENROLLMENTS, record.body, record.token)
        val fields = decodeObject(response.body, "invalid_reply")
        val status = when (fields["status"]) {
            "pending" -> EnrollmentReceipt.Status.PENDING
            "approved" -> EnrollmentReceipt.Status.APPROVED
            "denied" -> EnrollmentReceipt.Status.DENIED
            "expired" -> EnrollmentReceipt.Status.EXPIRED
            else -> fail("invalid_reply")
        }
        val expected = if (status == EnrollmentReceipt.Status.APPROVED) 200 else 202
        if (fields["protocolVersion"] != 1L || fields["deviceId"] != record.id.toString() ||
            response.status != expected) fail("invalid_reply")
        return EnrollmentReceipt(record.id, status)
    }

    private suspend fun load(services: Services): Record? {
        val stored = storage(services, "secure.get", mapOf("key" to key))
        if (stored.isEmpty()) return null
        if (stored.length > 4096) fail("secure_storage")
        val record = decodeObject(stored.encodeToByteArray(), "secure_storage")
        val token = (record["session"] as? String)?.takeIf(::tokenShape) ?: fail("secure_storage")
        val encoded = record["body"] as? String ?: fail("secure_storage")
        if (record["origin"] != origin || encoded.length !in 1..((REQUEST_LIMIT * 4 + 2) / 3)) {
            fail("secure_storage")
        }
        val body = decodeBase64(encoded) ?: fail("secure_storage")
        val request = decodeObject(body, "secure_storage")
        val name = request["displayName"] as? String ?: fail("secure_storage")
        val fingerprint = request["fingerprint"] as? String ?: fail("secure_storage")
        val idText = request["deviceId"] as? String ?: fail("secure_storage")
        val id = try { UUID.fromString(idText) } catch (_: IllegalArgumentException) { fail("secure_storage") }
        if (id.toString() != idText || request["protocolVersion"] != 1L || request["platform"] != "android" ||
            request["clientVersion"] != "1" || !validName(name) || !tokenShape(fingerprint)) fail("secure_storage")
        return Record(id, token, body)
    }

    private suspend fun <T> locked(operation: suspend (Services) -> T): T = withContext(Dispatchers.IO) {
        // Services' put replaces an item. Own the check-to-POST interval even across app processes.
        if (!active.compareAndSet(false, true)) fail("busy")
        try {
            openLock().use { channel ->
                val lock = try { channel.tryLock() } catch (_: OverlappingFileLockException) { null }
                (lock ?: fail("busy")).use {
                    val services = Services(app)
                    try { operation(services) } finally { services.close() }
                }
            }
        } catch (error: EnrollmentFailure) {
            throw error
        } catch (_: IOException) {
            fail("secure_storage")
        } finally {
            active.set(false)
        }
    }

    private fun openLock(): FileChannel = FileChannel.open(
        File(app.noBackupFilesDir, "nanosync-enrollment.lock").toPath(),
        StandardOpenOption.CREATE, StandardOpenOption.WRITE
    )

    private suspend fun storage(services: Services, op: String, args: Map<String, String>): String = try {
        services.run(op, args)
    } catch (_: ServiceError) {
        fail("secure_storage")
    }

    private class Record(val id: UUID, val token: String, val body: ByteArray)

    private companion object {
        // shortcut: one nonblocking enrollment slot per app, split by origin if parallel enrollment is needed.
        val active = AtomicBoolean()
    }
}

internal const val REQUEST_LIMIT = 2048
internal fun fail(code: String): Nothing = throw EnrollmentFailure(code)

internal fun scopedEnrollmentOrigin(raw: String, port: Int?, debug: Boolean): String {
    if (debug && port != null && port in 1..65535 && raw == "http://127.0.0.1:$port") return raw
    if (raw.length !in 1..512 || raw.any { it !in '!'..'~' }) fail("origin")
    val uri = try { URI(raw) } catch (_: java.net.URISyntaxException) { fail("origin") }
    val host = uri.host?.lowercase() ?: fail("origin")
    if (!uri.scheme.equals("https", ignoreCase = true) || uri.rawUserInfo != null ||
        uri.rawQuery != null || uri.rawFragment != null || uri.rawPath !in setOf("", "/") ||
        (uri.port != -1 && uri.port !in 1..65535)) fail("origin")
    val authority = if (uri.port == -1) host else "$host:${uri.port}"
    if (raw.lowercase() != "https://$authority${uri.rawPath}" || '%' in host) fail("origin")
    return "https://" + if (uri.port == 443) host else authority
}

private fun inputBytes(value: String): ByteArray = try {
    value.encodeToByteArray(throwOnInvalidSequence = true)
} catch (_: java.nio.charset.CharacterCodingException) {
    fail("input")
}

private fun validName(name: String): Boolean = name.length in 1..128 &&
    name.isNotBlank() && name.none { it.isISOControl() } && try {
        name.encodeToByteArray(throwOnInvalidSequence = true).size <= 128
    } catch (_: java.nio.charset.CharacterCodingException) {
        false
    }

private fun jsonBytes(json: JSONObject): ByteArray = inputBytes(json.toString()).also {
    if (it.size > REQUEST_LIMIT) fail("input")
}

private fun tokenShape(value: String): Boolean = value.length == 43 && decodeBase64(value)?.size == 32
private fun base64Url(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
private fun decodeBase64(value: String): ByteArray? = try {
    Base64.getUrlDecoder().decode(value).takeIf { base64Url(it) == value }
} catch (_: IllegalArgumentException) {
    null
}

private fun decodeObject(bytes: ByteArray, error: String): Map<String, Any?> = try {
    JsonReader(StringReader(bytes.decodeToString(throwOnInvalidSequence = true))).use { reader ->
        val fields = mutableMapOf<String, Any?>()
        reader.beginObject()
        while (reader.hasNext()) {
            val name = reader.nextName()
            if (name in fields) fail(error)
            fields[name] = when (reader.peek()) {
                JsonToken.STRING -> reader.nextString()
                JsonToken.NUMBER -> reader.nextString().toLongOrNull()
                else -> reader.skipValue().let { null }
            }
        }
        reader.endObject()
        if (reader.peek() != JsonToken.END_DOCUMENT) fail(error)
        fields
    }
} catch (_: IOException) {
    fail(error)
} catch (_: IllegalStateException) {
    fail(error)
}

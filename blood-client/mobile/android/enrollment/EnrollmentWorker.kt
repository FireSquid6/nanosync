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
    internal val app = context.applicationContext
    private val transport = EnrollmentTransport(app, origin, allowsCellularAccess, developmentLoopbackPort)
    internal val origin = transport.origin
    private val key = "nanosync.enrollment.v1:" + base64Url(
        MessageDigest.getInstance("SHA-256").digest(this.origin.encodeToByteArray())
    )

    suspend fun start(password: String, deviceName: String): EnrollmentReceipt = locked { services ->
        if (load(services) != null) fail("already_recorded")
        if (password.length !in 1..1024 || !validName(deviceName)) fail("input")
        val passwordBytes = inputBytes(password)
        val passwordSize = passwordBytes.size
        passwordBytes.fill(0)
        if (passwordSize > 1024) fail("input")
        val authBody = jsonBytes(JSONObject().put("protocolVersion", 1).put("password", password))
        val reply = try { transport.post(EnrollmentRoute.PASSWORD, authBody).body } finally { authBody.fill(0) }
        val auth = try { decodeObject(reply, "invalid_reply") } finally { reply.fill(0) }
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
        val record = load(services) ?: fail("secure_storage")
        try {
            if (record.id != id || record.token != token || !record.body.contentEquals(body)) fail("secure_storage")
            submit(record)
        } finally {
            body.fill(0)
            record.body.fill(0)
        }
    }

    suspend fun resume(): EnrollmentReceipt = locked { services ->
        replay(services)
    }

    // Keep the lock through the approved native operation, including scoped key loading.
    internal suspend fun runApproved(approved: suspend (Services, UUID, ByteArray) -> Unit): UUID = locked { services ->
        val receipt = replay(services, approved)
        if (receipt.status != EnrollmentReceipt.Status.APPROVED) fail("not_approved")
        receipt.deviceId
    }

    private suspend fun replay(services: Services,
                               approved: (suspend (Services, UUID, ByteArray) -> Unit)? = null): EnrollmentReceipt {
        val record = load(services) ?: fail("no_record")
        try {
            val receipt = submit(record)
            if (approved != null && receipt.status == EnrollmentReceipt.Status.APPROVED) {
                val bearer = record.token.encodeToByteArray()
                try { approved(services, receipt.deviceId, bearer) } finally { bearer.fill(0) }
            }
            return receipt
        } finally {
            record.body.fill(0)
        }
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
        val bytes = stored.encodeToByteArray()
        val record = try { decodeObject(bytes, "secure_storage") } finally { bytes.fill(0) }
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

    // The vault worker shares this lock without ever receiving the bearer.
    internal suspend fun fetchRecoveryWrap(services: Services, vault: String): ByteArray {
        val record = load(services) ?: fail("no_record")
        try {
            return transport.recoveryWrap(vault, record.token)
        } finally {
            record.body.fill(0)
        }
    }

    internal suspend fun <T> locked(operation: suspend (Services) -> T): T = withContext(Dispatchers.IO) {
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

private fun tokenShape(value: String): Boolean {
    if (value.length != 43) return false
    val decoded = decodeBase64(value) ?: return false
    val size = decoded.size
    decoded.fill(0)
    return size == 32
}
internal fun base64Url(bytes: ByteArray): String = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes)
internal fun decodeBase64(value: String): ByteArray? = try {
    val decoded = Base64.getUrlDecoder().decode(value)
    if (base64Url(decoded) == value) decoded else {
        decoded.fill(0)
        null
    }
} catch (_: IllegalArgumentException) {
    null
}

internal suspend fun storage(services: Services, op: String, args: Map<String, String>): String = try {
    services.run(op, args)
} catch (_: ServiceError) {
    fail("secure_storage")
}

internal fun decodeObject(bytes: ByteArray, error: String, nested: String? = null): Map<String, Any?> = try {
    JsonReader(StringReader(bytes.decodeToString(throwOnInvalidSequence = true))).use { reader ->
        val fields = readFields(reader, error, nested)
        if (reader.peek() != JsonToken.END_DOCUMENT) fail(error)
        fields
    }
} catch (_: IOException) {
    fail(error)
} catch (_: IllegalStateException) {
    fail(error)
}

private fun readFields(reader: JsonReader, error: String, nested: String?): Map<String, Any?> {
    val fields = mutableMapOf<String, Any?>()
    reader.beginObject()
    while (reader.hasNext()) {
        val name = reader.nextName()
        if (name in fields) fail(error)
        fields[name] = when (reader.peek()) {
            JsonToken.STRING -> reader.nextString()
            JsonToken.NUMBER -> reader.nextString().toLongOrNull()
            JsonToken.BEGIN_OBJECT -> if (name == nested) JSONObject(readFields(reader, error, null))
                else reader.skipValue().let { null }
            else -> reader.skipValue().let { null }
        }
    }
    reader.endObject()
    return fields
}

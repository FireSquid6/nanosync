package dev.blood.mobile.transport

import java.net.URI
import java.net.URISyntaxException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.StandardCharsets.UTF_8
import java.util.Locale

internal fun ByteBuffer.strictText(): String? = try {
    UTF_8.newDecoder().decode(this).toString()
} catch (_: CharacterCodingException) {
    null
}

internal class Endpoint private constructor(val uri: URI, val path: String) {
    fun permits(target: Endpoint): Boolean = uri.scheme == target.uri.scheme &&
        uri.rawAuthority == target.uri.rawAuthority && target.path.startsWith("$path/v1/")

    companion object {
        const val MAX_ADDRESS = 8192
        private val ESCAPED_DELIMITERS = "%/\\;?#".map(Char::code).toSet()

        fun parse(input: String, loopbackPort: Int?, canonicalize: Boolean = false): Endpoint? {
            if (input.isEmpty() || input.length > MAX_ADDRESS || input.any { it !in '!'..'~' || it == '\\' }) {
                return null
            }
            val address = if (canonicalize && !input.contains("://")) {
                val scheme = if (input == "127.0.0.1:$loopbackPort") "http" else "https"
                "$scheme://$input"
            } else input
            val parsed = try { URI(address) } catch (_: URISyntaxException) { return null }
            val host = parsed.host?.lowercase(Locale.ROOT) ?: return null
            val authority = parsed.rawAuthority ?: return null
            val port = parsed.port
            if (parsed.rawUserInfo != null || parsed.rawQuery != null || parsed.rawFragment != null ||
                '%' in authority || authority.endsWith(':') || (port != -1 && port !in 1..65535)) return null
            if (parsed.scheme != "https" && (parsed.scheme != "http" || loopbackPort == null ||
                    authority != "127.0.0.1:$loopbackPort")) return null
            val rawPath = parsed.rawPath ?: return null
            if (!rawPath.split('/').all(::safeSegment)) return null
            val path = if (canonicalize) rawPath.removeSuffix("/") else rawPath
            val suffix = if (port == -1 || (parsed.scheme == "https" && port == 443)) "" else ":$port"
            val normalized = "${parsed.scheme}://$host$suffix$path"
            if (normalized.length > MAX_ADDRESS) return null
            return Endpoint(URI(normalized), path)
        }

        // URI.getPath replaces malformed UTF-8; check escaped bytes before accepting the raw path.
        private fun safeSegment(raw: String): Boolean {
            if (';' in raw) return false // Some servers strip path parameters before normalizing dot segments.
            if ('%' !in raw) return raw != "." && raw != ".."
            val bytes = ByteBuffer.allocate(raw.length)
            var offset = 0
            while (offset < raw.length) {
                val char = raw[offset++]
                val byte = if (char != '%') char.code else {
                    // URI already verified the two hex digits.
                    val value = raw.substring(offset, offset + 2).toInt(16)
                    offset += 2
                    value
                }
                if (byte < 32 || byte == 127 || byte in ESCAPED_DELIMITERS) return false
                bytes.put(byte.toByte())
            }
            bytes.flip()
            val decoded = bytes.strictText() ?: return false
            return decoded != "." && decoded != ".."
        }
    }
}

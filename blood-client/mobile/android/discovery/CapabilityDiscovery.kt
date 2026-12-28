package dev.blood.mobile

import android.content.Context
import android.content.pm.ApplicationInfo
import org.json.JSONObject
import java.net.CookieHandler

internal const val CAPABILITY_PATH = "/v1/capabilities"
internal const val CAPABILITY_LIMIT = 16 * 1024

internal class DiscoveryFailure(val code: String) : Exception(code)

internal suspend fun discoverCapabilities(
    context: Context, endpoint: String, developmentLoopbackPort: Int? = null
): Long {
    val debuggable = context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
    if (!debuggable || developmentLoopbackPort == null || developmentLoopbackPort !in 1..65535 ||
        endpoint != "http://127.0.0.1:$developmentLoopbackPort$CAPABILITY_PATH"
    ) throw DiscoveryFailure("outside_scope")
    if (CookieHandler.getDefault() != null) throw DiscoveryFailure("cookie_handler")

    val services = Services(context)
    val response = try {
        JSONObject(services.run("http", mapOf(
            "url" to endpoint,
            "method" to "GET",
            "headers" to """{"Accept":"application/json"}""",
            "limit" to CAPABILITY_LIMIT.toString(),
            "developmentLoopback" to "true"
        )))
    } finally {
        services.close()
    }
    val status = response.getInt("status")
    if (status != 200) throw DiscoveryFailure("status_$status")
    val body = response.getString("body").encodeToByteArray()
    if (body.isEmpty() || body.size > CAPABILITY_LIMIT) throw DiscoveryFailure("body_size")
    val objectBytes = CapabilityDecoder.decode(body)
    if (objectBytes < 0) throw DiscoveryFailure("blood_trap")
    if (objectBytes == 0L) throw DiscoveryFailure("unsupported_body")
    return objectBytes
}

private object CapabilityDecoder {
    init { System.loadLibrary("discovery") }

    external fun decode(body: ByteArray): Long
}

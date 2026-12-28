package dev.blood.mobile

import android.app.Activity
import android.app.Instrumentation
import android.content.ContextWrapper
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.security.NetworkSecurityPolicy
import android.util.Log
import kotlinx.coroutines.runBlocking

class DiscoveryCheck : Instrumentation() {
    private var livePortText: String? = null

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        if (arguments?.containsKey("liveLoopbackPort") == true) {
            livePortText = arguments.getString("liveLoopbackPort").orEmpty()
        }
        start()
    }

    override fun onStart() {
        val report = Bundle()
        val result = try {
            val livePort = livePortText?.let { text ->
                val port = text.toIntOrNull()
                check(port != null && port in 1..65535 && port.toString() == text) {
                    "Live loopback port must be in 1..65535"
                }
                port
            }
            runBlocking {
                verifyDiscovery()
                if (livePort != null) verifyLive(livePort)
            }
            val livePass = if (livePort == null) "" else "PASS: live Blood maximumObjectCiphertextBytes=8388608\n"
            report.putString("stream", "\n${livePass}Nanosync Android capability discovery passed\n")
            Activity.RESULT_OK
        } catch (error: Throwable) {
            report.putString("stream", "\n${error.stackTraceToString()}\n")
            Activity.RESULT_CANCELED
        }
        finish(result, report)
    }

    private suspend fun verifyDiscovery() {
        val policy = NetworkSecurityPolicy.getInstance()
        check(!policy.isCleartextTrafficPermitted("example.invalid"))
        check(!policy.isCleartextTrafficPermitted("localhost"))
        check(policy.isCleartextTrafficPermitted("127.0.0.1"))
        val valid = capabilities(1)
        val exactLimit = valid + ByteArray(CAPABILITY_LIMIT - valid.size) { 32 }
        val cases = listOf(
            FixtureCase("pinned native HTTP GET at 16 KiB decoded by Blood", body = exactLimit,
                header = "Set-Cookie: fixture=synthetic\r\n"),
            FixtureCase("non-200", "status_201", status = 201),
            FixtureCase("redirect", "status_302", status = 302, header = "Location: /must-not-follow\r\n"),
            FixtureCase("authentication challenge", "status_401", status = 401,
                header = "WWW-Authenticate: Basic realm=\"fixture\"\r\n"),
            FixtureCase("unsupported version", "unsupported_body", body = capabilities(2)),
            FixtureCase("malformed JSON", "unsupported_body", body = "{broken".encodeToByteArray()),
            FixtureCase("invalid UTF-8", "invalid_utf8", body = byteArrayOf(-1)),
            FixtureCase("empty body", "body_size", body = byteArrayOf()),
            FixtureCase("oversized body", "too_large", body = exactLimit + byteArrayOf(32))
        )
        val fixture = LoopbackFixture(cases)
        fixture.use {
            info("READY: guest fixture bound to 127.0.0.1:${fixture.port}")
            verifyScope(fixture)
            val endpoint = fixture.origin + CAPABILITY_PATH
            for (response in cases) {
                val discover = suspend { discoverCapabilities(targetContext, endpoint, fixture.port) }
                if (response.rejection == null) {
                    check(discover() == 4_194_412L) { "Wrong decoded capability limit" }
                    info("PASS: ${response.label}")
                } else {
                    rejects(response.rejection, discover)
                    info("PASS: rejected ${response.label} (${response.rejection})")
                }
            }
        }
        info("CLEANUP: guest fixture listener closed and worker joined")
        val count = fixture.verifyTraffic()
        info("PASS: $count exact GETs; no credentials, cookies, request body, or redirect follow")
    }

    private suspend fun verifyLive(port: Int) {
        val endpoint = "http://127.0.0.1:$port$CAPABILITY_PATH"
        check(discoverCapabilities(targetContext, endpoint, port) == 8_388_608L) {
            "Live Blood capability limit must be 8388608"
        }
    }

    private suspend fun verifyScope(fixture: LoopbackFixture) {
        val endpoint = fixture.origin + CAPABILITY_PATH
        val port = fixture.port
        val otherPort = if (port == 65535) port - 1 else port + 1
        val nonDebugContext = object : ContextWrapper(targetContext) {
            override fun getApplicationInfo() = ApplicationInfo(baseContext.applicationInfo).apply {
                flags = flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
            }
        }
        rejects("outside_scope") { discoverCapabilities(nonDebugContext, endpoint, port) }
        rejects("outside_scope") { discoverCapabilities(targetContext, endpoint) }
        rejects("outside_scope") { discoverCapabilities(targetContext, endpoint, 0) }
        for (candidate in listOf(
            "http://127.0.0.1$CAPABILITY_PATH", "https://127.0.0.1:$port$CAPABILITY_PATH",
            "http://localhost:$port$CAPABILITY_PATH", "http://127.0.0.1:$otherPort$CAPABILITY_PATH",
            "http://user@127.0.0.1:$port$CAPABILITY_PATH", "http://[::1]:$port$CAPABILITY_PATH",
            "$endpoint?", "$endpoint#", "${fixture.origin}/v1/%63apabilities", "${fixture.origin}/other"
        )) {
            rejects("outside_scope") { discoverCapabilities(targetContext, candidate, port) }
        }
        info("PASS: debug and exact explicitly opted-in loopback URL required")
    }

    private suspend fun rejects(expected: String, operation: suspend () -> Long) {
        val actual = try {
            operation()
            "accepted"
        } catch (error: DiscoveryFailure) {
            error.code
        } catch (error: ServiceError) {
            error.code
        }
        check(actual == expected) { "Expected $expected, got $actual" }
    }

    private fun info(message: String) {
        Log.i("NanosyncDiscovery", message)
    }
}

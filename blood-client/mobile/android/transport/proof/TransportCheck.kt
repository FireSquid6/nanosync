package dev.blood.mobile.transport

import android.app.Activity
import android.app.Instrumentation
import android.content.ContextWrapper
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.security.NetworkSecurityPolicy
import java.net.CookieHandler
import java.net.CookieManager
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

class TransportCheck : Instrumentation() {
    private external fun probe(address: ByteArray, scenario: Int, fd: Int): Int
    private val report = StringBuilder("\n")

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val status = try {
            System.loadLibrary("transport_jni")
            verify()
            line("PASS: Android shared transport")
            Activity.RESULT_OK
        } catch (_: Throwable) {
            line("FAIL: Android shared transport")
            Activity.RESULT_CANCELED
        }
        finish(status, Bundle().apply { putString("stream", report.toString()) })
    }

    private fun verify() {
        val policy = NetworkSecurityPolicy.getInstance()
        check(policy.isCleartextTrafficPermitted("127.0.0.1"))
        check(!policy.isCleartextTrafficPermitted("localhost") && !policy.isCleartextTrafficPermitted("example.test"))
        GuestFixture().use { guest ->
            val base = guest.origin + "/sync"
            val scope = AndroidHttp(targetContext, "$base/", guest.port)
            verifyScope(scope, base, guest)
            verifyDescriptors(scope, base)
            val cookies = CookieHandler.getDefault()
            check(cookies == null)
            try {
                CookieHandler.setDefault(CookieManager())
                expect(scope, base, 15)
            } finally {
                CookieHandler.setDefault(cookies)
            }
            line("PASS: ambient cookie handler refused without I/O")
            for (step in steps.dropLast(1)) {
                line("CHECK: ${step.name}")
                val code = scope.run { probe(base.encodeToByteArray(), step.scenario, -1) }
                if (code != 1) {
                    line("FAIL: probe result $code; fixture at ${guest.stage}")
                    error("shared probe failed")
                }
            }
            line("CHECK: held request cancellation")
            verifyCancellation(scope, base, guest)
        }
        line("PASS: ${steps.size} exact guest requests; no cookies or redirect/authentication replay")
        line("CLEANUP: guest fixture listener closed and worker joined")
    }

    private fun verifyScope(scope: AndroidHttp, base: String, guest: GuestFixture) {
        val releaseLike = object : ContextWrapper(targetContext) {
            override fun getApplicationInfo() = ApplicationInfo(baseContext.applicationInfo).apply {
                flags = flags and ApplicationInfo.FLAG_DEBUGGABLE.inv()
            }
        }
        check(runCatching { AndroidHttp(releaseLike, base, guest.port) }.exceptionOrNull() is IllegalArgumentException)
        check(runCatching { AndroidHttp(targetContext, base) }.exceptionOrNull() is IllegalArgumentException)
        check(probe(base.encodeToByteArray(), 14, -1) == 1)
        runOnMainSync { check(scope.run { 1 } == null) }
        expect(scope, base, 0)
        val otherPort = if (guest.port == 65535) guest.port - 1 else guest.port + 1
        for (candidate in listOf("${guest.origin}/sync2", guest.origin, "http://127.0.0.1:$otherPort/sync",
            "http://localhost:${guest.port}/sync", "http://[::1]:${guest.port}/sync",
            "https://127.0.0.1:${guest.port}/sync", "$base/%2e%2e", "$base/%2f", "$base/%5C", "$base/%252f",
            "$base/%C0%AF", "$base/%00", "$base/v1/..;x", "$base/v1/%2e%2e%3bx", "$base\\suffix",
            "$base?query", "$base#fragment",
            "http://user@127.0.0.1:${guest.port}/sync", "http://127.0.0.1:0${guest.port}/sync")) {
            expect(scope, candidate, if ('?' in candidate || '#' in candidate) 11 else 10)
        }
        expect(scope, base.replace("/sync", "/s%79nc"), 10)
        expect(scope, base.substringBefore("/sync"), 17)
        expect(scope, base, 9)
        for (timeout in listOf(0, 120_001)) expect(scope, base, 16, timeout)
        line("PASS: exact debug loopback and origin/path scope; invalid deadline and upload digest sent nothing")
    }

    private fun verifyDescriptors(scope: AndroidHttp, base: String) {
        val (readEnd, writeEnd) = ParcelFileDescriptor.createPipe()
        ParcelFileDescriptor.AutoCloseInputStream(readEnd).use { input ->
            ParcelFileDescriptor.AutoCloseOutputStream(writeEnd).use { output ->
                expect(scope, base, 12, readEnd.fd)
                output.write(42)
                expect(scope, base, 12, readEnd.fd)
                check(input.available() == 1 && input.read() == 42)
            }
            expect(scope, base, 13, readEnd.fd)
            check(input.read() == -1)
        }
        line("PASS: borrowed descriptors fail closed without consuming or closing")
    }

    private fun verifyCancellation(scope: AndroidHttp, base: String, guest: GuestFixture) {
        val bloodResult = AtomicInteger()
        val pending = FutureTask<Int?> { scope.run { probe(base.encodeToByteArray(), 14, -1).also(bloodResult::set) } }
        val requester = thread(name = "transport-check-blood", isDaemon = true) { pending.run() }
        check(guest.received.await(20, TimeUnit.SECONDS))
        line("CHECK: exact held request received")
        scope.cancel()
        check(pending.get(20, TimeUnit.SECONDS) == null && bloodResult.get() == 1)
        line("CHECK: shared Blood observed cancellation")
        requester.join()
        check(guest.disconnected.await(20, TimeUnit.SECONDS))
        check(scope.run { 1 } == null)
        line("PASS: cancellation after exact request suppressed publication and closed held socket")
    }

    private fun expect(scope: AndroidHttp, address: String, scenario: Int, fd: Int = -1) {
        check(scope.run { probe(address.encodeToByteArray(), scenario, fd) } == 1)
    }

    private fun line(message: String) { report.append(message).append('\n') }
}

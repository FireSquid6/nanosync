package dev.blood.mobile.onboardingsync

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.os.ParcelFileDescriptor
import android.os.Process
import dev.blood.mobile.enrollment.ApprovedVaultJob
import dev.blood.mobile.enrollment.EnrollmentFailure
import dev.blood.mobile.enrollment.EnrollmentReceipt.Status
import dev.blood.mobile.enrollment.EnrollmentWorker
import dev.blood.mobile.enrollment.VaultRecovery
import dev.blood.mobile.enrollment.validVaultId
import dev.blood.mobile.synccrypto.SyncCrypto
import dev.blood.mobile.transport.AndroidHttp
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import java.util.UUID

private enum class Phase(val pass: Int = -1) {
    PENDING, WRONG_KEY, RECOVERED, PUBLISHED(0), EVICTED(4), DOWNLOADED(5), REOPENED(2),
    BEFORE_RENAME(7), AFTER_RENAME(8), RESUMED(9)
}

class OnboardingCheck : Instrumentation() {
    private external fun lockHome(): Int
    private external fun consume(anchor: Int): ByteArray?
    private external fun runPass(anchor: Int, crypto: Class<*>, phase: Int, writer: Boolean, port: Int,
                                 vault: ByteArray, device: ByteArray, uploader: ByteArray, bearer: ByteArray,
                                 master: ByteArray, report: ByteArray): Int

    private var arguments: Bundle? = null
    private var point = "launch"
    private var chunks = ""

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        this.arguments = arguments
        start()
    }

    override fun onStart() {
        val (status, report) = try {
            val args = checkNotNull(arguments)
            check(args.keySet() == setOf("phase", "port", "vault"))
            val phase = Phase.values()[number(args, "phase", Phase.values().indices)]
            val port = number(args, "port", 1..65535)
            val vault = checkNotNull(args.getString("vault")).also { check(validVaultId(it)) }
            System.loadLibrary("live_jni")
            point = "anchor"
            val anchor = lockHome()
            point = "anchor-$anchor"
            check(anchor >= 0)
            val id = ParcelFileDescriptor.adoptFd(anchor).use { handle ->
                runBlocking { withTimeout(90_000) { step(handle.fd, phase, port, vault) } }
            }
            Activity.RESULT_OK to "PASS phase=${phase.ordinal} pid=${Process.myPid()} device=$id$chunks"
        } catch (_: Exception) {
            Activity.RESULT_CANCELED to "FAIL check=$point"
        } catch (_: LinkageError) {
            Activity.RESULT_CANCELED to "FAIL check=$point"
        }
        finish(status, Bundle().apply { putString("stream", "\n$report\n") })
    }

    private fun number(args: Bundle, name: String, range: IntRange): Int {
        val text = args.getString(name)
        return checkNotNull(text?.toIntOrNull()).also { check(it in range && it.toString() == text) }
    }

    private suspend fun step(anchor: Int, phase: Phase, port: Int, vault: String): UUID {
        val origin = "http://127.0.0.1:$port"
        val worker = EnrollmentWorker(targetContext, origin, developmentLoopbackPort = port)
        val recovery = VaultRecovery(worker, vault)
        point = phase.name.lowercase()
        return when (phase) {
            Phase.PENDING -> {
                val input = checkNotNull(consume(anchor))
                val receipt = try {
                    check(input.size in 1..1024 && input.none { it.toInt() in setOf(0, 10, 13) })
                    worker.start(input.decodeToString(throwOnInvalidSequence = true), "Android onboarding proof")
                } finally { input.fill(0) }
                check(receipt.status == Status.PENDING)
                refused(recovery, "http_401")
                receipt.deviceId
            }
            Phase.WRONG_KEY, Phase.RECOVERED -> {
                val receipt = worker.resume()
                check(receipt.status == Status.APPROVED)
                if (phase == Phase.WRONG_KEY) {
                    refused(recovery, "recovery_rejected")
                } else {
                    check(!recovery.exists())
                    val input = checkNotNull(consume(anchor))
                    try { recovery.unlock(input) } finally { input.fill(0) }
                    check(recovery.exists())
                }
                receipt.deviceId
            }
            else -> {
                val otherVault = vault.dropLast(1) + if (vault.last() == '0') '1' else '0'
                check(!VaultRecovery(worker, otherVault).exists())
                check(!VaultRecovery(EnrollmentWorker(targetContext, "https://example.invalid"), vault).exists())
                recovery.runApproved(ApprovedVaultJob { device, bearer, master ->
                    sync(anchor, phase, origin, port, vault, device, bearer, master)
                })
            }
        }
    }

    private suspend fun refused(recovery: VaultRecovery, code: String) {
        check(!recovery.exists())
        val wrong = "aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq".encodeToByteArray()
        try {
            recovery.unlock(wrong)
            error("unexpected recovery success")
        } catch (failure: EnrollmentFailure) {
            check(failure.code == code)
        } finally { wrong.fill(0) }
        check(!recovery.exists())
    }

    private fun sync(anchor: Int, phase: Phase, origin: String, port: Int, vault: String,
                     device: UUID, bearer: ByteArray, master: ByteArray) {
        point = "transport"
        val http = AndroidHttp(targetContext, origin, port)
        val id = device.toString().encodeToByteArray()
        val report = ByteArray(128)
        val status = try {
            http.run {
                runPass(anchor, SyncCrypto::class.java, phase.pass, true, port, vault.encodeToByteArray(),
                    id, id, bearer, master, report)
            }
        } finally { http.cancel() }
        point = "blood-${status ?: -1}"
        check(status == 0)
        if (phase == Phase.PUBLISHED || phase == Phase.REOPENED) {
            val ids = report.decodeToString()
            check(Regex("[0-9a-f]{128}").matches(ids))
            chunks = " chunks=${ids.take(64)},${ids.drop(64)}"
        }
    }
}

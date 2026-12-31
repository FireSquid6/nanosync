package dev.blood.mobile.enrollment

import android.os.Process
import kotlinx.coroutines.runBlocking

class VaultCheck : EnrollmentCheck() {
    internal override suspend fun afterLiveReceipt(worker: EnrollmentWorker, status: EnrollmentReceipt.Status) {
        val vault = VaultRecovery(worker, checkNotNull(vaultId))
        check(!vault.exists())
        val wrong = "aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq".encodeToByteArray()
        try {
            val expected = if (status == EnrollmentReceipt.Status.PENDING) "http_401" else "recovery_rejected"
            val failure = runCatching { vault.unlock(wrong) }.exceptionOrNull()
            check((failure as? EnrollmentFailure)?.code == expected)
        } finally {
            wrong.fill(0)
        }
        check(!vault.exists())
    }

    internal override fun extraPhase(phase: String?): String = runBlocking {
        val id = checkNotNull(vaultId)
        val worker = liveWorker()
        val vault = VaultRecovery(worker, id)
        val marker = when (phase) {
            "live-unlock" -> {
                check(!vault.exists())
                LivePasswordInput.consumeRecovery(targetContext.dataDir, vault::unlock)
                "UNLOCKED"
            }
            "live-offline" -> {
                check(vault.exists())
                val otherVault = id.dropLast(1) + if (id.last() == '0') '1' else '0'
                check(!VaultRecovery(worker, otherVault).exists())
                val otherOrigin = EnrollmentWorker(targetContext, "https://example.invalid")
                check(!VaultRecovery(otherOrigin, id).exists())
                "RECOVERED"
            }
            else -> error("Missing vault phase")
        }
        "$marker $id\nPID ${Process.myPid()}"
    }
}

package dev.blood.mobile.enrollment

import dev.blood.mobile.Recovery
import dev.blood.mobile.Services
import kotlinx.coroutines.runInterruptible
import org.json.JSONObject
import java.io.File
import java.nio.file.Files
import java.nio.file.LinkOption
import java.security.MessageDigest
import java.util.UUID

internal fun interface ApprovedVaultJob {
    fun run(device: UUID, bearer: ByteArray, master: ByteArray)
}

// This native worker has no API that returns the session or the master key.
internal class VaultRecovery(private val enrollment: EnrollmentWorker, private val vault: String) {
    init {
        if (!validVaultId(vault)) fail("vault_id")
    }

    private val scope = MessageDigest.getInstance("SHA-256").digest("${enrollment.origin}/$vault".encodeToByteArray())
    private val key = "nanosync.vault-master.v1:${base64Url(scope)}"
    private val query = mapOf("key" to key)

    suspend fun unlock(display: ByteArray) = enrollment.locked { services ->
        if (display.size != DISPLAY_SIZE) fail("recovery_rejected")
        val body = enrollment.fetchRecoveryWrap(services, vault)
        val wrap = try { recoveryEnvelope(body) } finally { body.fill(0) }
        val master = ByteArray(MASTER_SIZE)
        try {
            when (Recovery.unlock(display, wrap, vault.encodeToByteArray(), master)) {
                1 -> addOrMatch(services, master)
                -1 -> fail("recovery_trapped")
                else -> fail("recovery_rejected")
            }
        } finally {
            master.fill(0)
            wrap.fill(0)
        }
    }

    suspend fun exists(): Boolean = enrollment.locked { services ->
        val saved = load(services) ?: return@locked false
        saved.fill(0)
        true
    }

    suspend fun runApproved(job: ApprovedVaultJob): UUID = enrollment.runApproved { services, device, bearer ->
        val master = load(services) ?: fail("no_master")
        try { runInterruptible { job.run(device, bearer, master) } } finally { master.fill(0) }
    }

    private suspend fun addOrMatch(services: Services, master: ByteArray) {
        val saved = load(services)
        if (saved == null) {
            storage(services, "secure.put", query + ("value" to base64Url(master)))
            return
        }
        try {
            if (!MessageDigest.isEqual(saved, master)) fail("key_conflict")
        } finally {
            saved.fill(0)
        }
    }

    private suspend fun load(services: Services): ByteArray? {
        val text = storage(services, "secure.get", query)
        if (text.isEmpty()) {
            // The pinned service returns empty both for absence and for an encrypted empty value.
            val name = base64Url(MessageDigest.getInstance("SHA-256").digest(key.encodeToByteArray()))
            val file = File(enrollment.app.noBackupFilesDir, "blood_secure/$name")
            if (Files.notExists(file.toPath(), LinkOption.NOFOLLOW_LINKS)) return null
            fail("secure_storage")
        }
        if (text.length != 43) fail("secure_storage")
        val saved = decodeBase64(text) ?: fail("secure_storage")
        if (saved.size != MASTER_SIZE) {
            saved.fill(0)
            fail("secure_storage")
        }
        return saved
    }

    companion object {
        const val DISPLAY_SIZE = 70
        private const val MASTER_SIZE = 32
    }
}

private fun recoveryEnvelope(body: ByteArray): ByteArray {
    val fields = decodeObject(body, "invalid_reply", nested = "recoveryWrap")
    val wrap = fields["recoveryWrap"] as? JSONObject ?: fail("invalid_reply")
    if (fields.size != 2 || fields["protocolVersion"] != 1L ||
        wrap.keys().asSequence().toSet() != setOf("version", "algorithm", "nonce", "ciphertext")) fail("invalid_reply")
    // The shared ABI validates wrap field types, encodings, lengths and authentication.
    return wrap.toString().encodeToByteArray()
}

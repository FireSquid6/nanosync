package dev.blood.mobile.synccrypto

import dev.blood.mobile.Binary
import java.nio.ByteBuffer
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

// Called synchronously by provider.c. Never retain the borrowed direct buffers.
internal object SyncCrypto {
    private const val DIGEST = 0
    private const val UPDATE = 1
    private const val FINAL = 2
    private const val HMAC = 3
    private const val HKDF = 4
    private const val COMPARE = 5
    private const val SEAL = 6
    private const val OPEN = 7
    private const val HASH_SIZE = 32
    private const val TAG_BITS = 128

    @JvmStatic fun newDigest(): MessageDigest = MessageDigest.getInstance("SHA-256")

    // JNI translates provider exceptions to failure without logging their messages.
    @JvmStatic fun apply(
        operation: Int, digest: MessageDigest?, first: ByteBuffer?, second: ByteBuffer?,
        third: ByteBuffer?, fourth: ByteBuffer?, out: ByteBuffer?,
    ): Boolean = when (operation) {
        DIGEST -> newDigest().let { hash ->
            first?.let(hash::update)
            publish(hash.digest(), out)
        }
        UPDATE -> {
            first?.let(checkNotNull(digest)::update)
            true
        }
        FINAL -> publish(checkNotNull(digest).digest(), out)
        HMAC -> first.withBytes { key ->
            val mac = Mac.getInstance("HmacSHA256")
            // SecretKeySpec rejects empty keys; their HMAC-padded form is all zeros.
            mac.init(SecretKeySpec(if (key.isEmpty()) ByteArray(HASH_SIZE) else key, mac.algorithm))
            second?.let(mac::update)
            publish(mac.doFinal(), out)
        }
        HKDF -> first.withBytes { key ->
            second.withBytes { salt ->
                third.withBytes { info -> publish(Binary.hkdf(key, salt, info, HASH_SIZE), out) }
            }
        }
        COMPARE -> first.withBytes { left ->
            second.withBytes { right -> MessageDigest.isEqual(left, right) }
        }
        SEAL, OPEN -> aesGcm(operation == SEAL, first, second, third, fourth, out)
        else -> false
    }

    private fun aesGcm(
        encrypt: Boolean, key: ByteBuffer?, nonce: ByteBuffer?, aad: ByteBuffer?,
        input: ByteBuffer?, out: ByteBuffer?,
    ): Boolean = key.withBytes { secret ->
        nonce.withBytes { iv ->
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            val mode = if (encrypt) Cipher.ENCRYPT_MODE else Cipher.DECRYPT_MODE
            cipher.init(mode, SecretKeySpec(secret, "AES"), GCMParameterSpec(TAG_BITS, iv))
            aad?.let(cipher::updateAAD)
            // One-shot doFinal authenticates before any plaintext can reach the borrowed output.
            input.withBytes { data -> publish(cipher.doFinal(data), out) }
        }
    }

    private inline fun <T> ByteBuffer?.withBytes(use: (ByteArray) -> T): T {
        val bytes = ByteArray(this?.remaining() ?: 0)
        try {
            this?.get(bytes)
            return use(bytes)
        } finally {
            bytes.fill(0)
        }
    }

    private fun publish(result: ByteArray, out: ByteBuffer?): Boolean {
        try {
            if (result.size != (out?.remaining() ?: 0)) return false
            out?.put(result)
            return true
        } finally {
            result.fill(0)
        }
    }
}

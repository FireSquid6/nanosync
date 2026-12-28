package dev.blood.mobile

import java.nio.ByteBuffer
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

internal object Recovery {
    init {
        System.loadLibrary("recovery_jni")
        check(bind()) { "Recovery JNI registration failed" }
    }

    @JvmStatic private external fun bind(): Boolean

    // All arrays are borrowed for this synchronous call. The caller wipes the display and output.
    @JvmStatic external fun unlock(display: ByteArray?, wrap: ByteArray?, vault: ByteArray?, output: ByteArray?): Int
    @JvmStatic external fun unlockWithLateTrap(display: ByteArray, wrap: ByteArray, vault: ByteArray, output: ByteArray): Int

    private const val SHA256 = 0
    private const val COMPARE = 1
    private const val HKDF = 2
    private const val GCM_SEAL = 3
    private const val GCM_OPEN = 4
    private const val TAG_BITS = 128

    // Buffers view native memory valid only during this callback; none escape it.
    @JvmStatic private fun applyCrypto(
        operation: Int, first: ByteBuffer, second: ByteBuffer?, third: ByteBuffer?,
        fourth: ByteBuffer?, output: ByteBuffer?
    ): Boolean {
        if (operation == COMPARE) {
            val right = requireNotNull(second)
            return first.remaining() == right.remaining() && first.withBytes { leftBytes ->
                right.withBytes { rightBytes -> MessageDigest.isEqual(leftBytes, rightBytes) }
            }
        }
        val destination = requireNotNull(output)
        val result = when (operation) {
            SHA256 -> first.withBytes { MessageDigest.getInstance("SHA-256").digest(it) }
            HKDF -> first.withBytes { key ->
                requireNotNull(second).withBytes { salt ->
                    requireNotNull(third).withBytes { info -> Binary.hkdf(key, salt, info, destination.remaining()) }
                }
            }
            GCM_SEAL, GCM_OPEN -> gcm(operation, first, requireNotNull(second), requireNotNull(third), requireNotNull(fourth))
            else -> return false
        }
        try {
            if (result.size != destination.remaining()) return false
            destination.put(result)
            return true
        } finally {
            result.fill(0)
        }
    }

    private inline fun <T> ByteBuffer.withBytes(block: (ByteArray) -> T): T {
        val bytes = ByteArray(remaining())
        try {
            get(bytes)
            return block(bytes)
        } finally {
            bytes.fill(0)
        }
    }

    private fun gcm(operation: Int, key: ByteBuffer, nonce: ByteBuffer, aad: ByteBuffer, input: ByteBuffer): ByteArray {
        val mode = if (operation == GCM_SEAL) Cipher.ENCRYPT_MODE else Cipher.DECRYPT_MODE
        return key.withBytes { keyBytes ->
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            nonce.withBytes { cipher.init(mode, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(TAG_BITS, it)) }
            cipher.updateAAD(aad)
            input.withBytes { cipher.doFinal(it) }
        }
    }
}

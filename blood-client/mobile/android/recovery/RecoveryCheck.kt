package dev.blood.mobile

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle

class RecoveryCheck : Instrumentation() {
    private var step = "setup"

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val report = Bundle()
        val result = try {
            verifyRecovery()
            report.putString("stream", "\nPASS: Android Blood + JCA legacy recovery and rejection isolation\n")
            Activity.RESULT_OK
        } catch (error: Throwable) {
            report.putString("stream", "\nFAIL: recovery check $step (${error.javaClass.simpleName})\n")
            Activity.RESULT_CANCELED
        }
        finish(result, report)
    }

    private fun verifyRecovery() {
        // Existing synthetic legacy vector, also exercised in sync/recovery_tests.blood.
        val displayText = "777p3-7h37l-47r57-w6x2p-h4xr6-dx653-pm5pv-ot2hh-43s6j-y7c4h-qawzq-rbtq"
        val wrongKey = "aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq".encodeToByteArray()
        val wireText = """{"version":1,"algorithm":"A256GCM","nonce":"yRnEDNy-l9nACQKd","ciphertext":"dLPafARM9I_CJS4MS0cWofcl07YC_5xHREyOHs8o2cLLFrvGmYRCbgtvkXc20M6q"}"""
        val vaultText = "123e4567-e89b-42d3-a456-426614174000"
        val display = displayText.encodeToByteArray()
        val wire = wireText.encodeToByteArray()
        val vault = vaultText.encodeToByteArray()
        val canary = 0xA5.toByte()
        val output = ByteArray(32) { canary }
        val badChecksum = display.copyOf().also { it[0] = 'a'.code.toByte() }

        fun rejected(label: String, key: ByteArray? = display, wrap: ByteArray? = wire,
                     uuid: ByteArray? = vault, dest: ByteArray? = output) {
            step = label
            check(Recovery.unlock(key, wrap, uuid, dest) == 0)
            check(dest == null || dest.all { it == canary })
        }

        try {
            step = "authenticated scratch then trapped"
            check(Recovery.unlockWithLateTrap(display, wire, vault, output) == -1)
            check(output.all { it == canary })

            step = "legacy vector after trap"
            check(Recovery.unlock(display, wire, vault, output) == 1)
            check(output.indices.all { output[it] == it.toByte() })
            output.fill(canary)

            rejected("valid wrong key", key = wrongKey)
            rejected("valid wrong vault", uuid = "123e4567-e89b-42d3-a456-426614174001".encodeToByteArray())
            rejected("bad checksum", key = badChecksum)
            rejected("bad tag", wrap = wireText.replace("20M6q", "20M6r").encodeToByteArray())
            rejected("unsupported version", wrap = wireText.replace("version\":1", "version\":2").encodeToByteArray())
            rejected("malformed JSON", wrap = "{broken".encodeToByteArray())
            rejected("malformed UTF-8", wrap = byteArrayOf(-1))
            rejected("noncanonical UUID", uuid = vaultText.uppercase().encodeToByteArray())
            rejected("short display", key = ByteArray(69))
            rejected("long display", key = ByteArray(71))
            rejected("no display", key = null)
            rejected("empty wrap", wrap = byteArrayOf())
            rejected("over-limit wrap", wrap = ByteArray(8_388_609))
            rejected("no wrap", wrap = null)
            rejected("short UUID", uuid = ByteArray(35))
            rejected("no UUID", uuid = null)
            rejected("short output", dest = ByteArray(31) { canary })
            rejected("long output", dest = ByteArray(33) { canary })
            rejected("no output", dest = null)
            rejected("aliased wrap and output", wrap = output, dest = output)

            step = "unchanged inputs"
            check(display.indices.all { display[it] == displayText[it].code.toByte() })
            check(wire.decodeToString() == wireText)
            check(vault.decodeToString() == vaultText)
        } finally {
            display.fill(0)
            wrongKey.fill(0)
            badChecksum.fill(0)
            output.fill(0)
        }
    }
}

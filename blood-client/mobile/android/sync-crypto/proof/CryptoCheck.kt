package dev.blood.mobile.synccrypto

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle

class CryptoCheck : Instrumentation() {
    private external fun probe(crypto: Class<*>, scenario: Int): Int

    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        val report = StringBuilder("\n")
        val status = try {
            System.loadLibrary("sync_crypto_jni")
            val crypto = SyncCrypto::class.java
            check(probe(crypto, 0) == 1)
            check(probe(Any::class.java, -1) == -1)
            val vectors = probe(crypto, -1)
            report.appendLine("Shared Blood vector result: $vectors")
            check(vectors == 4)
            for (scenario in 1..5) {
                val result = probe(crypto, scenario)
                report.appendLine("Native ABI check $scenario: $result")
                check(result == 1)
            }
            check(probe(crypto, 0) == 1)
            check(probe(crypto, -1) == 4)
            report.appendLine("PASS: Android shared sync crypto")
            Activity.RESULT_OK
        } catch (_: Throwable) {
            report.appendLine("FAIL: Android shared sync crypto")
            Activity.RESULT_CANCELED
        }
        finish(status, Bundle().apply { putString("stream", report.toString()) })
    }
}

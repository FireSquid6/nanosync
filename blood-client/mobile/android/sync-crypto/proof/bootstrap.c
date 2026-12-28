#include <jni.h>
#include <stdbool.h>

#include "proof_internal.h"

JNIEXPORT jint JNICALL Java_dev_blood_mobile_synccrypto_CryptoCheck_probe(
    JNIEnv *env, jobject runner, jclass crypto, jint scenario
) {
    (void)runner;
    bool scoped = scenario != 0;
    if (scoped) {
        int32_t entered = nanosync_android_sync_proof_enter((const uint8_t *)env, (const uint8_t *)crypto);
        int32_t enter_trap = nanosync_sync_crypto_blood_last_trap_code();
        if (entered != 1 || enter_trap) {
            nanosync_sync_crypto_blood_thread_leave();
            return -1;
        }
    }
    int32_t result = scenario == -1 ? nanosync_android_sync_proof()
                                   : nanosync_android_sync_proof_bounds(scenario);
    int32_t trap = nanosync_sync_crypto_blood_last_trap_code();
    if (scenario == 5 && result == 1 && trap == 0) {
        nanosync_android_sync_proof_trap(NULL, 1);
        trap = nanosync_sync_crypto_blood_last_trap_code();
    }
    if (scoped) {
        int32_t orphans = nanosync_android_sync_proof_leave();
        int32_t leave_trap = nanosync_sync_crypto_blood_last_trap_code();
        if (scenario == 5) {
            result = result == 1 && trap != 0 && orphans == 1 && leave_trap == 0;
        } else if (trap || orphans != 0 || leave_trap) {
            result = -2;
        }
    } else if (trap) {
        result = -2;
    }
    nanosync_sync_crypto_blood_thread_leave();
    return result;
}

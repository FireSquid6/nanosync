#include <jni.h>

#include "recovery_internal.h"

// Blood 0.0.23 exports Blood entry points, not JNI symbols from c_sources.
JNIEXPORT jboolean JNICALL Java_dev_blood_mobile_Recovery_bind(JNIEnv *env, jclass type) {
    int32_t result = nanosync_android_recovery_bind((const uint8_t *)env, (const uint8_t *)type);
    int32_t trap = nanosync_recovery_blood_last_trap_code();
    nanosync_recovery_blood_thread_leave();
    return result == 1 && trap == 0 ? JNI_TRUE : JNI_FALSE;
}

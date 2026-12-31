#include <jni.h>

#include "proof_internal.h"

JNIEXPORT jboolean JNICALL Java_dev_blood_mobile_transport_AndroidHttp_bind(JNIEnv *env, jclass type) {
    int32_t bound = nanosync_android_http_proof_bind((const uint8_t *)env, (const uint8_t *)type);
    int32_t trap = nanosync_android_transport_blood_last_trap_code();
    nanosync_android_transport_blood_thread_leave();
    return bound == 1 && trap == 0 ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jint JNICALL Java_dev_blood_mobile_transport_TransportCheck_probe(
    JNIEnv *env, jobject runner, jbyteArray address, jint scenario, jint fd
) {
    (void)runner;
    uint8_t buffer[8192];
    jsize size = (*env)->GetArrayLength(env, address);
    if (size < 1 || (size_t)size > sizeof buffer) return 0;
    (*env)->GetByteArrayRegion(env, address, 0, size, (jbyte *)buffer);
    if ((*env)->ExceptionCheck(env)) return 0;
    int32_t passed = nanosync_android_http_proof(buffer, (size_t)size, (uint32_t)scenario, fd);
    int32_t trap = nanosync_android_transport_blood_last_trap_code();
    nanosync_android_transport_blood_thread_leave();
    return trap == 0 ? passed : -1;
}

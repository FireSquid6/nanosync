#include <jni.h>
#include "android.h"

JNIEXPORT jlong JNICALL Java_dev_blood_mobile_CapabilityDecoder_decode(
    JNIEnv *env, jobject decoder, jbyteArray body) {
    (void)decoder;
    if (body == NULL) return 0;
    jsize length = (*env)->GetArrayLength(env, body);
    if (length == 0 || length > 16384) return 0;
    jbyte *bytes = (*env)->GetByteArrayElements(env, body, NULL);
    if (bytes == NULL) return -1;
    uint64_t limit = nanosync_decode_capabilities((const uint8_t *)bytes, (size_t)length);
    int32_t trap = blood_last_trap_code();
    blood_thread_leave();
    (*env)->ReleaseByteArrayElements(env, body, bytes, JNI_ABORT);
    return trap == 0 ? (jlong)limit : -1;
}

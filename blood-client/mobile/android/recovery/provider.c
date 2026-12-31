#ifdef __ANDROID__
#include <jni.h>
#include <stdbool.h>
#include <stdlib.h>

#include "../../recovery/publication.h"

extern RecoveryStage nanosync_android_recovery_stage;

enum { KEY_SIZE = 32, NONCE_SIZE = 12, SEALED_SIZE = 48 };
enum CryptoOperation { SHA256, COMPARE, HKDF, GCM_SEAL, GCM_OPEN };

typedef struct {
    JNIEnv *env;
    jclass type;
    jmethodID crypto;
    jbyteArray output;
} RecoveryCall;

// These callbacks borrow the active JNI call only on its invoking thread.
static _Thread_local const RecoveryCall *active;

static bool take_exception(JNIEnv *env) {
    if (!(*env)->ExceptionCheck(env)) return false;
    (*env)->ExceptionClear(env);
    return true;
}

typedef struct {
    const uint8_t *bytes;
    size_t size;
} Span;

static int32_t crypto(enum CryptoOperation operation, Span first, Span second,
                      Span third, Span fourth, Span output) {
    if (active == NULL) return 0;
    JNIEnv *env = active->env;
    const Span spans[] = {first, second, third, fourth, output};
    enum { BUFFER_COUNT = sizeof spans / sizeof *spans };
    jvalue args[1 + BUFFER_COUNT] = {{.i = (jint)operation}};
    if ((*env)->PushLocalFrame(env, BUFFER_COUNT) != JNI_OK) {
        take_exception(env);
        return 0;
    }

    jboolean ok = JNI_FALSE;
    for (size_t index = 0; index < BUFFER_COUNT; ++index) {
        Span span = spans[index];
        if (span.bytes == NULL) continue;
        jobject buffer = (*env)->NewDirectByteBuffer(env, (void *)span.bytes, span.size);
        if (buffer == NULL) goto done;
        args[index + 1].l = buffer;
    }
    ok = (*env)->CallStaticBooleanMethodA(env, active->type, active->crypto, args);
done:
    if (take_exception(env)) ok = JNI_FALSE;
    (*env)->PopLocalFrame(env, NULL);
    return ok == JNI_TRUE;
}

int32_t nanosync_native_sha256(const uint8_t *input, size_t size, uint8_t *output) {
    return crypto(SHA256, (Span){input, size}, (Span){0}, (Span){0}, (Span){0},
                  (Span){output, KEY_SIZE});
}

int32_t nanosync_native_compare(const uint8_t *left, const uint8_t *right, size_t size) {
    return crypto(COMPARE, (Span){left, size}, (Span){right, size}, (Span){0}, (Span){0}, (Span){0});
}

int32_t nanosync_native_hkdf(const uint8_t *key, const uint8_t *salt, size_t salt_size,
                             const uint8_t *info, size_t info_size, uint8_t *output) {
    return crypto(HKDF, (Span){key, KEY_SIZE}, (Span){salt, salt_size}, (Span){info, info_size},
                  (Span){0}, (Span){output, KEY_SIZE});
}

int32_t nanosync_native_seal(const uint8_t *key, const uint8_t *nonce, const uint8_t *aad,
                             size_t aad_size, const uint8_t *master, uint8_t *output) {
    return crypto(GCM_SEAL, (Span){key, KEY_SIZE}, (Span){nonce, NONCE_SIZE}, (Span){aad, aad_size},
                  (Span){master, KEY_SIZE}, (Span){output, SEALED_SIZE});
}

int32_t nanosync_native_open(const uint8_t *key, const uint8_t *nonce, const uint8_t *aad,
                             size_t aad_size, const uint8_t *sealed, uint8_t *output) {
    return crypto(GCM_OPEN, (Span){key, KEY_SIZE}, (Span){nonce, NONCE_SIZE}, (Span){aad, aad_size},
                  (Span){sealed, SEALED_SIZE}, (Span){output, KEY_SIZE});
}

static int32_t publish(void *context, const uint8_t *staged, size_t size) {
    const RecoveryCall *call = context;
    JNIEnv *env = call->env;
    (*env)->SetByteArrayRegion(env, call->output, 0, (jsize)size, (const jbyte *)staged);
    return take_exception(env) ? NANOSYNC_RECOVERY_REJECTED : NANOSYNC_RECOVERY_UNLOCKED;
}

static int32_t unlock(JNIEnv *env, jclass type, jbyteArray display, jbyteArray wrap,
                      jbyteArray vault, jbyteArray output, RecoveryStage *stage) {
    if (active != NULL || !display || !wrap || !vault || !output ||
        (*env)->GetArrayLength(env, display) != NANOSYNC_RECOVERY_DISPLAY_SIZE ||
        (*env)->GetArrayLength(env, vault) != NANOSYNC_RECOVERY_VAULT_SIZE ||
        (*env)->GetArrayLength(env, output) != NANOSYNC_RECOVERY_MASTER_SIZE ||
        (*env)->IsSameObject(env, wrap, output)) {
        return NANOSYNC_RECOVERY_REJECTED;
    }
    // The lengths above preclude display/output and vault/output aliasing.
    jsize wrap_size = (*env)->GetArrayLength(env, wrap);
    if (wrap_size < 1 || wrap_size > NANOSYNC_RECOVERY_WRAP_LIMIT) return NANOSYNC_RECOVERY_REJECTED;
    const char *sig = "(ILjava/nio/ByteBuffer;Ljava/nio/ByteBuffer;Ljava/nio/ByteBuffer;"
                      "Ljava/nio/ByteBuffer;Ljava/nio/ByteBuffer;)Z";
    jmethodID method = (*env)->GetStaticMethodID(env, type, "applyCrypto", sig);
    if (take_exception(env) || !method) return NANOSYNC_RECOVERY_REJECTED;
    uint8_t *wire = malloc((size_t)wrap_size);
    if (wire == NULL) return NANOSYNC_RECOVERY_REJECTED;

    uint8_t key_bytes[NANOSYNC_RECOVERY_DISPLAY_SIZE];
    uint8_t vault_bytes[NANOSYNC_RECOVERY_VAULT_SIZE];
    int32_t result = NANOSYNC_RECOVERY_REJECTED;
    (*env)->GetByteArrayRegion(env, display, 0, sizeof key_bytes, (jbyte *)key_bytes);
    if (take_exception(env)) goto done;
    (*env)->GetByteArrayRegion(env, vault, 0, sizeof vault_bytes, (jbyte *)vault_bytes);
    if (take_exception(env)) goto done;
    (*env)->GetByteArrayRegion(env, wrap, 0, wrap_size, (jbyte *)wire);
    if (take_exception(env)) goto done;

    RecoveryCall call = {env, type, method, output};
    active = &call;
    result = recovery_stage_and_publish(key_bytes, sizeof key_bytes, wire, (size_t)wrap_size,
                                        vault_bytes, sizeof vault_bytes, stage, publish, &call);
    active = NULL;
done:
    recovery_wipe(key_bytes, sizeof key_bytes);
    recovery_wipe(vault_bytes, sizeof vault_bytes);
    recovery_wipe(wire, (size_t)wrap_size);
    free(wire);
    return result;
}

static jint JNICALL recovery_unlock(
    JNIEnv *env, jclass type, jbyteArray display, jbyteArray wrap, jbyteArray vault, jbyteArray output
) {
    return unlock(env, type, display, wrap, vault, output, nanosync_android_recovery_stage);
}

// Debug APK only: put authenticated bytes in scratch, then take a real Blood ABI trap.
static int32_t stage_with_trap(const uint8_t *display, size_t display_size,
                                const uint8_t *wrap, size_t wrap_size,
                                const uint8_t *vault, size_t vault_size,
                                uint8_t *staged, size_t staged_size) {
    int32_t result = nanosync_android_recovery_stage(display, display_size, wrap, wrap_size,
                                                     vault, vault_size, staged, staged_size);
    if (result == NANOSYNC_RECOVERY_UNLOCKED && nanosync_recovery_blood_last_trap_code() == 0) {
        nanosync_android_recovery_stage(NULL, display_size, wrap, wrap_size,
                                        vault, vault_size, staged, staged_size);
    }
    return result;
}

static jint JNICALL recovery_unlock_with_late_trap(
    JNIEnv *env, jclass type, jbyteArray display, jbyteArray wrap, jbyteArray vault, jbyteArray output
) {
    return unlock(env, type, display, wrap, vault, output, stage_with_trap);
}

int32_t nanosync_android_register(const uint8_t *env_ptr, const uint8_t *type_ptr) {
    JNIEnv *env = (JNIEnv *)env_ptr;
    jclass type = (jclass)type_ptr;
    static const JNINativeMethod methods[] = {
        {"unlock", "([B[B[B[B)I", (void *)recovery_unlock},
        {"unlockWithLateTrap", "([B[B[B[B)I", (void *)recovery_unlock_with_late_trap},
    };
    return (*env)->RegisterNatives(env, type, methods, sizeof methods / sizeof *methods) == JNI_OK;
}
#endif

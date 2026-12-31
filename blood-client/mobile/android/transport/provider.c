#ifdef __ANDROID__
#include <jni.h>
#include <stdint.h>
#include <stddef.h>

#define BUFFER "Ljava/nio/ByteBuffer;"

static _Thread_local struct {
    JNIEnv *env;
    jobject scope;
    jmethodID endpoint;
    jmethodID request;
} active;

static _Thread_local int32_t cancel_fd = -1;
static _Thread_local int32_t peer_fd = -1;

void nanosync_android_http_cancel_fd(int32_t fd) { cancel_fd = fd; }
void nanosync_android_http_peer_fd(int32_t fd) { peer_fd = fd; }

static int take_exception(JNIEnv *env) {
    if (!(*env)->ExceptionCheck(env)) return 0;
    (*env)->ExceptionClear(env);
    return 1;
}

static void JNICALL enter(
    JNIEnv *env, jobject scope, jobject operation
) {
    if (active.env != NULL) return;
    jclass scope_class = (*env)->GetObjectClass(env, scope);
    if (!scope_class) return;
    jmethodID endpoint = (*env)->GetMethodID(env, scope_class, "endpoint", "(" BUFFER BUFFER ")I");
    if (take_exception(env) || !endpoint) return;
    jmethodID request = (*env)->GetMethodID(env, scope_class, "request",
        "(" BUFFER BUFFER BUFFER "I" BUFFER BUFFER BUFFER "J" BUFFER BUFFER ")J");
    if (take_exception(env) || !request) return;

    jclass runnable = (*env)->FindClass(env, "java/lang/Runnable");
    if (take_exception(env) || !runnable) return;
    jmethodID run = (*env)->GetMethodID(env, runnable, "run", "()V");
    if (take_exception(env) || !run) return;
    active.env = env;
    active.scope = scope;
    active.endpoint = endpoint;
    active.request = request;
    (*env)->CallVoidMethod(env, operation, run);
    active.env = NULL;
    active.scope = NULL;
}

int32_t nanosync_android_http_register(const uint8_t *env_ptr, const uint8_t *type_ptr) {
    JNIEnv *env = (JNIEnv *)env_ptr;
    jclass type = (jclass)type_ptr;
    static const JNINativeMethod method = {"enter", "(Ljava/lang/Runnable;)V", (void *)enter};
    jint result = (*env)->RegisterNatives(env, type, &method, 1);
    return !take_exception(env) && result == JNI_OK;
}

static jobject buffer(JNIEnv *env, const uint8_t *bytes, size_t size) {
    static uint8_t empty;
    return (*env)->NewDirectByteBuffer(env, size == 0 ? &empty : (void *)bytes, (jlong)size);
}

static int32_t endpoint(const uint8_t *address, size_t size, uint8_t *output, size_t capacity) {
    JNIEnv *env = active.env;
    if (!env || size == 0 || size > 8192) return 0;
    if ((*env)->PushLocalFrame(env, 2) != JNI_OK) {
        take_exception(env);
        return 0;
    }
    jint result = 0;
    jobject input = buffer(env, address, size);
    if (!input) goto done;
    jobject dest = output ? buffer(env, output, capacity) : NULL;
    if (output && !dest) goto done;
    result = (*env)->CallIntMethod(env, active.scope, active.endpoint, input, dest);
done:
    if (take_exception(env)) result = 0;
    (*env)->PopLocalFrame(env, NULL);
    return result;
}

int32_t nanosync_android_http_valid_base(const uint8_t *address, size_t size) {
    return endpoint(address, size, NULL, 0);
}

int32_t nanosync_android_http_canonical_base(const uint8_t *address, size_t size,
                                             uint8_t *output, size_t capacity) {
    return endpoint(address, size, output, capacity);
}

typedef struct { const uint8_t *data; size_t size; } Span;

int32_t nanosync_android_http_request(const uint8_t *address, size_t address_size,
    const uint8_t *token, size_t token_size, const uint8_t *vault, size_t vault_size, uint32_t timeout,
    const uint8_t *payload, size_t length, const uint8_t *kind, size_t kind_size,
    const uint8_t *digest, size_t digest_size, uint64_t expected, const uint8_t *key, size_t key_size,
    uint8_t *output, size_t capacity, uint64_t *metadata) {
    JNIEnv *env = active.env;
    // shortcut: descriptor signaling is unsupported until the host adapts its cancellation contract.
    if (!env || cancel_fd != -1 || peer_fd != -1) return -5;
    if (expected > capacity || timeout > 120000) return -2;
    enum { ADDRESS, TOKEN, VAULT, TIMEOUT, PAYLOAD, KIND, DIGEST, EXPECTED, KEY, OUTPUT, ARGS };
    const Span spans[ARGS] = {
        [ADDRESS] = {address, address_size}, [TOKEN] = {token, token_size}, [VAULT] = {vault, vault_size},
        [PAYLOAD] = {payload, length}, [KIND] = {kind, kind_size}, [DIGEST] = {digest, digest_size},
        [KEY] = {key, key_size}, [OUTPUT] = {output, capacity},
    };
    if ((*env)->PushLocalFrame(env, ARGS) != JNI_OK) {
        take_exception(env);
        return -7;
    }
    jlong packed = -7;
    jvalue args[ARGS] = {[TIMEOUT].i = (jint)timeout, [EXPECTED].j = (jlong)expected};
    for (size_t index = 0; index < ARGS; ++index) {
        if (index == TIMEOUT || index == EXPECTED) continue;
        args[index].l = buffer(env, spans[index].data, spans[index].size);
        if (!args[index].l) goto done;
    }
    packed = (*env)->CallLongMethodA(env, active.scope, active.request, args);
done:
    if (take_exception(env)) packed = -7;
    (*env)->PopLocalFrame(env, NULL);
    if (packed < 0) return (int32_t)packed;
    metadata[0] = (uint64_t)packed & 0xffffff;
    metadata[1] = (uint64_t)packed >> 32;
    metadata[2] = ((uint64_t)packed >> 24) & 1;
    return 0;
}
#endif

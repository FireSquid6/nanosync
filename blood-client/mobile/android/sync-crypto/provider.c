#ifdef __ANDROID__
#include "provider.h"

#include <jni.h>
#include <limits.h>
#include <stdbool.h>
#include <stdlib.h>

#define API(name) nanosync_android_sync_crypto_##name

enum { HASH = 32, NONCE = 12, TAG = 16, CHUNK = 4 * 1024 * 1024, INFO_LIMIT = 32768 };
enum Operation { DIGEST, UPDATE, FINAL, HMAC, HKDF, COMPARE, SEAL, OPEN };

typedef struct Digest {
    jobject state;
    struct Digest *next;
} Digest;

// JNI locals belong to the entering Java native frame, not a Blood worker or later call.
static _Thread_local struct {
    JNIEnv *env;
    jclass type;
    jmethodID apply;
    jmethodID new_digest;
    Digest *digests;
} scope;

static bool clear_exception(JNIEnv *env) {
    if (!(*env)->ExceptionCheck(env)) return false;
    (*env)->ExceptionClear(env);
    return true;
}

int32_t API(enter)(const uint8_t *env_ptr, const uint8_t *type_ptr) {
    JNIEnv *env = (JNIEnv *)env_ptr;
    jclass type = (jclass)type_ptr;
    if (scope.env || !env || !type || (*env)->ExceptionCheck(env)) return 0;
    const char *signature = "(ILjava/security/MessageDigest;Ljava/nio/ByteBuffer;"
                            "Ljava/nio/ByteBuffer;Ljava/nio/ByteBuffer;"
                            "Ljava/nio/ByteBuffer;Ljava/nio/ByteBuffer;)Z";
    jmethodID apply = (*env)->GetStaticMethodID(env, type, "apply", signature);
    if (clear_exception(env) || !apply) return 0;
    jmethodID new_digest = (*env)->GetStaticMethodID(env, type, "newDigest",
                                                    "()Ljava/security/MessageDigest;");
    if (clear_exception(env) || !new_digest) return 0;
    scope.env = env;
    scope.type = type;
    scope.apply = apply;
    scope.new_digest = new_digest;
    return 1;
}

static void retire(Digest *digest) {
    if (digest->state) (*scope.env)->DeleteLocalRef(scope.env, digest->state);
    digest->state = NULL;
}

static Digest **find_digest(const uint8_t *handle) {
    Digest **slot = &scope.digests;
    while (*slot && (const uint8_t *)*slot != handle) slot = &(*slot)->next;
    return slot;
}

void API(digest_free)(const uint8_t *handle) {
    Digest **slot = find_digest(handle);
    Digest *digest = *slot;
    if (!digest) return;
    *slot = digest->next;
    retire(digest);
    free(digest);
}

int32_t API(leave)(void) {
    if (!scope.env) return -1;
    int32_t orphans = 0;
    while (scope.digests) {
        API(digest_free)((const uint8_t *)scope.digests);
        if (orphans < INT32_MAX) ++orphans;
    }
    scope.env = NULL;
    scope.type = NULL;
    scope.apply = NULL;
    scope.new_digest = NULL;
    return orphans;
}

uint8_t *API(digest_begin)(void) {
    JNIEnv *env = scope.env;
    if (!env) return NULL;
    Digest *digest = malloc(sizeof *digest);
    if (!digest) return NULL;
    jobject state = (*env)->CallStaticObjectMethod(env, scope.type, scope.new_digest);
    if (clear_exception(env) || !state) {
        if (state) (*env)->DeleteLocalRef(env, state);
        free(digest);
        return NULL;
    }
    *digest = (Digest){state, scope.digests};
    scope.digests = digest;
    return (uint8_t *)digest;
}

typedef struct {
    const uint8_t *bytes;
    size_t size;
} Span;

static bool valid(Span span) {
    return span.size <= INT_MAX && (!span.size || (span.bytes &&
           (uintptr_t)span.bytes <= UINTPTR_MAX - span.size));
}

static void wipe(uint8_t *out, size_t size) {
    // explicit_bzero is not available on the supported minimum Android API (28).
    volatile uint8_t *bytes = out;
    while (size) bytes[--size] = 0;
}

static bool call(enum Operation operation, jobject digest, Span first, Span second,
                 Span third, Span fourth, Span out) {
    JNIEnv *env = scope.env;
    if (!env) return false;
    const Span spans[] = {first, second, third, fourth, out};
    enum { COUNT = sizeof spans / sizeof *spans };
    if ((*env)->PushLocalFrame(env, COUNT) != JNI_OK) {
        clear_exception(env);
        return false;
    }
    jvalue args[2 + COUNT] = {{.i = operation}, {.l = digest}};
    jboolean success = JNI_FALSE;
    for (size_t index = 0; index < COUNT; ++index) {
        Span span = spans[index];
        if (!span.size) continue;
        args[index + 2].l = (*env)->NewDirectByteBuffer(env, (void *)span.bytes, (jlong)span.size);
        if (!args[index + 2].l) goto done;
    }
    success = (*env)->CallStaticBooleanMethodA(env, scope.type, scope.apply, args);
done:
    if (clear_exception(env)) success = JNI_FALSE;
    (*env)->PopLocalFrame(env, NULL);
    return success == JNI_TRUE;
}

int32_t API(digest)(const uint8_t *input, size_t size, uint8_t *out, size_t capacity) {
    Span data = {input, size}, output = {out, capacity};
    return capacity == HASH && valid(data) && valid(output) &&
        call(DIGEST, NULL, data, (Span){0}, (Span){0}, (Span){0}, output);
}

int32_t API(digest_update)(const uint8_t *handle, const uint8_t *input, size_t size) {
    Digest *digest = *find_digest(handle);
    Span data = {input, size};
    if (!digest || !digest->state || !valid(data)) return 0;
    if (call(UPDATE, digest->state, data, (Span){0}, (Span){0}, (Span){0}, (Span){0})) return 1;
    retire(digest);
    return 0;
}

int32_t API(digest_final)(const uint8_t *handle, uint8_t *out, size_t capacity) {
    Digest *digest = *find_digest(handle);
    Span output = {out, capacity};
    if (!digest || !digest->state || capacity != HASH || !valid(output)) return 0;
    bool success = call(FINAL, digest->state, (Span){0}, (Span){0}, (Span){0}, (Span){0}, output);
    retire(digest);
    return success;
}

int32_t API(hmac)(const uint8_t *key, size_t key_size, const uint8_t *input, size_t size,
                  uint8_t *out, size_t capacity) {
    Span secret = {key, key_size}, data = {input, size}, output = {out, capacity};
    return capacity == HASH && valid(secret) && valid(data) && valid(output) &&
        call(HMAC, NULL, secret, data, (Span){0}, (Span){0}, output);
}

int32_t API(hkdf)(const uint8_t *key, size_t key_size, const uint8_t *salt, size_t salt_size,
                  const uint8_t *info, size_t info_size, uint8_t *out, size_t capacity) {
    Span secret = {key, key_size}, extract = {salt, salt_size}, context = {info, info_size};
    Span output = {out, capacity};
    if (capacity != HASH || !valid(output) || !valid(secret) ||
        !valid(extract) || !valid(context)) return 0;
    if (info_size <= INFO_LIMIT && call(HKDF, NULL, secret, extract, context, (Span){0}, output)) return 1;
    wipe(out, capacity);
    return 0;
}

int32_t API(compare)(const uint8_t *left, size_t left_size, const uint8_t *right,
                     size_t right_size, size_t size) {
    if (!valid((Span){left, left_size}) || !valid((Span){right, right_size}) ||
        size > left_size || size > right_size || !scope.env) return 1;
    if (!size) return 0;
    return !call(COMPARE, NULL, (Span){left, size}, (Span){right, size}, (Span){0}, (Span){0}, (Span){0});
}

int32_t API(aes_gcm)(int32_t encrypt, const uint8_t *key, size_t key_size, const uint8_t *nonce,
                     size_t nonce_size, const uint8_t *aad, size_t aad_size, const uint8_t *input,
                     size_t size, uint8_t *out, size_t capacity) {
    Span secret = {key, key_size}, iv = {nonce, nonce_size}, header = {aad, aad_size};
    Span data = {input, size}, output = {out, capacity};
    if (key_size != HASH || nonce_size != NONCE || !valid(secret) || !valid(iv) || !valid(header) ||
        !valid(data) || !valid(output)) return 0;
    if (encrypt == 1) {
        if (size > CHUNK || capacity != size + TAG) return 0;
    } else if (encrypt == 0) {
        if (size < TAG || capacity > CHUNK || capacity != size - TAG) return 0;
    } else {
        return 0;
    }
    if (call(encrypt ? SEAL : OPEN, NULL, secret, iv, header, data, output)) return 1;
    wipe(out, capacity);
    return 0;
}
#endif

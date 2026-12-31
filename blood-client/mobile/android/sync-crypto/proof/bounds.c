#ifdef __ANDROID__
#include "../provider.h"

#include <limits.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>

#define API(name) nanosync_android_sync_crypto_##name

enum { CANARY = 0xa5, SHA = 32, NONCE = 12, TAG = 16, INFO = 32768, CHUNK = 4194304 };

static bool filled(const uint8_t *bytes, size_t size, uint8_t expected) {
    for (size_t index = 0; index < size; ++index) {
        if (bytes[index] != expected) return false;
    }
    return true;
}

static bool digest_and_compare(void) {
    uint8_t bytes[SHA + 2];
    memset(bytes, CANARY, sizeof bytes);
    uint8_t *output = bytes + 1;
    const uint8_t *wraps = (const uint8_t *)(UINTPTR_MAX - 7);
    const uint8_t input[] = {0x11, 0x12, 0x11};
    const uint8_t *other = input + 1;
    uint8_t *digest = API(digest_begin)();
    if (!digest) return false;
    bool malformed_rejected = !API(digest)(NULL, 1, output, SHA) &&
        !API(digest)(wraps, 16, output, SHA) &&
        !API(digest)(input, SIZE_MAX, output, SHA) &&
        !API(digest)(input, sizeof input, NULL, SHA) &&
        !API(digest_final)(digest, output, SHA - 1) &&
        !API(digest_update)(digest, NULL, 1) && filled(bytes, sizeof bytes, CANARY);
    bool pass = malformed_rejected && API(digest_update)(digest, input, sizeof input) &&
        API(digest_final)(digest, output, SHA) &&
        !API(digest_final)(digest, output, SHA) && bytes[0] == CANARY && bytes[SHA + 1] == CANARY;
    API(digest_free)(digest);
    return pass && API(compare)(NULL, 0, NULL, 0, 0) == 0 &&
        API(compare)(input, 2, input, 2, 2) == 0 && API(compare)(input, 2, other, 2, 1) != 0 &&
        API(compare)(input, 2, other + 1, 1, 1) == 0 && API(compare)(input, 2, other, 2, 2) != 0 &&
        API(compare)(input, 1, other, 2, 2) != 0 && API(compare)(input, 2, other, 1, 2) != 0 &&
        API(compare)(input, 2, input, 2, SIZE_MAX) != 0 && API(compare)(NULL, 1, input, 2, 0) != 0;
}

static bool empty_and_limit(void) {
    // Same empty vectors exercised by the iOS native proof.
    static const uint8_t hmac[] = {
        0xb6, 0x13, 0x67, 0x9a, 0x08, 0x14, 0xd9, 0xec, 0x77, 0x2f, 0x95, 0xd7, 0x78, 0xc3, 0x5f, 0xc5,
        0xff, 0x16, 0x97, 0xc4, 0x93, 0x71, 0x56, 0x53, 0xc6, 0xc7, 0x12, 0x14, 0x42, 0x92, 0xc5, 0xad,
    };
    static const uint8_t hkdf[] = {
        0xeb, 0x70, 0xf0, 0x1d, 0xed, 0xe9, 0xaf, 0xaf, 0xa4, 0x49, 0xee, 0xe1, 0xb1, 0x28, 0x65, 0x04,
        0xe1, 0xf6, 0x23, 0x88, 0xb3, 0xf7, 0xdd, 0x4f, 0x95, 0x66, 0x97, 0xb0, 0xe8, 0x28, 0xfe, 0x18,
    };
    uint8_t info[INFO + 1] = {0};
    uint8_t bytes[SHA + 2];
    memset(bytes, CANARY, sizeof bytes);
    uint8_t *output = bytes + 1;
    return !API(hmac)(NULL, 0, NULL, 0, output, SHA - 1) &&
        !API(hmac)(NULL, 1, NULL, 0, output, SHA) &&
        !API(hkdf)(info, 1, NULL, 1, NULL, 0, output, SHA) &&
        !API(hkdf)(info, 1, NULL, 0, info, (size_t)INT_MAX + 1, output, SHA) &&
        filled(bytes, sizeof bytes, CANARY) &&
        !API(hkdf)(info, 1, NULL, 0, info, sizeof info, output, SHA) && filled(output, SHA, 0) &&
        bytes[0] == CANARY && bytes[SHA + 1] == CANARY &&
        API(hmac)(NULL, 0, NULL, 0, output, SHA) && !memcmp(output, hmac, SHA) &&
        API(hkdf)(NULL, 0, NULL, 0, NULL, 0, output, SHA) && !memcmp(output, hkdf, SHA) &&
        API(hkdf)(info, 1, NULL, 0, info, INFO, output, SHA) &&
        bytes[0] == CANARY && bytes[SHA + 1] == CANARY;
}

static bool gcm_rejections(void) {
    uint8_t key[SHA] = {7}, nonce[NONCE] = {0}, input = 0x11, aad = 0x22, wrong = 0x33;
    uint8_t sealed[1 + TAG];
    uint8_t bytes[] = {CANARY, CANARY, CANARY};
    uint8_t *output = bytes + 1;
    if (!API(aes_gcm)(1, key, SHA, nonce, NONCE, &aad, 1, &input, 1, sealed, sizeof sealed) ||
        !API(aes_gcm)(0, key, SHA, nonce, NONCE, &aad, 1, sealed, sizeof sealed, output, 1) ||
        *output != input) return false;
    *output = CANARY;
    if (API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 0, sealed, TAG - 1, output, 0) ||
        API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 0, sealed, sizeof sealed, output, 2) ||
        API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 0, sealed, sizeof sealed, NULL, 1) ||
        API(aes_gcm)(2, key, SHA, nonce, NONCE, NULL, 0, sealed, sizeof sealed, output, 1) ||
        API(aes_gcm)(0, key, SHA - 1, nonce, NONCE, NULL, 0, sealed, sizeof sealed, output, 1) ||
        API(aes_gcm)(0, key, SHA, nonce, NONCE - 1, NULL, 0, sealed, sizeof sealed, output, 1) ||
        API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 1, sealed, sizeof sealed, output, 1) ||
        API(aes_gcm)(0, key, SHA, nonce, NONCE, &aad, (size_t)INT_MAX + 1,
                     sealed, sizeof sealed, output, 1) ||
        !filled(bytes, sizeof bytes, CANARY)) return false;
    if (API(aes_gcm)(0, key, SHA, nonce, NONCE, &wrong, 1, sealed, sizeof sealed, output, 1) ||
        *output != 0 || bytes[0] != CANARY || bytes[2] != CANARY) return false;
    sealed[TAG] ^= 1;
    *output = CANARY;
    return !API(aes_gcm)(0, key, SHA, nonce, NONCE, &aad, 1, sealed, sizeof sealed, output, 1) &&
        *output == 0 && bytes[0] == CANARY && bytes[2] == CANARY;
}

static bool gcm_limit(void) {
    uint8_t key[SHA] = {7}, nonce[NONCE] = {0};
    const size_t oversized = CHUNK + 1, sealed_size = oversized + TAG;
    uint8_t *bytes = malloc(oversized + sealed_size + 2);
    if (!bytes) return false;
    memset(bytes, CANARY, oversized + sealed_size + 2);
    uint8_t *sealed = bytes + oversized + 1;
    bool pass = !API(aes_gcm)(1, key, SHA, nonce, NONCE, NULL, 0, bytes, oversized, sealed, sealed_size) &&
        !API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 0, sealed, sealed_size, bytes, oversized) &&
        filled(bytes, oversized + sealed_size + 2, CANARY) &&
        API(aes_gcm)(1, key, SHA, nonce, NONCE, NULL, 0, bytes, CHUNK, sealed, CHUNK + TAG);
    if (pass) {
        memset(bytes, 0, CHUNK);
        pass = API(aes_gcm)(0, key, SHA, nonce, NONCE, NULL, 0, sealed, CHUNK + TAG, bytes, CHUNK) &&
            filled(bytes, oversized + 1, CANARY) && sealed[CHUNK + TAG] == CANARY;
    }
    free(bytes);
    return pass;
}

int32_t nanosync_android_sync_bounds(int32_t scenario) {
    switch (scenario) {
        case 0: return API(digest_begin)() == NULL && API(compare)(NULL, 0, NULL, 0, 0) != 0;
        case 1: return digest_and_compare();
        case 2: return empty_and_limit();
        case 3: return gcm_rejections();
        case 4: return gcm_limit();
        case 5: return API(digest_begin)() != NULL; // Intentionally abandoned for scope cleanup.
        default: return 0;
    }
}
#endif

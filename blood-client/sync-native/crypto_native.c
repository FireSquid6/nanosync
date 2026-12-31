#include <limits.h>
#include <stdint.h>
#include <openssl/crypto.h>
#include <openssl/evp.h>
#include <openssl/kdf.h>

#ifndef OPENSSL_THREADS
#error "nanosync NativeCrypto requires thread-enabled OpenSSL"
#endif

#define DIGEST_BYTES 32
#define NONCE_BYTES 12
#define TAG_BYTES 16

int32_t nanosync_sha256(const uint8_t *input, size_t length, uint8_t *out, size_t capacity) {
    size_t written = 0;
    return capacity == DIGEST_BYTES &&
        EVP_Q_digest(NULL, "SHA256", NULL, input, length, out, &written) == 1 && written == capacity;
}

EVP_MD_CTX *nanosync_sha256_begin(void) {
    EVP_MD_CTX *context = EVP_MD_CTX_new();
    if (!context) return NULL;
    if (EVP_DigestInit_ex(context, EVP_sha256(), NULL) == 1) return context;
    EVP_MD_CTX_free(context);
    return NULL;
}

int32_t nanosync_sha256_update(EVP_MD_CTX *context, const uint8_t *input, size_t length) {
    return EVP_DigestUpdate(context, input, length);
}

int32_t nanosync_sha256_final(EVP_MD_CTX *context, uint8_t *out, size_t capacity) {
    unsigned int written = 0;
    if (capacity != DIGEST_BYTES) return 0;
    return EVP_DigestFinal_ex(context, out, &written) == 1 && written == capacity;
}

int32_t nanosync_hmac_sha256(const uint8_t *key, size_t key_length,
                            const uint8_t *input, size_t length,
                            uint8_t *out, size_t capacity) {
    size_t written = 0;
    return capacity == DIGEST_BYTES &&
        EVP_Q_mac(NULL, "HMAC", NULL, "SHA256", NULL, key, key_length,
                  input, length, out, capacity, &written) != NULL && written == capacity;
}

int32_t nanosync_hkdf_sha256(const uint8_t *key, size_t key_length,
                            const uint8_t *salt, size_t salt_length,
                            const uint8_t *info, size_t info_length,
                            uint8_t *out, size_t capacity) {
    if (capacity != DIGEST_BYTES) return 0;
    if (key_length > INT_MAX || salt_length > INT_MAX || info_length > INT_MAX) return 0;
    EVP_PKEY_CTX *ctx = EVP_PKEY_CTX_new_id(EVP_PKEY_HKDF, NULL);
    if (!ctx) return 0;
    size_t written = capacity;
    int ok = EVP_PKEY_derive_init(ctx) == 1 &&
        EVP_PKEY_CTX_set_hkdf_md(ctx, EVP_sha256()) == 1 &&
        EVP_PKEY_CTX_set1_hkdf_key(ctx, key, (int)key_length) == 1 &&
        EVP_PKEY_CTX_set1_hkdf_salt(ctx, salt, (int)salt_length) == 1 &&
        EVP_PKEY_CTX_add1_hkdf_info(ctx, info, (int)info_length) == 1 &&
        EVP_PKEY_derive(ctx, out, &written) == 1 && written == capacity;
    EVP_PKEY_CTX_free(ctx);
    if (!ok) OPENSSL_cleanse(out, capacity);
    return ok;
}

int32_t nanosync_aes256_gcm(int32_t encrypt,
                            const uint8_t *key, size_t key_length,
                            const uint8_t *nonce, size_t nonce_length,
                            const uint8_t *aad, size_t aad_length,
                            const uint8_t *input, size_t input_length,
                            uint8_t *out, size_t capacity) {
    if (key_length != DIGEST_BYTES || nonce_length != NONCE_BYTES ||
        aad_length > INT_MAX || input_length > INT_MAX || (encrypt != 0 && encrypt != 1)) return 0;
    if (encrypt && capacity != input_length + TAG_BYTES) return 0;
    if (!encrypt && (input_length < TAG_BYTES || capacity != input_length - TAG_BYTES)) return 0;
    size_t payload_length = encrypt ? input_length : capacity;
    EVP_CIPHER_CTX *ctx = EVP_CIPHER_CTX_new();
    if (!ctx) return 0;
    uint8_t tail[EVP_MAX_BLOCK_LENGTH];
    int written = 0;
    int final_length = 0;
    int ok = EVP_CipherInit_ex(ctx, EVP_aes_256_gcm(), NULL, key, nonce, encrypt) == 1 &&
        (!aad_length || EVP_CipherUpdate(ctx, NULL, &written, aad, (int)aad_length) == 1);
    if (ok && !encrypt) {
        const uint8_t *tag = input + payload_length;
        ok = EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_AEAD_SET_TAG, TAG_BYTES, (void *)tag) == 1;
    }
    if (ok && payload_length) {
        ok = EVP_CipherUpdate(ctx, out, &written, input, (int)payload_length) == 1 &&
            written == (int)payload_length;
    }
    if (ok) ok = EVP_CipherFinal_ex(ctx, tail, &final_length) == 1 && final_length == 0;
    if (ok && encrypt) {
        uint8_t *tag = out + payload_length;
        ok = EVP_CIPHER_CTX_ctrl(ctx, EVP_CTRL_AEAD_GET_TAG, TAG_BYTES, tag) == 1;
    }
    OPENSSL_cleanse(tail, sizeof tail);
    EVP_CIPHER_CTX_free(ctx);
    if (!ok && capacity) OPENSSL_cleanse(out, capacity);
    return ok;
}

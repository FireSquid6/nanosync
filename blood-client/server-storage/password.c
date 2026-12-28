#include <openssl/core_names.h>
#include <openssl/crypto.h>
#include <openssl/kdf.h>
#include <openssl/params.h>
#include <openssl/rand.h>
#include <stdint.h>

int32_t nanosync_server_random(unsigned char *out, uint64_t length) {
    if (length > 1024) return -1;
    return RAND_bytes(out, (int)length) == 1 ? 0 : -1;
}

int32_t nanosync_server_argon2(const unsigned char *password, uint64_t password_length,
    const unsigned char *salt, uint64_t salt_length, uint32_t memory, uint32_t iterations,
    uint32_t lanes, unsigned char *out, uint64_t length) {
    if (password_length < 1 || password_length > 1024 || salt_length < 16 || salt_length > 64 ||
        memory < 1 || memory > 1048576 || iterations < 1 || iterations > 10 ||
        lanes < 1 || lanes > 8 || length < 32 || length > 64) return -1;
    EVP_KDF *algorithm = EVP_KDF_fetch(NULL, "ARGON2ID", NULL);
    if (!algorithm) return -1;
    EVP_KDF_CTX *context = EVP_KDF_CTX_new(algorithm);
    EVP_KDF_free(algorithm);
    if (!context) return -1;
    uint32_t version = 19, threads = 1;
    OSSL_PARAM params[] = {
        OSSL_PARAM_construct_octet_string(OSSL_KDF_PARAM_PASSWORD, (void *)password, password_length),
        OSSL_PARAM_construct_octet_string(OSSL_KDF_PARAM_SALT, (void *)salt, salt_length),
        OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_MEMCOST, &memory),
        OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ITER, &iterations),
        OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_LANES, &lanes),
        OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_ARGON2_VERSION, &version),
        OSSL_PARAM_construct_uint32(OSSL_KDF_PARAM_THREADS, &threads),
        OSSL_PARAM_construct_end()
    };
    int result = EVP_KDF_derive(context, out, length, params);
    EVP_KDF_CTX_free(context);
    if (result != 1) OPENSSL_cleanse(out, length);
    return result == 1 ? 0 : -1;
}

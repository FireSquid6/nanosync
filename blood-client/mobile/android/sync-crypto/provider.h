#ifndef NANOSYNC_ANDROID_SYNC_CRYPTO_H
#define NANOSYNC_ANDROID_SYNC_CRYPTO_H
#include <stddef.h>
#include <stdint.h>

int32_t nanosync_android_sync_crypto_enter(const uint8_t *env, const uint8_t *type);
int32_t nanosync_android_sync_crypto_leave(void);
int32_t nanosync_android_sync_crypto_digest(const uint8_t *, size_t, uint8_t *, size_t);
uint8_t *nanosync_android_sync_crypto_digest_begin(void);
int32_t nanosync_android_sync_crypto_digest_update(const uint8_t *, const uint8_t *, size_t);
int32_t nanosync_android_sync_crypto_digest_final(const uint8_t *, uint8_t *, size_t);
void nanosync_android_sync_crypto_digest_free(const uint8_t *);
int32_t nanosync_android_sync_crypto_hmac(const uint8_t *, size_t, const uint8_t *, size_t,
                                         uint8_t *, size_t);
int32_t nanosync_android_sync_crypto_hkdf(const uint8_t *, size_t, const uint8_t *, size_t,
                                         const uint8_t *, size_t, uint8_t *, size_t);
int32_t nanosync_android_sync_crypto_compare(const uint8_t *, size_t, const uint8_t *, size_t, size_t);
int32_t nanosync_android_sync_crypto_aes_gcm(int32_t, const uint8_t *, size_t, const uint8_t *, size_t,
                                            const uint8_t *, size_t, const uint8_t *, size_t,
                                            uint8_t *, size_t);
#endif

#ifndef NANOSYNC_IOS_RECOVERY_H
#define NANOSYNC_IOS_RECOVERY_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

enum {
    NANOSYNC_RECOVERY_DISPLAY_SIZE = 70,
    NANOSYNC_RECOVERY_VAULT_SIZE = 36,
    NANOSYNC_RECOVERY_MASTER_SIZE = 32,
    NANOSYNC_RECOVERY_WRAP_LIMIT = 8388608,
    NANOSYNC_RECOVERY_UNLOCKED = 1,
    NANOSYNC_RECOVERY_REJECTED = 0,
    NANOSYNC_RECOVERY_TRAPPED = -1,
};

// Inputs are immutable UTF-8 byte ranges, with no terminators or normalization.
// The output must be a writable, disjoint 32-byte range. It is unchanged unless
// authentication succeeds and Blood returns without a trap. The caller owns
// all buffers and must securely erase the recovery display and unlocked key.
int32_t nanosync_ios_recovery_unlock(const uint8_t *display, size_t display_len,
                                    const uint8_t *wrap, size_t wrap_len,
                                    const uint8_t *vault, size_t vault_len,
                                    uint8_t *output, size_t output_len);

#ifdef __cplusplus
}
#endif
#endif

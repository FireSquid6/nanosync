#include "recovery.h"
#include "recovery_internal.h"
#include "../../recovery/publication.h"

#include <string.h>

static bool valid_range(const void *ptr, size_t len) {
    return ptr != NULL && len <= UINTPTR_MAX - (uintptr_t)ptr;
}

static bool overlaps(const void *input, size_t len, const void *output) {
    uintptr_t start = (uintptr_t)input;
    uintptr_t dest = (uintptr_t)output;
    return start < dest + NANOSYNC_RECOVERY_MASTER_SIZE && dest < start + len;
}

static int32_t copy_master(void *output, const uint8_t *staged, size_t size) {
    memcpy(output, staged, size);
    return NANOSYNC_RECOVERY_UNLOCKED;
}

int32_t nanosync_ios_recovery_unlock(const uint8_t *display, size_t display_len,
                                    const uint8_t *wrap, size_t wrap_len,
                                    const uint8_t *vault, size_t vault_len,
                                    uint8_t *output, size_t output_len) {
    if (display_len != NANOSYNC_RECOVERY_DISPLAY_SIZE ||
        !wrap_len || wrap_len > NANOSYNC_RECOVERY_WRAP_LIMIT ||
        vault_len != NANOSYNC_RECOVERY_VAULT_SIZE ||
        output_len != NANOSYNC_RECOVERY_MASTER_SIZE ||
        !valid_range(display, display_len) || !valid_range(wrap, wrap_len) ||
        !valid_range(vault, vault_len) || !valid_range(output, output_len) ||
        overlaps(display, display_len, output) || overlaps(wrap, wrap_len, output) ||
        overlaps(vault, vault_len, output)) {
        return NANOSYNC_RECOVERY_REJECTED;
    }

    return recovery_stage_and_publish(display, display_len, wrap, wrap_len, vault, vault_len,
                                      nanosync_mobile_recovery_stage, copy_master, output);
}

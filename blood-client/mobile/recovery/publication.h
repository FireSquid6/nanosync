#ifndef NANOSYNC_RECOVERY_PUBLICATION_H
#define NANOSYNC_RECOVERY_PUBLICATION_H

#include "../ios/recovery/recovery.h"

int32_t nanosync_recovery_blood_last_trap_code(void);
void nanosync_recovery_blood_thread_leave(void);

typedef int32_t RecoveryStage(const uint8_t *, size_t, const uint8_t *, size_t,
                              const uint8_t *, size_t, uint8_t *, size_t);
typedef int32_t RecoveryPublish(void *context, const uint8_t *bytes, size_t size);

static inline void recovery_wipe(void *bytes, size_t size) {
    volatile uint8_t *cursor = bytes;
    while (size-- != 0) *cursor++ = 0;
}

static inline int32_t recovery_stage_and_publish(
    const uint8_t *display, size_t display_size, const uint8_t *wrap, size_t wrap_size,
    const uint8_t *vault, size_t vault_size, RecoveryStage *stage,
    RecoveryPublish *publish, void *context
) {
    uint8_t staged[NANOSYNC_RECOVERY_MASTER_SIZE] = {0};
    int32_t result = stage(display, display_size, wrap, wrap_size,
                           vault, vault_size, staged, sizeof staged);
    if (nanosync_recovery_blood_last_trap_code() != 0) {
        result = NANOSYNC_RECOVERY_TRAPPED;
    } else if (result == NANOSYNC_RECOVERY_UNLOCKED) {
        result = publish(context, staged, sizeof staged);
    }
    recovery_wipe(staged, sizeof staged);
    nanosync_recovery_blood_thread_leave();
    return result;
}

#endif

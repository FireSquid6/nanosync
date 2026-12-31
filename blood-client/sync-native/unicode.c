#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <unicase.h>
#include <uninorm.h>

int32_t nanosync_unicode_name_key(const uint8_t *name, size_t length,
                                 uint8_t *output, size_t capacity) {
    if (!length || length > 255 || capacity > INT32_MAX) return -1;

    size_t normalized_length = 0;
    uint8_t *normalized = u8_normalize(UNINORM_NFC, name, length, NULL, &normalized_length);
    if (!normalized) return -1;
    int canonical = normalized_length == length && memcmp(normalized, name, length) == 0;
    free(normalized);
    if (!canonical) return -1;

    size_t lower_length = capacity;
    uint8_t *lower = u8_tolower(name, length, NULL, NULL, output, &lower_length);
    if (!lower) return -1;
    if (lower != output) {
        free(lower);
        return -1;
    }
    return lower_length <= capacity ? (int32_t)lower_length : -1;
}

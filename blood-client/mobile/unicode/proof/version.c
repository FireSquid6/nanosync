#include <stdint.h>
#include <unistring/version.h>

enum { PINNED_LIBUNISTRING = 0x010402, PINNED_UNICODE = 0x1100 };

int32_t nanosync_unicode_proof_pinned_version(void) {
    return _libunistring_version == PINNED_LIBUNISTRING && _libunistring_unicode_version == PINNED_UNICODE;
}

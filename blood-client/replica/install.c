#define _GNU_SOURCE
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <unistd.h>

int32_t nanosync_install_link(int32_t source_dir, const char *source,
                              int32_t destination_dir, const char *destination) {
    if (linkat(source_dir, source, destination_dir, destination, 0) == 0) return 0;
    return errno;
}

int32_t nanosync_install_rename(int32_t source_dir, const char *source,
                               int32_t destination_dir, const char *destination, int32_t exchange) {
#if defined(__linux__)
    unsigned int flags = exchange ? RENAME_EXCHANGE : RENAME_NOREPLACE;
    if (renameat2(source_dir, source, destination_dir, destination, flags) == 0) return 0;
    return errno;
#else
    return ENOTSUP;
#endif
}

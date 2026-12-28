#define _GNU_SOURCE
#define _DARWIN_C_SOURCE
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <unistd.h>

#if defined(__ANDROID__)
#include <sys/syscall.h>
#endif

int32_t nanosync_install_link(int32_t source_dir, const char *source,
                              int32_t destination_dir, const char *destination) {
    if (linkat(source_dir, source, destination_dir, destination, 0) == 0) return 0;
    return errno;
}

int32_t nanosync_install_rename(int32_t source_dir, const char *source,
                               int32_t destination_dir, const char *destination, int32_t exchange) {
#if defined(__APPLE__)
    unsigned int flags = exchange ? RENAME_SWAP : RENAME_EXCL;
    if (renameatx_np(source_dir, source, destination_dir, destination, flags) == 0) return 0;
    return errno;
#elif defined(__ANDROID__)
    // Bionic's renameat2 wrapper is only available from API 30.
#ifdef SYS_renameat2
    unsigned int flags = exchange ? RENAME_EXCHANGE : RENAME_NOREPLACE;
    if (syscall(SYS_renameat2, source_dir, source, destination_dir, destination, flags) == 0) return 0;
    return errno;
#else
    return ENOSYS;
#endif
#elif defined(__linux__)
    unsigned int flags = exchange ? RENAME_EXCHANGE : RENAME_NOREPLACE;
    if (renameat2(source_dir, source, destination_dir, destination, flags) == 0) return 0;
    return errno;
#else
    return ENOTSUP;
#endif
}

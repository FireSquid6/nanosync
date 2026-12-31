#define _GNU_SOURCE
#define _DARWIN_C_SOURCE
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

#if defined(__linux__)
#include <fcntl.h>
#include <sys/syscall.h>
#endif

int32_t nanosync_hydration_uses_rename(void) {
#if defined(__ANDROID__)
    return 1;
#else
    return 0;
#endif
}

int64_t nanosync_install_birth_ns(int32_t fd) {
#if defined(__APPLE__)
    struct stat info;
    if (fstat(fd, &info) != 0) return -errno;
    int64_t seconds = info.st_birthtimespec.tv_sec;
    int64_t nanos = info.st_birthtimespec.tv_nsec;
#elif defined(SYS_statx)
    struct statx info;
    if (syscall(SYS_statx, fd, "", AT_EMPTY_PATH, STATX_BTIME, &info) != 0) return -errno;
    if (!(info.stx_mask & STATX_BTIME)) return -ENOTSUP;
    int64_t seconds = info.stx_btime.tv_sec;
    int64_t nanos = info.stx_btime.tv_nsec;
#else
    return -ENOTSUP;
#endif
#if defined(__APPLE__) || defined(SYS_statx)
    if (seconds <= 0 || seconds > (INT64_MAX - nanos) / 1000000000) return -EOVERFLOW;
    return seconds * 1000000000 + nanos;
#endif
}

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

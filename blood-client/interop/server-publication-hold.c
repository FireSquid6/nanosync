#define _GNU_SOURCE
#include <dlfcn.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

// Test-only ABI: fd 3 fixed barriers, fd 4 private scope, fd 5 keepalive then held-open pipe.
static int directory_path(int descriptor, char *path) {
    char source[64];
    snprintf(source, sizeof(source), "/proc/self/fd/%d", descriptor);
    ssize_t length = readlink(source, path, PATH_MAX - 1);
    if (length < 0 || length >= PATH_MAX - 1) return 0;
    path[length] = 0;
    return 1;
}

static int owned_stage(const char *name) {
    char prefix[32];
    snprintf(prefix, sizeof(prefix), "%d-", getpid());
    size_t length = strlen(prefix);
    if (strncmp(name, prefix, length) || strlen(name + length) != 36) return 0;
    const char *uuid = name + length;
    for (size_t index = 0; index < 36; index++) {
        int separator = index == 8 || index == 13 || index == 18 || index == 23;
        if (separator ? uuid[index] != '-' : !strchr("0123456789abcdef", uuid[index])) return 0;
    }
    return 1;
}

int linkat(int source, const char *name, int target, const char *leaf, int flags) {
    int (*real_linkat)(int, const char *, int, const char *, int) = dlsym(RTLD_NEXT, "linkat");
    if (!real_linkat) _exit(120);
    int result = real_linkat(source, name, target, leaf, flags);
    int saved_errno = errno;
    if (result || flags || !owned_stage(name)) { errno = saved_errno; return result; }

    char scope[2 * PATH_MAX + 2], staged[PATH_MAX], parent[PATH_MAX], destination[PATH_MAX];
    ssize_t length = pread(4, scope, sizeof(scope) - 1, 0);
    if (length <= 0 || length >= (ssize_t)sizeof(scope) - 1) { errno = saved_errno; return result; }
    scope[length] = 0;
    char *split = strchr(scope, '\n');
    if (!split) { errno = saved_errno; return result; }
    *split++ = 0;
    if (!directory_path(source, staged) || !directory_path(target, parent) ||
        snprintf(destination, sizeof(destination), "%s/%s", parent, leaf) >= PATH_MAX ||
        strcmp(scope, staged) || strcmp(split, destination)) { errno = saved_errno; return result; }

    struct stat before, after;
    if (fstatat(source, name, &before, AT_SYMLINK_NOFOLLOW) ||
        fstatat(target, leaf, &after, AT_SYMLINK_NOFOLLOW) || !S_ISREG(before.st_mode) ||
        before.st_uid != geteuid() || (before.st_mode & 07777) != 0600 || before.st_nlink != 2 ||
        before.st_dev != after.st_dev || before.st_ino != after.st_ino) _exit(121);
    if (write(3, "POST_LINK\n", 10) != 10) _exit(122);
    const char expected[] = "KEEPALIVE\n";
    for (size_t index = 0; index < sizeof(expected) - 1; index++) {
        char byte;
        ssize_t count;
        do { count = read(5, &byte, 1); } while (count < 0 && errno == EINTR);
        if (count != 1 || byte != expected[index]) _exit(124);
    }
    if (write(3, "HELD\n", 5) != 5) _exit(125);
    char release;
    while (read(5, &release, 1) < 0 && errno == EINTR) {}
    // Never return to native unlink/catalog commit, even on accidental pipe release.
    _exit(123);
}

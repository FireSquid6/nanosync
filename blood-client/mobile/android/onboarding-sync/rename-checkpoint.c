#define nanosync_install_rename real_install_rename
#include "proof-install.c"
#undef nanosync_install_rename

#include <inttypes.h>
#include <string.h>

static _Thread_local int hold_phase;
static _Thread_local int hold_root;
static _Thread_local int hold_journal;

void nanosync_android_set_hydration_hold(int32_t phase, int32_t root, int32_t journal) {
    hold_phase = phase;
    hold_root = root;
    hold_journal = journal;
}

static int same_directory(int left, int right) {
    struct stat first, second;
    return fstat(left, &first) == 0 && fstat(right, &second) == 0 &&
        first.st_dev == second.st_dev && first.st_ino == second.st_ino;
}

static int park_rename(int directory, const char *name) {
    int input = openat(directory, name, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
    if (input < 0) return errno;
    int64_t birth = nanosync_install_birth_ns(input);
    if (close(input) != 0 || birth <= 0) return EIO;
    int marker = openat(hold_journal, ".rename-held", O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC,
                        0600);
    if (marker < 0) return errno;
    int written = dprintf(marker, "%d %d %" PRId64 "\n", getpid(), hold_phase, birth);
    if (close(marker) != 0 || written <= 0) return EIO;
    // Only Activity Manager releases this boundary, by terminating the process.
    for (;;) pause();
}

int32_t nanosync_install_rename(int32_t source_dir, const char *source,
                               int32_t destination_dir, const char *destination, int32_t exchange) {
    const char *stage = ".nanosync-hydrate-b79273ca-9ae9-4b6d-9efc-1366d1d31274";
    if (!hold_phase || exchange || strcmp(source, stage) || strcmp(destination, "Étage.bin") ||
        !same_directory(hold_root, source_dir) || !same_directory(hold_root, destination_dir)) {
        return real_install_rename(source_dir, source, destination_dir, destination, exchange);
    }
    if (hold_phase == 7) return park_rename(source_dir, source);
    int result = real_install_rename(source_dir, source, destination_dir, destination, exchange);
    return result != 0 ? result : park_rename(destination_dir, destination);
}

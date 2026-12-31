#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <sys/stat.h>
#include <unistd.h>

static _Thread_local int stage = -1;

void nanosync_android_live_set_checkpoint_stage(int fd) {
    stage = fd;
}

static int record(int fd, const void *bytes, size_t remaining) {
    const uint8_t *cursor = bytes;
    while (remaining) {
        ssize_t count = write(fd, cursor, remaining);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return -1;
        cursor += count;
        remaining -= (size_t)count;
    }
    return 0;
}

void nanosync_android_live_advance_checkpoint(const uint8_t *payload, size_t size, uint8_t phase) {
    if (stage < 0 || (phase != 3 && phase != 4 && phase != 8 && phase != 9) ||
        size == 0 || size > 8192) _exit(98);
    const char *name = (phase == 3 || phase == 8) ? ".advance-frozen" : ".advance-replay";
    const char *pending = ".advance-recording";
    struct stat prior;
    if (fstatat(stage, name, &prior, AT_SYMLINK_NOFOLLOW) == 0 || errno != ENOENT) _exit(98);
    int fd = openat(stage, pending, O_WRONLY | O_NOFOLLOW | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    char header[32];
    int length = snprintf(header, sizeof header, "%d\n", getpid());
    // The typed advance payload contains no auth headers or vault keys.
    if (fd < 0 || length <= 0 || (size_t)length >= sizeof header ||
        record(fd, header, (size_t)length) || record(fd, payload, size) ||
        fsync(fd) || close(fd) || fsync(stage) || renameat(stage, pending, stage, name)) _exit(98);
    // The host force-stops the test package while the reply is still held here.
    if (phase == 8) {
        for (;;) pause();
    }
    if (phase == 3) {
        kill(getpid(), SIGKILL);
        _exit(99);
    }
}

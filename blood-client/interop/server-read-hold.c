#define _GNU_SOURCE
#include <assert.h>
#include <dlfcn.h>
#include <errno.h>
#include <poll.h>
#include <signal.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

// Freeze only maintenance wall time so CI pauses cannot trigger another catalog scan.
// Monotonic transport deadlines and the real signal path are unchanged.
int clock_gettime(clockid_t clock, struct timespec *out) {
    int (*clock_real)(clockid_t, struct timespec *) = dlsym(RTLD_NEXT, "clock_gettime");
    assert(clock_real);
    static struct timespec wall;
    static int captured;
    if (clock != CLOCK_REALTIME) return clock_real(clock, out);
    if (!captured) {
        if (clock_real(clock, &wall)) return -1;
        captured = 1;
    }
    *out = wall;
    return 0;
}

// Fixture only: hold one completed real object read, not the underlying storage syscall.
ssize_t read(int fd, void *buffer, size_t size) {
    ssize_t (*read_real)(int, void *, size_t) = dlsym(RTLD_NEXT, "read");
    assert(read_real);
    ssize_t result = read_real(fd, buffer, size);
    int saved = errno;
    struct stat info;
    if (size == 65536 && result > 0 && !fstat(fd, &info) && S_ISREG(info.st_mode) &&
        info.st_size > 8388608) {
        static int held;
        assert(!held); // Cancellation must not attempt another verification read.
        struct pollfd control = { .fd = 4, .events = POLLIN };
        if (poll(&control, 1, 0) == 1 && (control.revents & POLLIN)) {
            char command;
            assert(read_real(4, &command, 1) == 1 && command == 'A');
            held = 1;
            sigset_t blocked, previous, wait_mask;
            sigemptyset(&blocked);
            sigaddset(&blocked, SIGTERM);
            assert(sigprocmask(SIG_BLOCK, &blocked, &previous) == 0);
            struct sigaction action;
            assert(sigaction(SIGTERM, NULL, &action) == 0);
            assert(action.sa_handler != SIG_DFL && action.sa_handler != SIG_IGN);
            assert(write(3, "H", 1) == 1);
            // Only SIGTERM can return from this wait, through the normal installed handler.
            sigfillset(&wait_mask);
            sigdelset(&wait_mask, SIGTERM);
            assert(sigsuspend(&wait_mask) == -1 && errno == EINTR);
            assert(write(3, "S", 1) == 1); // Handler returned; this is not handler I/O.
            ssize_t received;
            do { received = read_real(4, &command, 1); } while (received < 0 && errno == EINTR);
            assert(received == 1 && command == 'R');
            assert(sigprocmask(SIG_SETMASK, &previous, NULL) == 0);
        }
    }
    errno = saved;
    return result;
}

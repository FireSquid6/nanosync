#define _POSIX_C_SOURCE 200809L
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <unistd.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <time.h>

static volatile sig_atomic_t stopping;
static int stop_pipe[2] = { -1, -1 };

static void stop(int sig) {
    (void)sig;
    int saved = errno;
    stopping = 1;
    if (stop_pipe[1] >= 0) { char byte = 1; (void)write(stop_pipe[1], &byte, 1); }
    errno = saved;
}

int32_t nanosync_foreground_signals(void) {
    if (pipe2(stop_pipe, O_CLOEXEC | O_NONBLOCK) < 0) return errno;
    stopping = 0;
    struct sigaction action = { .sa_handler = stop, .sa_flags = SA_RESTART };
    if (sigemptyset(&action.sa_mask) < 0 || sigaction(SIGTERM, &action, NULL) < 0 ||
        sigaction(SIGINT, &action, NULL) < 0) {
        int saved = errno;
        close(stop_pipe[0]);
        close(stop_pipe[1]);
        stop_pipe[0] = stop_pipe[1] = -1;
        return saved;
    }
    return 0;
}

int32_t nanosync_foreground_wait(int32_t listener) {
    if (stopping) return 2;
    struct pollfd events[2] = {
        { .fd = listener, .events = POLLIN },
        { .fd = stop_pipe[0], .events = POLLIN },
    };
    int ready = poll(events, 2, 1000);
    if (stopping) return 2;
    if (ready < 0) return errno == EINTR ? 0 : -errno;
    if (events[0].revents & POLLIN) return 1;
    return ready == 0 ? 0 : -EIO;
}

int32_t nanosync_foreground_stopping(void) { return stopping != 0; }
int32_t nanosync_foreground_cancel_fd(void) { return stop_pipe[0]; }
void nanosync_foreground_finish(void) {
    for (int index = 0; index < 2; index++) {
        if (stop_pipe[index] >= 0) close(stop_pipe[index]);
        stop_pipe[index] = -1;
    }
}

int32_t nanosync_foreground_pause(uint32_t ms) {
    if (stopping) return 1;
    struct pollfd event = { .fd = stop_pipe[0], .events = POLLIN };
    if (poll(&event, 1, (int)ms) < 0 && errno != EINTR) return -errno;
    return stopping != 0;
}

uint64_t nanosync_foreground_now(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_REALTIME, &now) < 0 || now.tv_sec < 0) return UINT64_MAX;
    return (uint64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

int32_t nanosync_foreground_timestamp(char *out, uint64_t size) {
    time_t seconds = time(NULL);
    struct tm utc;
    if (!gmtime_r(&seconds, &utc)) return 0;
    return strftime(out, size, "%Y-%m-%dT%H:%M:%S.000Z", &utc) == 24;
}

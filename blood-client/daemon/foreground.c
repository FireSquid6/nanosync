#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <time.h>

static volatile sig_atomic_t stopping;

static void stop(int sig) {
    (void)sig;
    stopping = 1;
}

int32_t nanosync_foreground_signals(void) {
    struct sigaction action = { .sa_handler = stop };
    if (sigemptyset(&action.sa_mask) < 0 || sigaction(SIGTERM, &action, NULL) < 0 ||
        sigaction(SIGINT, &action, NULL) < 0) return errno;
    return 0;
}

int32_t nanosync_foreground_wait(int32_t listener) {
    if (stopping) return 2;
    struct pollfd event = { .fd = listener, .events = POLLIN };
    int ready = poll(&event, 1, 1000);
    if (stopping) return 2;
    if (ready < 0) return errno == EINTR ? 0 : -errno;
    if (event.revents & POLLIN) return 1;
    return ready == 0 ? 0 : -EIO;
}

int32_t nanosync_foreground_stopping(void) { return stopping != 0; }

int32_t nanosync_foreground_pause(uint32_t ms) {
    if (stopping) return 1;
    if (poll(NULL, 0, (int)ms) < 0 && errno != EINTR) return -errno;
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

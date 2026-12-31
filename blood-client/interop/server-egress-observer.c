#define _GNU_SOURCE
#include <assert.h>
#include <dlfcn.h>
#include <errno.h>
#include <poll.h>
#include <string.h>
#include <stdlib.h>
#include <sys/socket.h>
#include <unistd.h>

// Observer only: call the real functions with unchanged arguments and return their exact results.
static int file_socket = -1, reported, pending_poll, armed;
static size_t header_left, body_sent, body_length;
ssize_t send(int fd, const void *buffer, size_t size, int flags) {
    ssize_t (*write_socket)(int, const void *, size_t, int) = dlsym(RTLD_NEXT, "send");
    assert(write_socket);
    ssize_t result = write_socket(fd, buffer, size, flags);
    int saved = errno;
    if (file_socket < 0 && result > 0 && size >= 8 &&
        !memcmp(buffer, "HTTP/1.1", 8) && memmem(buffer, size, "Accept-Ranges: bytes\r\n", 22)) {
        file_socket = fd;
        header_left = size;
        const char *length = memmem(buffer, size, "Content-Length: ", 16);
        assert(length);
        char *end;
        body_length = strtoull(length + 16, &end, 10);
        assert(end > length + 16 && *end == '\r' && body_length > 0);
    }
    if (reported >= 1 && reported <= 2 && pending_poll && fd != file_socket && result > 0 && size >= 8 &&
        !memcmp(buffer, "HTTP/1.1", 8) && body_sent < body_length) {
        reported++;
        assert(write(3, "P", 1) == 1);
    }
    if (reported == 3 && pending_poll && fd != file_socket && result > 0 &&
        (size_t)result == size && size >= 23 && !memcmp(buffer, "HTTP/1.1 200 Response\r\n", 23) &&
        memmem(buffer, size, "Content-Type: text/html; charset=utf-8\r\n", 40) &&
        memmem(buffer, size, "Content-Length: 468\r\n", 21) &&
        memmem(buffer, size, "\r\n\r\n", 4) && !header_left && body_sent < body_length) {
        reported++;
        assert(write(3, "I", 1) == 1);
    }
    if (fd == file_socket && result > 0) {
        size_t written = (size_t)result;
        size_t header = written < header_left ? written : header_left;
        header_left -= header;
        body_sent += written - header;
    }
    errno = saved;
    return result;
}

static void observe_poll(struct pollfd *fds, nfds_t count, int result) {
    // Ignore ordinary writers' separate one-socket readiness waits.
    if (count != 4) return;
    pending_poll = 0;
    for (nfds_t index = 0; result >= 0 && index < count; index++) {
        if (fds[index].fd == file_socket && (fds[index].events & POLLOUT)) pending_poll = 1;
        if (!armed || reported || !body_sent) continue;
        if (fds[index].fd != file_socket || !(fds[index].events & POLLOUT) ||
            fds[index].revents != 0) continue;
        reported = 1;
        assert(write(3, "B", 1) == 1);
    }
}

static void arm_observer(void) {
    if (armed) return;
    int saved = errno;
    int (*wait_control)(struct pollfd *, nfds_t, int) = dlsym(RTLD_NEXT, "poll");
    assert(wait_control);
    struct pollfd control = { .fd = 4, .events = POLLIN };
    if (wait_control(&control, 1, 0) == 1 && (control.revents & POLLIN)) {
        char command;
        assert(read(4, &command, 1) == 1 && command == 'A');
        armed = 1;
    }
    errno = saved;
}

int poll(struct pollfd *fds, nfds_t count, int timeout) {
    int (*wait_sockets)(struct pollfd *, nfds_t, int) = dlsym(RTLD_NEXT, "poll");
    assert(wait_sockets);
    arm_observer();
    int result = wait_sockets(fds, count, timeout);
    int saved = errno;
    observe_poll(fds, count, result);
    errno = saved;
    return result;
}

// The pinned fortified ELF calls this ABI directly, bypassing the public poll symbol.
int __poll_chk(struct pollfd *fds, nfds_t count, int timeout, size_t capacity) {
    int (*wait_checked)(struct pollfd *, nfds_t, int, size_t) = dlsym(RTLD_NEXT, "__poll_chk");
    assert(wait_checked);
    arm_observer();
    int result = wait_checked(fds, count, timeout, capacity);
    int saved = errno;
    observe_poll(fds, count, result);
    errno = saved;
    return result;
}

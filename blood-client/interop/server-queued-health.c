#define _GNU_SOURCE
#include <assert.h>
#include <dlfcn.h>
#include <errno.h>
#include <poll.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

// Test-only barrier: hold file socket readiness after its real header send, not its owner thread.
static int held = -1, released;
ssize_t send(int fd, const void *buffer, size_t size, int flags) {
    ssize_t (*write_socket)(int, const void *, size_t, int) = dlsym(RTLD_NEXT, "send");
    assert(write_socket);
    assert(held < 0 || released || fd != held);
    ssize_t result = write_socket(fd, buffer, size, flags);
    int saved = errno;
    if (!released && held < 0 && result > 0 && size >= 8 &&
        !memcmp(buffer, "HTTP/1.1", 8) && memmem(buffer, size, "Accept-Ranges: bytes\r\n", 22)) {
        held = fd;
        assert(write(3, "H", 1) == 1);
    }
    errno = saved;
    return result;
}
static int guarded_poll(struct pollfd *fds, nfds_t count, int timeout) {
    int (*wait_sockets)(struct pollfd *, nfds_t, int) = dlsym(RTLD_NEXT, "poll");
    assert(wait_sockets);
    if (held < 0 || released) return wait_sockets(fds, count, timeout);
    assert(count <= 4);
    struct pollfd guarded[5];
    memcpy(guarded, fds, count * sizeof(*fds));
    int found = 0;
    for (nfds_t index = 0; index < count; index++) {
        if (guarded[index].fd != held) continue;
        guarded[index].fd = -1;
        found = 1;
    }
    if (!found) return wait_sockets(fds, count, timeout);
    guarded[count] = (struct pollfd){ .fd = 4, .events = POLLIN };
    int result = wait_sockets(guarded, count + 1, timeout);
    int saved = errno;
    if (result > 0 && guarded[count].revents) {
        char release;
        assert(read(4, &release, 1) == 1 && release == 'R');
        released = 1;
        result--;
    }
    for (nfds_t index = 0; index < count; index++) fds[index].revents = guarded[index].revents;
    errno = saved;
    return result;
}
int poll(struct pollfd *fds, nfds_t count, int timeout) {
    return guarded_poll(fds, count, timeout);
}
// The pinned fortified preview calls this ABI rather than poll.
int __poll_chk(struct pollfd *fds, nfds_t count, int timeout, size_t capacity) {
    assert(count <= capacity / sizeof(*fds));
    return guarded_poll(fds, count, timeout);
}

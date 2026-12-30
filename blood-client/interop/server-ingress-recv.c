#define _GNU_SOURCE
#include <assert.h>
#include <dlfcn.h>
#include <errno.h>
#include <stdint.h>
#include <stdlib.h>
#include <sys/socket.h>
#include <unistd.h>

// Fixture-only synchronization: notify after actual native recv, never alter bytes or results.
ssize_t recv(int fd, void *buffer, size_t length, int flags) {
    ssize_t (*receive)(int, void *, size_t, int) = dlsym(RTLD_NEXT, "recv");
    assert(receive);
    ssize_t result = receive(fd, buffer, length, flags);
    int saved = errno;
    if (result > 0) {
        const char *target = getenv("NS_TEST_RECV_FD");
        assert(target);
        uint64_t count = (uint64_t)result;
        assert(write(atoi(target), &count, sizeof(count)) == sizeof(count));
    }
    errno = saved;
    return result;
}

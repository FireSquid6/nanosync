#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include "../server-storage/transport.c"
#include "../server-storage/assets.c"

static int peer(int listener) {
    struct sockaddr_in address;
    socklen_t length = sizeof(address);
    assert(!getsockname(listener, (struct sockaddr *)&address, &length));
    int fd = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(fd >= 0);
    assert(!connect(fd, (struct sockaddr *)&address, length));
    return fd;
}
static void put(int fd, const char *text) {
    size_t length = strlen(text);
    assert(send(fd, text, length, MSG_NOSIGNAL) == (ssize_t)length);
}
static void *next(struct ingress *owner, int64_t *out) {
    void *result;
    do { result = nanosync_server_ingress_next(owner, out, 2); } while (out[0] == -EAGAIN);
    return result;
}
static unsigned pending(struct ingress *owner) {
    unsigned count = 0;
    for (unsigned index = 0; index < RECEIVE_SLOTS; index++) count += owner->slots[index].conn != NULL;
    return count;
}
int main(void) {
    int64_t packed = nanosync_server_listen(0);
    assert(packed >= 0);
    int listener = packed >> 16;
    struct ingress *owner = nanosync_server_ingress_open(listener);
    assert(owner);
    const char *fragment = "GET /v1/health HTTP/1.1\r\nHost: localhost\r\n";
    const char *full = "GET /v1/health HTTP/1.1\r\nHost: localhost\r\n\r\n";
    int first = peer(listener);
    put(first, fragment);
    int second = peer(listener);
    put(second, full);
    int64_t out[2];
    struct server_connection *done = next(owner, out);
    assert(done && out[0] == done->fd && out[1] == 0);
    assert(pending(owner) == 1);
    struct receive_slot *held = owner->slots[0].conn ? &owner->slots[0] : &owner->slots[1];
    // The first peer was accepted AND parsed before the second terminal handoff.
    assert(held->parse.total > 0 && held->parse.total <= strlen(fragment));
    assert(held->parse.parser.data == held->conn);
    assert(held->parse.parser.settings == &held->parse.settings);
    assert(!held->conn->body && !held->conn->body_capacity && !held->conn->body_length);
    assert(!done->body && !done->body_capacity && !done->body_length);
    int held_fd = held->conn->fd;
    int64_t admitted_deadline = held->deadline;
    assert(fcntl(held_fd, F_GETFL) & O_NONBLOCK);
    assert(fcntl(held_fd, F_GETFD) & FD_CLOEXEC);
    assert(!strcmp(done->fields[PATH], "/v1/health"));
    nanosync_server_connection_close(done);
    assert(fcntl((int)out[0], F_GETFD) >= 0); // Accumulator close never closes transferred fd.
    close((int)out[0]);
    close(second);

    // Housekeeping yield preserves the slot, parser pointers and absolute receive deadline.
    owner->tick = monotonic_ms();
    assert(!nanosync_server_ingress_next(owner, out, 2) && out[0] == -EAGAIN);
    assert(held->deadline == admitted_deadline && held->conn->fd == held_fd);
    put(first, "\r\n");
    done = next(owner, out);
    assert(done && out[0] == held_fd && pending(owner) == 0);
    assert(!strcmp(done->fields[PATH], "/v1/health"));
    nanosync_server_connection_close(done);
    close((int)out[0]);
    close(first);

    // Ordinary incomplete EOF uses the existing malformed classification, transfers once.
    first = peer(listener);
    put(first, fragment);
    assert(!shutdown(first, SHUT_WR));
    assert(!next(owner, out) && out[0] >= 0 && out[1] == 0 && pending(owner) == 0);
    close((int)out[0]);
    close(first);

    nanosync_server_ingress_close(owner);
    enum { EXPIRE, STOP, CLOSE_PENDING, FAIL_LISTENER };
    for (unsigned disposition = EXPIRE; disposition <= FAIL_LISTENER; disposition++) {
        owner = nanosync_server_ingress_open(listener);
        assert(owner);
        first = peer(listener);
        put(first, fragment);
        second = peer(listener);
        put(second, full);

        done = next(owner, out);
        assert(done && pending(owner) == 1);
        nanosync_server_connection_close(done);
        close((int)out[0]);
        held = owner->slots[0].conn ? &owner->slots[0] : &owner->slots[1];
        held_fd = held->conn->fd;
        if (disposition == EXPIRE) {
            held->deadline = monotonic_ms(); // Inject expiry, never wait for a wall-clock timeout.
            assert(!next(owner, out) && out[0] == held_fd && out[1] == 0);
            assert(pending(owner) == 0 && fcntl(held_fd, F_GETFD) >= 0);
            close(held_fd);
        }
        if (disposition == STOP) {
            stopping = 1;
            assert(!nanosync_server_ingress_next(owner, out, 2) && out[0] == -ECANCELED);
            assert(pending(owner) == 0);
            stopping = 0;
        }
        if (disposition == FAIL_LISTENER) {
            close(listener);
            assert(!next(owner, out) && out[0] == -EIO && pending(owner) == 0);
        }
        nanosync_server_ingress_close(owner);
        assert(fcntl(held_fd, F_GETFD) == -1 && errno == EBADF);
        close(first);
        close(second);
    }
    printf("two receive slots: partial barrier, second/first handoff, tick, EOF, expiry, "
        "stop/close/failure cleanup; heap cap=%zu plus 16 KiB read scratch\n", RECEIVE_HEAP_LIMIT);
}

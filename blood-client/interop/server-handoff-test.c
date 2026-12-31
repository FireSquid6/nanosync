#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <errno.h>
#include <fcntl.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

static int64_t fixture_now = 1000;
static int fixture_clock_gettime(clockid_t clock, struct timespec *now) {
    if (clock != CLOCK_MONOTONIC) return clock_gettime(clock, now);
    now->tv_sec = fixture_now / 1000;
    now->tv_nsec = (fixture_now % 1000) * 1000000;
    return 0;
}

static size_t expected_read, body_allocations;
static void *body_malloc(size_t size) {
    body_allocations++;
    return malloc(size);
}

// Test-only coalescing barrier: peek without consuming, then run the actual bounded recv.
// No packet-boundary or scheduler-speed assumption; all expected bytes were already sent.
static ssize_t guarded_recv(int fd, void *input, size_t capacity, int flags) {
    if (expected_read) {
        assert(expected_read <= capacity);
        int mode = fcntl(fd, F_GETFL);
        assert(mode >= 0 && !fcntl(fd, F_SETFL, mode & ~O_NONBLOCK));
        assert(recv(fd, input, expected_read, MSG_PEEK | MSG_WAITALL) == (ssize_t)expected_read);
        assert(!fcntl(fd, F_SETFL, mode));
        expected_read = 0;
    }
    return recv(fd, input, capacity, flags);
}
#define malloc body_malloc
#define recv guarded_recv
#define clock_gettime fixture_clock_gettime
#include "../server-storage/transport.c"
#undef clock_gettime
#undef recv
#undef malloc
#include "../server-storage/assets.c"

_Static_assert(RECEIVE_SCRATCH <= 16384, "one bounded scratch");
_Static_assert(RECEIVE_HEAP_LIMIT == 16889256, "unchanged exact receive heap cap");
_Static_assert(_Generic(&nanosync_server_ingress_next,
    void *(*)(void *, int64_t *, uint64_t): 1, default: 0), "unchanged ingress ABI");
_Static_assert(_Generic(&nanosync_server_request,
    void *(*)(int32_t, uint32_t *, uint64_t): 1, default: 0), "unchanged legacy ABI");

static const char headers[] =
    "PUT /v1/objects/chunk/1111111111111111111111111111111111111111111111111111111111111111 HTTP/1.1\r\n"
    "Host: localhost\r\nContent-Length: 97\r\nAuthorization: test-only-not-a-credential\r\n"
    "X-Nanosync-Protocol-Version: 1\r\nX-Nanosync-Object-Format-Version: 1\r\n"
    "X-Nanosync-Ciphertext-Sha256: 0000000000000000000000000000000000000000000000000000000000000000\r\n"
    "Idempotency-Key: handoff-fixture\r\n\r\n";

static int peer(int listener) {
    struct sockaddr_in address;
    socklen_t length = sizeof(address);
    assert(!getsockname(listener, (struct sockaddr *)&address, &length));
    int fd = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(fd >= 0 && !connect(fd, (struct sockaddr *)&address, length));
    return fd;
}

static void send_all(int fd, const char *bytes, size_t size) {
    while (size) {
        ssize_t sent = send(fd, bytes, size, MSG_NOSIGNAL);
        if (sent < 0 && errno == EINTR) continue;
        assert(sent > 0);
        bytes += sent;
        size -= (size_t)sent;
    }
}

static void *next(struct ingress_handoff *handoff, int64_t *out) {
    void *result;
    do { result = ingress_handoff_next(handoff, out); } while (out[0] == -EAGAIN);
    return result;
}

static void released(const struct ingress_handoff *handoff) {
    assert(handoff->slot == -1 && !handoff->state.tail && !handoff->state.tail_size);
    for (size_t offset = 0; offset < sizeof(handoff->input); offset++)
        assert(!handoff->input[offset]);
}

static void closed(int fd) {
    assert(fcntl(fd, F_GETFD) == -1 && errno == EBADF);
}

enum disposition { RESUME, ABORT, STOP_NEXT, STOP_RESUME, CLOSE_PENDING,
    EXPIRE_NEXT, EXPIRE_RESUME, BODY_EOF };

static void exercise(int listener, enum disposition disposition, size_t prefix) {
    struct ingress_handoff handoff;
    assert(!ingress_handoff_open(&handoff, listener));
    int client = peer(listener);
    char body[97];
    for (size_t offset = 0; offset < sizeof(body); offset++) body[offset] = (char)('a' + offset % 26);

    char packet[sizeof(headers) + sizeof(body)];
    size_t header_size = sizeof(headers) - 1;
    memcpy(packet, headers, header_size);
    memcpy(packet + header_size, body, prefix);
    send_all(client, packet, header_size + prefix);
    expected_read = header_size + prefix;

    size_t allocated = body_allocations;
    int64_t out[2];
    assert(!next(&handoff, out) && out[0] == -EINPROGRESS && !expected_read);
    assert(handoff.slot >= 0 && handoff.state.phase == ADMISSION_PAUSED);

    struct receive_slot *slot = &handoff.owner->slots[handoff.slot];
    int fd = slot->conn->fd;
    int64_t deadline = slot->deadline;
    assert(deadline == fixture_now + 10000);

    assert(fcntl(fd, F_GETFD) & FD_CLOEXEC);
    assert(slot->parse.parser.settings == &slot->parse.settings);
    assert(slot->parse.parser.data == slot->conn);
    assert(slot->parse.total == header_size + prefix);

    assert(!slot->conn->body && !slot->conn->body_length && slot->conn->body_capacity == 97);
    assert(body_allocations == allocated);
    assert(handoff.state.tail == handoff.input + header_size && handoff.state.tail_size == prefix);
    assert(!memcmp(handoff.state.tail, body, prefix));
    puts("ACTUAL_SOCKET_HEADER_READY_NO_BODY_ALLOCATION");

    // A pending handoff is stable across repeat calls and the injected housekeeping tick.
    assert(!next(&handoff, out) && out[0] == -EINPROGRESS);
    handoff.owner->tick = monotonic_ms();
    assert(!ingress_handoff_next(&handoff, out) && out[0] == -EAGAIN);
    assert(slot->deadline == deadline && slot->parse.total == header_size + prefix);
    assert(!slot->conn->body && !memcmp(handoff.state.tail, body, prefix));
    fixture_now += 37; // Explicit clock progress while paused must not renew receipt's deadline.

    if (disposition == RESUME || disposition == BODY_EOF) {
        // Test decision only: deliberately no Blood authorization, frame or stage attached.
        assert(!ingress_handoff_resume(&handoff));
        released(&handoff);
        assert(ingress_handoff_resume(&handoff) == -EINVAL);
        assert(slot->deadline == deadline && slot->parse.total == header_size + prefix);
        assert(slot->conn->body_length == prefix);
        assert(!prefix || !memcmp(slot->conn->body, body, prefix));
        if (disposition == BODY_EOF) {
            assert(!shutdown(client, SHUT_WR));
            assert(!next(&handoff, out) && out[0] == fd && out[1] == 0);
        } else {
            send_all(client, body + prefix, sizeof(body) - prefix);
            struct server_connection *done = next(&handoff, out);
            assert(done && out[0] == fd && out[1] == 0);
            assert(done->body_length == sizeof(body) && !memcmp(done->body, body, sizeof(body)));
            assert(body_allocations == allocated + 1);
            nanosync_server_connection_close(done);
            puts("TEST_RESUME_ONCE_EXACT_TAIL_BODY_COMPLETE");
        }
        assert(fcntl(fd, F_GETFD) >= 0); // Only final completion/error transfers the fd.
        close(fd);
    } else if (disposition == ABORT) {
        assert(!ingress_handoff_abort(&handoff));
        released(&handoff);
        closed(fd);

        int sentinel = open("/dev/null", O_RDONLY | O_CLOEXEC);
        assert(sentinel >= 0 && ingress_handoff_abort(&handoff) == -EINVAL);
        ingress_handoff_close(&handoff);
        assert(fcntl(sentinel, F_GETFD) >= 0);
        close(sentinel);
        puts("HEADER_READY_ABORT_DISPOSE_ONCE");
    } else if (disposition == STOP_NEXT || disposition == STOP_RESUME) {
        assert(!raise(SIGTERM)); // Positive header-ready event precedes the real stop handler.

        if (disposition == STOP_NEXT)
            assert(!ingress_handoff_next(&handoff, out) && out[0] == -ECANCELED);
        else assert(ingress_handoff_resume(&handoff) == -ECANCELED);

        released(&handoff);
        closed(fd);
        stopping = 0;
        puts("HEADER_READY_SIGNAL_SHUTDOWN_CLEAN");
    } else if (disposition == CLOSE_PENDING) {
        ingress_handoff_close(&handoff);
        released(&handoff);
        closed(fd);
        puts("HEADER_READY_CLOSE_CLEAN");
    } else {
        fixture_now = deadline; // Advance the clock to the original, unmodified deadline.
        if (disposition == EXPIRE_RESUME) {
            assert(ingress_handoff_resume(&handoff) == -ETIMEDOUT);
            released(&handoff);
        }
        assert(!next(&handoff, out) && out[0] == fd && out[1] == 0);
        released(&handoff);
        assert(body_allocations == allocated && fcntl(fd, F_GETFD) >= 0);
        close(fd);
        puts("HEADER_READY_ABSOLUTE_DEADLINE_REFUSAL");
    }
    ingress_handoff_close(&handoff);
    ingress_handoff_close(&handoff);
    assert(fcntl(listener, F_GETFD) >= 0); // Listener is borrowed throughout.
    close(client);
}

int main(void) {
    int64_t packed = nanosync_server_listen(0);
    assert(packed >= 0);
    int listener = packed >> 16;
    for (enum disposition disposition = RESUME; disposition <= BODY_EOF; disposition++)
        exercise(listener, disposition, 5);
    exercise(listener, RESUME, 0);
    exercise(listener, RESUME, 97);
    close(listener);
    printf("PRIVATE_HANDOFF_STACK_BYTES=%zu SCRATCH_BYTES=%zu\n",
        sizeof(struct ingress_handoff), sizeof(((struct ingress_handoff *)0)->input));
    puts("PRIVATE_SOCKET_HANDOFF_RESUME_ABORT_STOP_DEADLINE_CAP_PASS");
}

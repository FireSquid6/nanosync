// Owned synthetic sockets/files only; fake monotonic time advances on an idle poll.
#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <poll.h>
#include <stdlib.h>
#include <stdint.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>
static void *checked_calloc(size_t count, size_t size);
static int checked_clock(clockid_t clock, struct timespec *out);
static int checked_poll(struct pollfd *fds, nfds_t count, int timeout);
static int checked_close(int fd);
static ssize_t checked_send(int fd, const void *data, size_t size, int flags);
static ssize_t checked_pread(int fd, void *data, size_t size, off_t offset);
static int64_t checked_asset(const char *path, unsigned char *out, uint64_t capacity);
#define nanosync_server_asset checked_asset
#define calloc checked_calloc
#define clock_gettime checked_clock
#define poll checked_poll
#define close checked_close
#define send checked_send
#define pread checked_pread
#include "../server-storage/transport.c"
#undef calloc
#undef clock_gettime
#undef poll
#undef close
#undef send
#undef pread
#undef nanosync_server_asset
#include "../server-storage/assets.c"

static int64_t asset_size_override = -2;
static int64_t checked_asset(const char *path, unsigned char *out, uint64_t capacity) {
    assert(!strcmp(path, "/admin") && !out && !capacity);
    return asset_size_override == -2 ? nanosync_server_asset(path, out, capacity) : asset_size_override;
}

static int64_t clock_ms = 1000;
static int polls, sends, reads, fail_poll, fail_send, fail_read, fail_allocation, fail_clock;
static int tracked_socket = -1, tracked_file = -1, socket_closes, file_closes;
static struct ingress *observed;

static void *checked_calloc(size_t count, size_t size) {
    if (fail_allocation) { fail_allocation = 0; return NULL; }
    return calloc(count, size);
}
static int checked_clock(clockid_t clock, struct timespec *out) {
    if (clock != CLOCK_MONOTONIC) return clock_gettime(clock, out);
    if (fail_clock) { errno = EIO; return -1; }
    out->tv_sec = clock_ms / 1000;
    out->tv_nsec = (clock_ms % 1000) * 1000000;
    return 0;
}
static int checked_poll(struct pollfd *fds, nfds_t count, int timeout) {
    assert(++polls < 1000 && timeout > 0);
    assert(count == RECEIVE_SLOTS + 2);
    for (unsigned index = 0; index < RECEIVE_SLOTS; index++) {
        if (observed->slots[index].terminal != REQUEST_NEEDS_INPUT)
            assert(fds[index].fd == -1); // Deferred completions cannot spin on readability/HUP.
    }
    if (fail_poll) { errno = EIO; return -1; }
    int result = poll(fds, count, 0);
    assert(result >= 0);
    if (!result) clock_ms += timeout;
    return result;
}
static int checked_close(int fd) {
    if (fd == tracked_socket) assert(++socket_closes == 1);
    if (fd == tracked_file) assert(++file_closes == 1);
    return close(fd);
}
static ssize_t checked_send(int fd, const void *data, size_t size, int flags) {
    sends++;
    if (fail_send) { errno = EPIPE; return -1; }
    if (size > 4093) size = 4093;
    return send(fd, data, size, flags);
}
static ssize_t checked_pread(int fd, void *data, size_t size, off_t offset) {
    reads++;
    assert(fd == tracked_file && size <= 65536);
    if (fail_read) { errno = EIO; return -1; }
    return pread(fd, data, size, offset);
}
static void cleansed(struct ingress *owner) {
    assert(!nanosync_server_ingress_writing(owner));
    const unsigned char *bytes = (const unsigned char *)&owner->write;
    for (size_t index = 0; index < sizeof(owner->write); index++) assert(!bytes[index]);
    for (size_t index = 0; index < sizeof(owner->header); index++) assert(!owner->header[index]);
    assert(socket_closes == 1 && file_closes == 1);
    assert(fcntl(tracked_socket, F_GETFD) == -1 && errno == EBADF);
    assert(fcntl(tracked_file, F_GETFD) == -1 && errno == EBADF);
}
static void seed(struct receive_slot *slot, int fd, const char *request) {
    assert(!slot->conn);
    slot->conn = calloc(1, sizeof(*slot->conn));
    assert(slot->conn);
    slot->conn->fd = fd;
    request_parse_init(&slot->parse, slot->conn);
    slot->deadline = clock_ms + 10000;
    slot->terminal = request_parse_feed(&slot->parse, request, strlen(request));
}
static void pair(int sockets[2]) {
    assert(!socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sockets));
    int capacity = 4096;
    assert(!setsockopt(sockets[0], SOL_SOCKET, SO_SNDBUF, &capacity, sizeof(capacity)));
}
static void begin(struct ingress *owner, int writer, int sockets[2], uint64_t end) {
    pair(sockets);
    tracked_socket = sockets[0];
    tracked_file = dup(writer);
    assert(tracked_file >= 0);
    socket_closes = file_closes = polls = sends = reads = 0;
    unsigned char header[] = "header";
    assert(!nanosync_server_ingress_file(owner, tracked_socket, tracked_file, 9437184,
        0, end, header, 6));
    memset(header, 'x', 6);
    assert(!memcmp(owner->header, "header", 6));
    assert(owner->write.fd == tracked_socket && owner->write.file == tracked_file);
    assert(nanosync_server_ingress_writing(owner));
    assert(!sends && !reads && !socket_closes && !file_closes);
    assert(owner->write.deadline == clock_ms + 10000);
    owner->write.deadline = INT64_MAX;
}
static void yield(struct ingress *owner) {
    int64_t out[2];
    assert(!nanosync_server_ingress_next(owner, out, 2) && out[0] == -EAGAIN);
}
static enum request_parse_result classification(const char *path, const char *headers, int admitted) {
    char request[8192];
    int length = snprintf(request, sizeof(request), "GET %s HTTP/1.1\r\nHost: local\r\n%s\r\n",
        path, headers);
    assert(length > 0 && (size_t)length < sizeof(request));
    struct receive_slot slot = {0};
    seed(&slot, -1, request);
    assert(ingress_plain_read(&slot) == admitted);
    enum request_parse_result terminal = slot.terminal;
    nanosync_server_connection_close(slot.conn);
    return terminal;
}

static void navigation_headers(void) {
    const char *names[] = { "Accept", "Accept-Encoding", "Accept-Language", "Connection",
        "Sec-CH-UA", "Sec-CH-UA-Mobile", "Sec-CH-UA-Platform", "Sec-Fetch-Dest",
        "Sec-Fetch-Mode", "Sec-Fetch-Site", "Sec-Fetch-User", "Upgrade-Insecure-Requests",
        "User-Agent" };
    const char *invalid[] = { "", "   ", "a\tb", "a\x7f", "a\xc3\xbc", "a\x01" };
    const char *elsewhere[] = { "/admin?", "/admin/", "/admin/login",
        "/admin/assets/admin-ghadpp2h.js", "/admin/api/devices", "/arbitrary" };
    char header[4096];
    char combined[4096] = "";
    for (size_t index = 0; index < sizeof(names) / sizeof(*names); index++) {
        const char *value = index == 3 ? "keep-alive" : "inert hint, not a fixed browser value";
        snprintf(header, sizeof(header), "%s: %s\r\n", names[index], value);
        classification("/admin", header, 1);
        strcat(combined, header);
        for (size_t path = 0; path < sizeof(elsewhere) / sizeof(*elsewhere); path++)
            classification(elsewhere[path], header, 0);
        // Old plain-read paths already ignore unselected headers; bookkeeping must stay unchanged.
        const char *old_paths[] = { "/v1/health", "/v1/capabilities", "/v1/head",
            "/admin/api/session", "/admin/api/activity" };
        for (size_t path = 0; path < sizeof(old_paths) / sizeof(*old_paths); path++) {
            char request[8192];
            snprintf(request, sizeof(request), "GET %s HTTP/1.1\r\nHost: local\r\n%s\r\n",
                old_paths[path], header);
            struct receive_slot slot = {0};
            seed(&slot, -1, request);
            assert(slot.terminal == REQUEST_COMPLETE && slot.conn->unselected_header == 1);
            assert(slot.conn->index_hints == 0);
            assert(ingress_plain_read(&slot) == (path < 2));
            nanosync_server_connection_close(slot.conn);
        }
        snprintf(header, sizeof(header), "%s: %s\r\n%s: %s\r\n",
            names[index], value, names[index], value);
        classification("/admin", header, 0);
        for (size_t variant = 0; variant < sizeof(invalid) / sizeof(*invalid); variant++) {
            snprintf(header, sizeof(header), "%s: %s\r\n", names[index], invalid[variant]);
            classification("/admin", header, 0);
        }
    }
    classification("/admin", combined, 1);
    classification("/admin", "cOnNeCtIoN: ClOsE\r\n", 1);
    classification("/admin", "Connection: upgrade\r\n", 0);
    classification("/admin", "Connection: keep-alive, upgrade\r\nUpgrade: websocket\r\n", 0);
    classification("/admin", "Connection: x-extra\r\n", 0);
    classification("/admin", "Connection: keep-alive, close\r\n", 0);
    classification("/admin", "Accept: text/html\r\nCache-Control: no-cache\r\n", 0);
    classification("/admin", "Accept: text/html\r\nIf-None-Match: fixture\r\n", 0);
    classification("/admin", "Accept: text/html\r\nX-Forwarded-Host: local\r\n", 0);
    memset(header, 'x', 1023);
    header[1023] = 0;
    char bounded[2048];
    snprintf(bounded, sizeof(bounded), "User-Agent: %s\r\n", header);
    classification("/admin", bounded, 1);
    header[1023] = 'x'; header[1024] = 0;
    snprintf(bounded, sizeof(bounded), "User-Agent: %s\r\n", header);
    classification("/admin", bounded, 0);
}

static void frontend_headers(void) {
    const char *paths[] = { "/admin/api/session", "/admin/api/activity" };
    const char *excluded[] = { "/admin", "/admin?", "/admin/api/devices", "/admin/api/vaults",
        "/admin/api/session?", "/admin/api/session?view=1", "/admin/api/activity?",
        "/admin/api/activity?limit=1", "/admin/api/session/",
        "/admin/api/activity/", "/v1/health", "/v1/capabilities", "/v1/head" };
    const char *headers = "Cookie: nanosync_admin=fixture\r\nContent-Type: application/json\r\n"
        "X-Nanosync-CSRF: login\r\n";
    const char *wrong_types[] = { "text/plain", "application/json; charset=utf-8",
        "Application/JSON", "application/json, text/plain" };
    for (size_t path = 0; path < sizeof(paths) / sizeof(*paths); path++) {
        assert(classification(paths[path], headers, 1) == REQUEST_COMPLETE);
        assert(classification(paths[path],
            "Content-Type: application/json\r\nX-Nanosync-CSRF: login\r\n", 0) == REQUEST_COMPLETE);
        char request[512];
        snprintf(request, sizeof(request), "GET %s HTTP/1.1\r\nHost: local\r\n"
            "Cookie: fixture\r\nContent-Type: application/json\r\n"
            "X-Nanosync-CSRF: fixture\r\nContent-Length: 1\r\n\r\nx", paths[path]);
        struct receive_slot slot = {0};
        seed(&slot, -1, request);
        assert(slot.terminal == REQUEST_COMPLETE && slot.conn->body_length == 1);
        assert(!ingress_plain_read(&slot));
        nanosync_server_connection_close(slot.conn);
        for (size_t type = 0; type < sizeof(wrong_types) / sizeof(*wrong_types); type++) {
            char variant[512];
            snprintf(variant, sizeof(variant), "Cookie: fixture\r\nContent-Type: %s\r\n"
                "X-Nanosync-CSRF: fixture\r\n", wrong_types[type]);
            assert(classification(paths[path], variant, 0) == REQUEST_COMPLETE);
        }
    }
    for (size_t path = 0; path < sizeof(excluded) / sizeof(*excluded); path++)
        assert(classification(excluded[path], headers, 0) == REQUEST_COMPLETE);
    assert(classification("/admin", "Content-Type: application/json\r\n", 0) == REQUEST_COMPLETE);
    assert(classification("/v1/health", "Content-Type: application/json\r\n", 0) == REQUEST_COMPLETE);
    assert(classification("/v1/capabilities", "Content-Type: application/json\r\n", 0) == REQUEST_COMPLETE);
    assert(classification("/v1/head", "Authorization: Bearer fixture\r\n"
        "Content-Type: application/json\r\n", 0) == REQUEST_COMPLETE);
}

int main(void) {
    navigation_headers();
    frontend_headers();
    char directory[] = "/tmp/nanosync-queued-native-XXXXXX";
    assert(mkdtemp(directory));
    char name[256];
    assert(snprintf(name, sizeof(name), "%s/object", directory) > 0);
    int writer = open(name, O_RDWR | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
    assert(writer >= 0 && !ftruncate(writer, 9437184));

    unsigned char expected[70006];
    memcpy(expected, "header", 6);
    for (size_t index = 6; index < sizeof(expected); index++) expected[index] = index * 37;
    assert(pwrite(writer, expected + 6, sizeof(expected) - 6, 0) == sizeof(expected) - 6);
    assert(lseek(writer, 123, SEEK_SET) == 123);

    int64_t packed = nanosync_server_listen(0);
    assert(packed >= 0);
    int listener = packed >> 16;
    struct ingress *owner = nanosync_server_ingress_open(listener);
    assert(owner);
    observed = owner;

    int sockets[2], deferred[2], health[2], refused[2];
    pair(sockets);
    unsigned char header[FILE_HEADER_LIMIT + 1] = {0};
    assert(nanosync_server_ingress_file(owner, sockets[0], writer, 9437184, 0, 70000,
        header, sizeof(header)) == -EINVAL);
    assert(nanosync_server_ingress_file(owner, sockets[0], writer, 9437183, 0, 70000,
        header, 6) == -EIO);
    stopping = 1;
    assert(nanosync_server_ingress_file(owner, sockets[0], writer, 9437184, 0, 70000,
        header, 6) == -ECANCELED);
    stopping = 0;
    assert(fcntl(sockets[0], F_GETFD) >= 0 && fcntl(writer, F_GETFD) >= 0);
    close(sockets[0]); close(sockets[1]);

    begin(owner, writer, sockets, 70000);
    assert(nanosync_server_ingress_file(owner, sockets[0], writer, 9437184, 0, 1,
        header, 6) == -EBUSY);
    pair(deferred);
    seed(&owner->slots[0], deferred[0],
        "GET /v1/capabilities HTTP/1.1\r\nHost: local\r\nAuthorization: Bearer synthetic\r\n\r\n");
    yield(owner); // File makes bounded partial progress, then the native socket is not writable.
    assert(owner->writing && sends > 0 && reads > 0);
    assert(owner->write.next < 70000 || owner->write.chunk_offset < owner->write.chunk_length);
    pair(health);
    seed(&owner->slots[1], health[0], "GET /v1/health HTTP/1.1\r\nHost: local\r\n\r\n");
    int64_t out[2];
    struct server_connection *done = nanosync_server_ingress_next(owner, out, 2);
    assert(done && out[0] == health[0] && owner->writing && owner->slots[0].conn);
    nanosync_server_connection_close(done);
    close(health[0]); close(health[1]);

    pair(health);
    seed(&owner->slots[1], health[0],
        "GET /v1/capabilities HTTP/1.1\r\nHost: local\r\nContent-Length: 0\r\n\r\n");
    done = nanosync_server_ingress_next(owner, out, 2);
    assert(done && out[0] == health[0] && owner->writing && owner->slots[0].conn);
    nanosync_server_connection_close(done);
    close(health[0]); close(health[1]);

    const char *read_paths[] = { "/v1/head", "/admin/api/session", "/admin/api/activity", "/admin" };
    const char *authority_headers[] = {
        "Authorization: Bearer AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\r\n",
        "Cookie: nanosync_admin=fixture\r\n",
        "Cookie: nanosync_admin=fixture\r\n",
        ""
    };
    const char *optional_headers[] = {
        "X-Nanosync-Vault-Id: 00000000-0000-4000-8000-000000000001\r\nContent-Length: 0\r\n",
        "Origin: http://local\r\nX-Nanosync-CSRF: fixture\r\nContent-Length: 0\r\n",
        "Origin: http://local\r\nX-Nanosync-CSRF: fixture\r\nContent-Length: 0\r\n",
        ("Origin: http://local\r\nCookie: nanosync_admin=fixture\r\nContent-Length: 0\r\n"
        "Accept: text/html\r\nConnection: keep-alive\r\nUser-Agent: inert hint\r\n")
    };
    for (size_t path = 0; path < sizeof(read_paths) / sizeof(*read_paths); path++) {
        for (unsigned variant = 0; variant < ((path == 1 || path == 2) ? 8u : 4u); variant++) {
            char request[512];
            int length = snprintf(request, sizeof(request),
                "GET %s HTTP/1.1\r\nHost: local\r\n%s%s%s%s\r\n",
                read_paths[path], authority_headers[path], (variant & 1) ? optional_headers[path] : "",
                (variant & 4) ? "Content-Type: application/json\r\n" : "",
                (variant & 4) && !(variant & 1) ? "X-Nanosync-CSRF: login\r\n" : "");
            assert(length > 0 && (size_t)length < sizeof(request));
            pair(health);
            // Cover both terminal-handoff sites: pre-parsed and completion by recv.
            seed(&owner->slots[1], health[0], (variant & 2) ? "" : request);
            if (variant & 2) assert(send(health[1], request, length, 0) == length);
            done = nanosync_server_ingress_next(owner, out, 2);
            assert(done && out[0] == health[0] && owner->writing && owner->slots[0].conn);
            assert(!strcmp(done->fields[PATH], read_paths[path]));
            nanosync_server_connection_close(done);
            close(health[0]); close(health[1]);
        }
    }

    pair(refused);
    seed(&owner->slots[1], refused[0],
        "GET /v1/capabilities HTTP/1.1\r\nHost: local\r\nContent-Length: 8388609\r\n\r\n");
    assert(owner->slots[1].terminal == REQUEST_REFUSED && owner->slots[1].conn->error == 2);

    size_t received = 0;
    for (unsigned rounds = 0; owner->writing; rounds++) {
        assert(rounds < 100);
        unsigned char buffer[8192];
        ssize_t size = recv(sockets[1], buffer, sizeof(buffer), MSG_DONTWAIT);
        assert(size > 0 && received + (size_t)size <= sizeof(expected));
        assert(!memcmp(buffer, expected + received, size));
        received += size;
        yield(owner);
    }
    unsigned char tail[8192];
    ssize_t size;
    while ((size = recv(sockets[1], tail, sizeof(tail), 0)) > 0) {
        assert(received + (size_t)size <= sizeof(expected));
        assert(!memcmp(tail, expected + received, size));
        received += size;
    }
    assert(size == 0 && received == sizeof(expected));
    assert(lseek(writer, 0, SEEK_CUR) == 123 && reads == 2);
    cleansed(owner);
    done = nanosync_server_ingress_next(owner, out, 2);
    assert(done && out[0] == deferred[0]);
    nanosync_server_connection_close(done);
    close(deferred[0]); close(deferred[1]); close(sockets[1]);
    assert(!nanosync_server_ingress_next(owner, out, 2));
    assert(out[0] == refused[0] && out[1] == 2);
    close(refused[0]); close(refused[1]);
    tracked_socket = tracked_file = -1;

    // Public paths retain their conservative gates; unauthenticated head stays deferred.
    const char *not_plain[] = {
        "GET /v1/health?x=1 HTTP/1.1\r\nHost: local\r\n\r\n",
        "POST /v1/health HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /v1/health HTTP/1.1\r\nHost: local\r\nRange: bytes=0-1\r\n\r\n",
        "GET /v1/health HTTP/1.1\r\nHost: loc\xc3\xa4l\r\n\r\n",
        "GET /v1/health HTTP/1.1\r\nHost: local\r\nContent-Length: 1\r\n\r\nx",
        "GET /v1/health HTTP/1.1\r\nHost: local\r\n",
        "GET /v1/capabilities?x=1 HTTP/1.1\r\nHost: local\r\n\r\n",
        "POST /v1/capabilities HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /v1/capabilities/ HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /v1/capabilities HTTP/1.1\r\nHost: loc\xc3\xa4l\r\n\r\n",
        "GET /v1/capabilities HTTP/1.1\r\nHost: local\r\nContent-Length: 1\r\n\r\nx",
        "GET /v1/capabilities HTTP/1.1\r\nHost: local\r\n",
        "GET /v1/bootstrap/status HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /v1/head HTTP/1.1\r\nHost: local\r\n\r\n"
    };
    for (size_t index = 0; index < sizeof(not_plain) / sizeof(*not_plain); index++) {
        pair(health);
        seed(&owner->slots[0], health[0], not_plain[index]);
        assert(!ingress_plain_read(&owner->slots[0]));
        ingress_clear(owner);
        close(health[1]);
    }

    const char *paths[] = { "/v1/health", "/v1/capabilities" };
    const char *headers[] = { "", "Content-Length: 0\r\n", "Content-Length: 00\r\n",
        "Authorization: Bearer synthetic\r\n", "Range: bytes=0-1\r\n",
        "Cookie: synthetic\r\n", "Origin: http://local\r\n",
        "X-Nanosync-Vault-Id: synthetic\r\n", "X-Nanosync-Bootstrap-Authorization: synthetic\r\n" };
    for (size_t path = 0; path < sizeof(paths) / sizeof(*paths); path++) {
        for (size_t index = 0; index < sizeof(headers) / sizeof(*headers); index++) {
            char request[512];
            int length = snprintf(request, sizeof(request), "GET %s HTTP/1.1\r\nHost: local\r\n%s\r\n",
                paths[path], headers[index]);
            assert(length > 0 && (size_t)length < sizeof(request));
            pair(health);
            seed(&owner->slots[0], health[0], request);
            assert(ingress_plain_read(&owner->slots[0]) == (index < 2));
            ingress_clear(owner);
            close(health[1]);
        }
    }

    // Benign representations test scheduling, never browser authentication.
    const char *session_variants[] = {
        "", "Origin: http://local\r\n", "X-Nanosync-CSRF: fixture\r\n",
        "Content-Length: 0\r\n", "Content-Type: application/json\r\n",
        "Content-Length: 00\r\n", "Authorization: Bearer fixture\r\n",
        "X-Nanosync-Vault-Id: fixture\r\n", "Range: bytes=0-1\r\n",
        "X-Nanosync-Bootstrap-Authorization: fixture\r\n",
        "Origin: http://loc\xc3\xa4l\r\n", "X-Nanosync-CSRF: fixt\xc3\xbcre\r\n"
    };
    for (size_t path = 1; path < 3; path++) {
        for (size_t index = 0; index < sizeof(session_variants) / sizeof(*session_variants); index++) {
            char request[512];
            int length = snprintf(request, sizeof(request),
                "GET %s HTTP/1.1\r\nHost: local\r\n"
                "Cookie: nanosync_admin=fixture\r\n%s\r\n", read_paths[path], session_variants[index]);
            assert(length > 0 && (size_t)length < sizeof(request));
            pair(health);
            seed(&owner->slots[0], health[0], request);
            assert(ingress_plain_read(&owner->slots[0]) == (index < 5));
            ingress_clear(owner);
            close(health[1]);
        }
    }
    const char *deferred_sessions[] = {
        "GET /admin/api/session HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /admin/api/session?view=1 HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/session/ HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/devices HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/vaults HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/activity? HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/activity?limit=1 HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/activity/ HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/activity HTTP/1.1\r\nHost: local\r\n\r\n",
        "POST /admin/api/activity HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        ("GET /admin/api/activity HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n"
            "Content-Length: 1\r\n\r\nx"),
        "POST /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "DELETE /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "HEAD /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n\r\n",
        "GET /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n",
        ("GET /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixture\r\n"
            "Content-Length: 1\r\n\r\nx"),
        "GET /admin/api/session HTTP/1.1\r\nHost: local\r\nCookie: fixt\xc3\xbcre\r\n\r\n"
    };
    for (size_t index = 0; index < sizeof(deferred_sessions) / sizeof(*deferred_sessions); index++) {
        pair(health);
        seed(&owner->slots[0], health[0], deferred_sessions[index]);
        assert(!ingress_plain_read(&owner->slots[0]));
        ingress_clear(owner);
        close(health[1]);
    }

    // Index-only admission uses the real embedded asset, not a fixed claimed size.
    int64_t index_size = nanosync_server_asset("/admin", NULL, 0);
    assert(index_size == 468 && nanosync_server_asset_type("/admin") == 1);
    const int64_t sizes[] = { -1, 0, 1, 4096, 4097 };
    for (size_t index = 0; index < sizeof(sizes) / sizeof(*sizes); index++) {
        pair(health);
        seed(&owner->slots[0], health[0], "GET /admin HTTP/1.1\r\nHost: local\r\n\r\n");
        asset_size_override = sizes[index];
        assert(ingress_plain_read(&owner->slots[0]) == (sizes[index] > 0 && sizes[index] <= 4096));
        ingress_clear(owner);
        close(health[1]);
    }
    asset_size_override = -2;
    const char *index_headers[] = {
        "", "Origin: http://local\r\n", "Cookie: nanosync_admin=fixture\r\n",
        "Content-Length: 0\r\n", "Accept: text/html\r\n", "Connection: close\r\n",
        "Content-Length: 00\r\n", "X-Nanosync-CSRF: fixture\r\n",
        "Authorization: Bearer fixture\r\n", "Content-Type: text/html\r\n",
        "X-Extra: fixture\r\n",
        "Cookie: fixture\r\nCookie: fixture\r\n", "Host: local\r\n",
        "Origin: http://local\r\nOrigin: http://local\r\n",
        "Cookie:\r\n", "Origin: http://loc\xc3\xa4l\r\n", "Range: bytes=0-1\r\n"
    };
    for (size_t index = 0; index < sizeof(index_headers) / sizeof(*index_headers); index++) {
        char request[512];
        int length = snprintf(request, sizeof(request),
            "GET /admin HTTP/1.1\r\nHost: local\r\n%s\r\n", index_headers[index]);
        assert(length > 0 && (size_t)length < sizeof(request));
        pair(health);
        seed(&owner->slots[0], health[0], request);
        assert(ingress_plain_read(&owner->slots[0]) == (index < 6));
        ingress_clear(owner);
        close(health[1]);
    }
    const char *index_deferred[] = {
        "GET /admin? HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /admin/ HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /admin/login HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /admin/assets/admin-ghadpp2h.js HTTP/1.1\r\nHost: local\r\n\r\n",
        "HEAD /admin HTTP/1.1\r\nHost: local\r\n\r\n",
        "POST /admin HTTP/1.1\r\nHost: local\r\n\r\n",
        "GET /admin HTTP/1.1\r\nHost: local\r\nContent-Length: 1\r\n\r\nx",
        "GET /admin HTTP/1.1\r\nHost: local\r\n",
        "GET /admin HTTP/1.1\r\nHost: local\r\n\r\nextra",
        "GET /admin HTTP/1.1\r\nHost: local:bad\r\n\r\n",
        "GET /admin HTTP/1.1\r\nHost: local:65536\r\n\r\n",
        "GET /admin HTTP/1.1\r\nHost: -local\r\n\r\n",
        "GET /admin HTTP/1.1\r\nHost: local..host\r\n\r\n",
        "GET /admin HTTP/1.1\r\nHost: loc\xc3\xa4l\r\n\r\n"
    };
    for (size_t index = 0; index < sizeof(index_deferred) / sizeof(*index_deferred); index++) {
        pair(health);
        seed(&owner->slots[0], health[0], index_deferred[index]);
        assert(!ingress_plain_read(&owner->slots[0]));
        ingress_clear(owner);
        close(health[1]);
    }

    // Even a native request allocation failure stays in its existing slot while writing.
    for (int cancel = 0; cancel < 2; cancel++) {
        begin(owner, writer, sockets, 70000);
        struct sockaddr_in address;
        socklen_t address_length = sizeof(address);
        assert(!getsockname(listener, (struct sockaddr *)&address, &address_length));
        int client = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
        assert(client >= 0 && !connect(client, (struct sockaddr *)&address, address_length));

        fail_allocation = 1;
        yield(owner);
        assert(!fail_allocation && owner->writing);
        struct receive_slot *failed = owner->slots[0].terminal == REQUEST_REFUSED
            ? &owner->slots[0] : &owner->slots[1];
        assert(!failed->conn && failed->terminal == REQUEST_REFUSED);
        int failed_fd = failed->failed_fd;
        assert(fcntl(failed_fd, F_GETFD) >= 0);

        if (cancel) {
            stopping = 1;
            assert(!nanosync_server_ingress_next(owner, out, 2) && out[0] == -ECANCELED);
            assert(fcntl(failed_fd, F_GETFD) == -1 && errno == EBADF);
            stopping = 0;
        } else {
            owner->write.deadline = clock_ms;
            yield(owner);
            assert(!nanosync_server_ingress_next(owner, out, 2));
            assert(out[0] == failed_fd && out[1] == 0);
            close(failed_fd);
        }
        cleansed(owner);
        close(client); close(sockets[1]);
    }

    enum { EXPIRE, STOP, SEND_ERROR, READ_ERROR, POLL_ERROR, CLOCK_ERROR, BAD_ABI, OWNER_CLOSE };
    for (unsigned disposition = EXPIRE; disposition <= OWNER_CLOSE; disposition++) {
        begin(owner, writer, sockets, 70000);
        pair(deferred);
        seed(&owner->slots[0], deferred[0], "GET /v1/health HTTP/1.1\r\nHost: local\r\n");
        owner->slots[0].conn->error = 2;
        owner->slots[0].deadline = clock_ms; // Expired accepted receive remains owned/deferred.
        assert(file_write_step(&owner->write) == FILE_WRITE_MORE); // Partial output before abort.
        assert(!socket_closes && !file_closes);
        if (disposition == EXPIRE) owner->write.deadline = clock_ms;
        if (disposition == STOP) stopping = 1;
        if (disposition == SEND_ERROR) fail_send = 1;
        if (disposition == READ_ERROR) fail_read = 1;
        if (disposition == POLL_ERROR) fail_poll = 1;
        if (disposition == CLOCK_ERROR) fail_clock = 1;
        if (disposition == BAD_ABI) {
            assert(!nanosync_server_ingress_next(owner, out, 1));
        } else if (disposition == OWNER_CLOSE) {
            ingress_clear(owner);
        } else {
            void *result = nanosync_server_ingress_next(owner, out, 2);
            assert(!result);
            assert(out[0] == (disposition == STOP ? -ECANCELED :
                disposition == POLL_ERROR || disposition == CLOCK_ERROR ? -EIO : -EAGAIN));
        }
        cleansed(owner);
        stopping = fail_poll = fail_send = fail_read = fail_clock = 0;
        if (disposition <= READ_ERROR && disposition != STOP) {
            assert(owner->slots[0].conn);
            assert(!nanosync_server_ingress_next(owner, out, 2));
            assert(out[0] == deferred[0] && out[1] == 2);
            close(deferred[0]);
        } else assert(!owner->slots[0].conn);
        // Repeated cleanup must not close descriptors a second time.
        ingress_clear(owner);
        cleansed(owner);
        close(deferred[1]); close(sockets[1]);
    }
    nanosync_server_ingress_close(owner);
    close(writer); close(listener);
    assert(!unlink(name) && !rmdir(directory));
    puts("one owned file: copied header, exact fd/socket transfer, "
        "partial progress + health/capabilities/head/session/activity, "
        "deferred completion/error, deadline/stop/I/O/poll/ABI/close cleanup and cleansing passed");
}

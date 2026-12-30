#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <errno.h>
#include <llhttp.h>
#include <netdb.h>
#include <stdio.h>
#include <poll.h>
#include <openssl/crypto.h>
#include <signal.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <time.h>
#include <unistd.h>

#define BODY_LIMIT 8388608
enum request_field {
    METHOD, PATH, AUTHORIZATION, VAULT, CONTENT_TYPE, CONTENT_LENGTH, PROTOCOL_VERSION,
    OBJECT_VERSION, CHECKSUM, IDEMPOTENCY_KEY, RANGE, TRANSFER_ENCODING, EXPECT,
    BOOTSTRAP_PROOF, HOST, ORIGIN, COOKIE, CSRF, PEER, FIELD_COUNT
};
struct server_connection {
    int fd;
    char fields[FIELD_COUNT][1024];
    size_t lengths[FIELD_COUNT];
    char field[128];
    size_t field_length;
    char value[1024];
    size_t value_length;
    size_t header_bytes;
    unsigned char *body;
    size_t body_length;
    uint32_t error;
};
struct request_parse {
    llhttp_settings_t settings;
    llhttp_t parser;
    size_t total;
};
enum request_parse_result { REQUEST_NEEDS_INPUT, REQUEST_COMPLETE, REQUEST_REFUSED };
static volatile sig_atomic_t stopping;
static void stop_server(int signal) { (void)signal; stopping = 1; }

int64_t nanosync_server_now(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_REALTIME, &now)) return -1;
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}
static int64_t monotonic_ms(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now)) return -1;
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}
static int wait_socket(int fd, short events, int64_t deadline) {
    for (;;) {
        int64_t now = monotonic_ms();
        if (now < 0) return -EIO;
        if (stopping) return -ECANCELED;
        if (now >= deadline) return -ETIMEDOUT;
        struct pollfd pollfd = { .fd = fd, .events = events };
        int result = poll(&pollfd, 1, (int)(deadline - now));
        if (result < 0 && errno == EINTR) continue;
        if (result > 0) return 0;
        return result == 0 ? -ETIMEDOUT : -errno;
    }
}
int64_t nanosync_server_listen_at(const char *host, uint16_t port) {
    struct sigaction action = { .sa_handler = stop_server };
    sigemptyset(&action.sa_mask);
    if (sigaction(SIGTERM, &action, NULL) || sigaction(SIGINT, &action, NULL)) return -errno;
    stopping = 0;
    char service[6];
    snprintf(service, sizeof(service), "%u", port);
    struct addrinfo hints = { .ai_family = AF_UNSPEC, .ai_socktype = SOCK_STREAM };
    struct addrinfo *addresses = NULL;
    if (getaddrinfo(host, service, &hints, &addresses)) return -EINVAL;
    int fd = -1, error = EADDRNOTAVAIL;
    for (struct addrinfo *address = addresses; address; address = address->ai_next) {
        fd = socket(address->ai_family, SOCK_STREAM | SOCK_CLOEXEC, 0);
        if (fd < 0) { error = errno; continue; }
        if (!bind(fd, address->ai_addr, address->ai_addrlen) && !listen(fd, 16)) break;
        error = errno;
        close(fd);
        fd = -1;
    }
    freeaddrinfo(addresses);
    if (fd < 0) return -error;
    struct sockaddr_storage address;
    socklen_t length = sizeof(address);
    if (getsockname(fd, (struct sockaddr *)&address, &length)) { close(fd); return -EIO; }
    uint16_t bound = address.ss_family == AF_INET
        ? ((struct sockaddr_in *)&address)->sin_port : ((struct sockaddr_in6 *)&address)->sin6_port;
    return ((int64_t)fd << 16) | ntohs(bound);
}
int64_t nanosync_server_listen(uint16_t port) { return nanosync_server_listen_at("127.0.0.1", port); }
int32_t nanosync_server_ip(const char *host) {
    unsigned char address[16];
    return inet_pton(AF_INET, host, address) == 1 || inet_pton(AF_INET6, host, address) == 1;
}
int32_t nanosync_server_accept(int32_t listener) {
    for (;;) {
        if (stopping) return -ECANCELED;
        int ready = wait_socket(listener, POLLIN, monotonic_ms() + 1000);
        if (ready) return ready == -ETIMEDOUT ? -EAGAIN : ready;
        int fd = accept(listener, NULL, NULL);
        if (fd < 0 && errno == EINTR) continue;
        return fd < 0 ? -errno : fd;
    }
}
static int url_part(llhttp_t *parser, const char *text, size_t size) {
    struct server_connection *conn = parser->data;
    if (size > 1023 - conn->lengths[PATH]) return HPE_USER;
    memcpy(conn->fields[PATH] + conn->lengths[PATH], text, size);
    conn->lengths[PATH] += size;
    return 0;
}
static int field_part(llhttp_t *parser, const char *text, size_t size) {
    struct server_connection *conn = parser->data;
    if (size > sizeof(conn->field) - conn->field_length) return HPE_USER;
    memcpy(conn->field + conn->field_length, text, size);
    conn->field_length += size;
    conn->header_bytes += size;
    return conn->header_bytes <= 16384 ? 0 : HPE_USER;
}
static int value_part(llhttp_t *parser, const char *text, size_t size) {
    struct server_connection *conn = parser->data;
    if (size > sizeof(conn->value) - 1 - conn->value_length) return HPE_USER;
    memcpy(conn->value + conn->value_length, text, size);
    conn->value_length += size;
    conn->header_bytes += size;
    return conn->header_bytes <= 16384 ? 0 : HPE_USER;
}
static int header_end(llhttp_t *parser) {
    struct server_connection *conn = parser->data;
    while (conn->value_length && (conn->value[conn->value_length - 1] == ' ' ||
           conn->value[conn->value_length - 1] == '\t')) conn->value_length--;
    static const char *names[FIELD_COUNT] = { "", "", "authorization", "x-nanosync-vault-id",
        "content-type", "content-length", "x-nanosync-protocol-version",
        "x-nanosync-object-format-version",
        "x-nanosync-ciphertext-sha256", "idempotency-key", "range", "transfer-encoding", "expect",
        "x-nanosync-bootstrap-authorization", "host", "origin", "cookie", "x-nanosync-csrf", "" };
    for (size_t index = 2; index < PEER; index++) {
        if (strlen(names[index]) != conn->field_length ||
            strncasecmp(conn->field, names[index], conn->field_length)) continue;
        if (conn->lengths[index] || conn->value_length == 0) return HPE_USER;
        memcpy(conn->fields[index], conn->value, conn->value_length);
        conn->lengths[index] = conn->value_length;
    }
    conn->field_length = conn->value_length = 0;
    return 0;
}
static int headers_end(llhttp_t *parser) {
    struct server_connection *conn = parser->data;
    if (llhttp_get_upgrade(parser) || conn->lengths[TRANSFER_ENCODING] || conn->lengths[EXPECT] ||
        parser->http_major != 1 || parser->http_minor != 1 || !conn->lengths[HOST]) return HPE_USER;
    if (parser->content_length > BODY_LIMIT) {
        int object = !strncmp(conn->fields[PATH], "/v1/objects/", 12) &&
            strcmp(conn->fields[PATH], "/v1/objects/presence");
        conn->error = object ? 1 : 2;
        return HPE_USER;
    }
    const char *method = llhttp_method_name(llhttp_get_method(parser));
    conn->lengths[METHOD] = strlen(method);
    memcpy(conn->fields[METHOD], method, conn->lengths[METHOD]);
    return 0;
}
static int body_part(llhttp_t *parser, const char *text, size_t size) {
    struct server_connection *conn = parser->data;
    if (size > BODY_LIMIT - conn->body_length) return HPE_USER;
    memcpy(conn->body + conn->body_length, text, size);
    conn->body_length += size;
    return 0;
}
static int message_end(llhttp_t *parser) { (void)parser; return HPE_PAUSED; }

// Keep this state at a stable address until parsing ends: llhttp borrows its settings.
static void request_parse_init(struct request_parse *state, struct server_connection *conn) {
    llhttp_settings_init(&state->settings);
    state->settings.on_url = url_part;
    state->settings.on_header_field = field_part;
    state->settings.on_header_value = value_part;
    state->settings.on_header_value_complete = header_end;
    state->settings.on_headers_complete = headers_end;
    state->settings.on_body = body_part;
    state->settings.on_message_complete = message_end;
    llhttp_init(&state->parser, HTTP_REQUEST, &state->settings);
    state->parser.data = conn;
    state->total = 0;
}
static enum request_parse_result request_parse_feed(struct request_parse *state,
    const char *input, size_t size) {
    if (state->total > BODY_LIMIT + 32768) return REQUEST_REFUSED;
    state->total += size;
    llhttp_errno_t result = llhttp_execute(&state->parser, input, size);
    // Preserve completion precedence over the next-iteration total-budget check.
    if (result == HPE_PAUSED && llhttp_get_error_pos(&state->parser) == input + size)
        return REQUEST_COMPLETE;
    if (result != HPE_OK || state->total > BODY_LIMIT + 32768) return REQUEST_REFUSED;
    return REQUEST_NEEDS_INPUT;
}

void *nanosync_server_request(int32_t fd, uint32_t *error, uint64_t error_length) {
    if (error_length != 1) return NULL;
    *error = 0;
    struct server_connection *conn = calloc(1, sizeof(*conn));
    if (!conn) return NULL;
    conn->fd = fd;
    struct sockaddr_storage peer;
    socklen_t peer_length = sizeof(peer);
    if (getpeername(fd, (struct sockaddr *)&peer, &peer_length) ||
        getnameinfo((struct sockaddr *)&peer, peer_length, conn->fields[PEER],
                    sizeof(conn->fields[PEER]), NULL, 0, NI_NUMERICHOST)) { free(conn); return NULL; }
    conn->lengths[PEER] = strlen(conn->fields[PEER]);
    conn->body = malloc(BODY_LIMIT);
    if (!conn->body) { free(conn); return NULL; }
    struct request_parse state;
    request_parse_init(&state, conn);

    int64_t deadline = monotonic_ms() + 10000;
    char input[16384];
    for (;;) {
        if (wait_socket(fd, POLLIN, deadline)) break;
        ssize_t size = recv(fd, input, sizeof(input), MSG_DONTWAIT);
        if (size < 0 && (errno == EINTR || errno == EAGAIN)) continue;
        if (size <= 0) break;
        enum request_parse_result result = request_parse_feed(&state, input, (size_t)size);
        if (result == REQUEST_COMPLETE) return conn;
        if (result == REQUEST_REFUSED) break;
    }
    *error = conn->error;
    OPENSSL_cleanse(conn->body, conn->body_length);
    free(conn->body);
    OPENSSL_cleanse(conn, sizeof(*conn));
    free(conn);
    return NULL;
}
int32_t nanosync_server_field(void *handle, uint32_t index, char *out, uint64_t capacity) {
    struct server_connection *conn = handle;
    if (index >= FIELD_COUNT || conn->lengths[index] > capacity) return -EINVAL;
    memcpy(out, conn->fields[index], conn->lengths[index]);
    return conn->lengths[index];
}
int64_t nanosync_server_body(void *handle, unsigned char *out, uint64_t capacity) {
    struct server_connection *conn = handle;
    if (conn->body_length > capacity) return -EINVAL;
    memcpy(out, conn->body, conn->body_length);
    return conn->body_length;
}
static int send_before(int fd, const unsigned char *data, uint64_t size, int64_t deadline) {
    while (size) {
        int result = wait_socket(fd, POLLOUT, deadline);
        if (result) return result;
        ssize_t written = send(fd, data, size, MSG_DONTWAIT | MSG_NOSIGNAL);
        if (written < 0 && (errno == EINTR || errno == EAGAIN)) continue;
        if (written <= 0) return -EIO;
        data += written;
        size -= written;
    }
    return 0;
}
int32_t nanosync_server_reply(int32_t fd, const unsigned char *data, uint64_t size) {
    return send_before(fd, data, size, monotonic_ms() + 10000);
}

int32_t nanosync_server_file_reply(int32_t fd, int32_t file, uint64_t length,
    uint64_t start, uint64_t end, const unsigned char *header, uint64_t header_length) {
    _Static_assert(sizeof(off_t) >= 8, "positioned reads require 64-bit off_t");
    if (length <= 8388608 || length > 67108864 || start > end || end > length) return -EINVAL;
    struct stat info;
    if (fstat(file, &info)) return -errno;
    if (!S_ISREG(info.st_mode) || info.st_uid != geteuid() || info.st_nlink != 1 ||
        (info.st_mode & 07777) != 0600 || info.st_size < 0 || (uint64_t)info.st_size != length)
        return -EIO;
    int64_t deadline = monotonic_ms() + 10000;
    int result = send_before(fd, header, header_length, deadline);
    unsigned char buffer[65536];
    while (!result && start < end) {
        size_t take = end - start;
        if (take > sizeof(buffer)) take = sizeof(buffer);
        if (stopping) return -ECANCELED;
        ssize_t size = pread(file, buffer, take, (off_t)start);
        if (size < 0 && errno == EINTR) continue;
        if (size <= 0) return size ? -errno : -EIO;
        result = send_before(fd, buffer, (uint64_t)size, deadline);
        start += (uint64_t)size;
    }
    return result;
}

void nanosync_server_connection_close(void *handle) {
    struct server_connection *conn = handle;
    OPENSSL_cleanse(conn->body, conn->body_length);
    free(conn->body);
    OPENSSL_cleanse(conn, sizeof(*conn));
    free(conn);
}

#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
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
#include "stop.h"

#define BODY_LIMIT 8388608
_Static_assert(BODY_LIMIT <= UINT32_MAX, "body capacity fits");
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
    uint32_t body_capacity;
    uint32_t range_empty;
    uint16_t unselected_header;
    uint16_t index_hints;
};
struct request_parse {
    llhttp_settings_t settings;
    llhttp_t parser;
    size_t total;
};
enum request_parse_result { REQUEST_NEEDS_INPUT, REQUEST_COMPLETE, REQUEST_REFUSED };
static volatile sig_atomic_t stopping;
static void stop_server(int signal) { (void)signal; stopping = 1; }
int nanosync_server_stop_requested(void) { return stopping != 0; }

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
        fd = socket(address->ai_family, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
        if (fd < 0) { error = errno; continue; }
        int reuse = 1;
        if (!setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &reuse, sizeof(reuse)) &&
            !bind(fd, address->ai_addr, address->ai_addrlen) && !listen(fd, 16)) break;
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
// Match only the validated object paths in server.blood, including its query stripping.
static int object_path(const char *path) {
    static const char *prefixes[] = {
        "/v1/objects/chunk/", "/v1/objects/manifest/", "/v1/objects/revision-private/"
    };
    for (size_t index = 0; index < sizeof(prefixes) / sizeof(*prefixes); index++) {
        size_t prefix = strlen(prefixes[index]);
        if (strncmp(path, prefixes[index], prefix)) continue;
        const char *id = path + prefix;
        if (strcspn(id, "?") != 64) return 0;
        for (size_t digit = 0; digit < 64; digit++)
            if (!((id[digit] >= '0' && id[digit] <= '9') ||
                  (id[digit] >= 'a' && id[digit] <= 'f'))) return 0;
        return 1;
    }
    return 0;
}

static int download_path(llhttp_t *parser, const char *path) {
    return llhttp_get_method(parser) == HTTP_GET && object_path(path);
}

// Only measured initial navigation names; Blood ignores these inert hints.
static int index_navigation_hint(struct server_connection *conn) {
    static const char *names[] = { "accept", "accept-encoding", "accept-language", "connection",
        "sec-ch-ua", "sec-ch-ua-mobile", "sec-ch-ua-platform", "sec-fetch-dest",
        "sec-fetch-mode", "sec-fetch-site", "sec-fetch-user", "upgrade-insecure-requests",
        "user-agent" };
    _Static_assert(sizeof(names) / sizeof(*names) <= 16, "navigation hints fit");
    if (strcmp(conn->fields[PATH], "/admin")) return 0;
    for (unsigned index = 0; index < sizeof(names) / sizeof(*names); index++) {
        if (strlen(names[index]) != conn->field_length ||
            strncasecmp(conn->field, names[index], conn->field_length)) continue;
        uint16_t bit = UINT16_C(1) << index;
        if (conn->index_hints & bit) return 0;
        conn->index_hints |= bit;
        for (size_t offset = 0; offset < conn->value_length; offset++) {
            unsigned char byte = conn->value[offset];
            if (byte < 32 || byte >= 127) return 0;
        }
        size_t length = conn->value_length;
        while (length && conn->value[length - 1] == ' ') length--;
        if (!length) return 0;
        if (!strcmp(names[index], "connection"))
            return (length == 5 && !strncasecmp(conn->value, "close", length)) ||
                (length == 10 && !strncasecmp(conn->value, "keep-alive", length));
        return 1;
    }
    return 0;
}

static int header_end(llhttp_t *parser) {
    struct server_connection *conn = parser->data;
    int navigation_hint = index_navigation_hint(conn);
    while (conn->value_length && (conn->value[conn->value_length - 1] == ' ' ||
           conn->value[conn->value_length - 1] == '\t')) conn->value_length--;
    static const char *names[FIELD_COUNT] = { "", "", "authorization", "x-nanosync-vault-id",
        "content-type", "content-length", "x-nanosync-protocol-version",
        "x-nanosync-object-format-version",
        "x-nanosync-ciphertext-sha256", "idempotency-key", "range", "transfer-encoding", "expect",
        "x-nanosync-bootstrap-authorization", "host", "origin", "cookie", "x-nanosync-csrf", "" };
    int selected = 0;
    for (size_t index = 2; index < PEER; index++) {
        if (strlen(names[index]) != conn->field_length ||
            strncasecmp(conn->field, names[index], conn->field_length)) continue;
        selected = 1;
        if (conn->lengths[index] || (index == RANGE && conn->range_empty)) return HPE_USER;
        if (conn->value_length == 0) {
            if (index != RANGE || !download_path(parser, conn->fields[PATH])) return HPE_USER;
            conn->range_empty = 1;
        }
        memcpy(conn->fields[index], conn->value, conn->value_length);
        conn->lengths[index] = conn->value_length;
    }
    if (!selected && !navigation_hint) conn->unselected_header = 1;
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
    conn->body_capacity = (uint32_t)parser->content_length;
    const char *method = llhttp_method_name(llhttp_get_method(parser));
    conn->lengths[METHOD] = strlen(method);
    memcpy(conn->fields[METHOD], method, conn->lengths[METHOD]);
    return 0;
}
static int body_part(llhttp_t *parser, const char *text, size_t size) {
    struct server_connection *conn = parser->data;
    if (conn->body_length > conn->body_capacity ||
        size > conn->body_capacity - conn->body_length) return HPE_USER;
    if (!size) return 0;
    if (!conn->body) {
        conn->body = malloc(conn->body_capacity);
        if (!conn->body) return HPE_USER;
    }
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
static enum request_parse_result request_parse_execute(struct request_parse *state,
    const char *input, size_t size) {
    llhttp_errno_t result = llhttp_execute(&state->parser, input, size);
    // Preserve completion precedence over the next-iteration total-budget check.
    if (result == HPE_PAUSED && llhttp_get_error_pos(&state->parser) == input + size)
        return REQUEST_COMPLETE;
    if (result != HPE_OK || state->total > BODY_LIMIT + 32768) return REQUEST_REFUSED;
    return REQUEST_NEEDS_INPUT;
}

static enum request_parse_result request_parse_feed(struct request_parse *state,
    const char *input, size_t size) {
    if (state->total > BODY_LIMIT + 32768) return REQUEST_REFUSED;
    state->total += size;
    return request_parse_execute(state, input, size);
}

// Private framing admission only: no authority, stage or acknowledgement.
enum admission_phase { ADMISSION_HEADERS, ADMISSION_PAUSED, ADMISSION_BODY, ADMISSION_DONE };
struct admission_state {
    const char *tail;
    size_t tail_size;
    enum admission_phase phase;
};
struct request_admission {
    struct request_parse parse;
    struct admission_state state;
};
enum admission_result { ADMISSION_INPUT, ADMISSION_READY, ADMISSION_COMPLETE, ADMISSION_REFUSED };

static int admission_candidate(llhttp_t *parser) {
    struct server_connection *conn = parser->data;
    if (llhttp_get_method(parser) != HTTP_PUT || !object_path(conn->fields[PATH]) ||
        !conn->body_capacity) return 0;
    char canonical[16];
    snprintf(canonical, sizeof(canonical), "%u", conn->body_capacity);
    return !strcmp(canonical, conn->fields[CONTENT_LENGTH]);
}

static int admission_headers_end(llhttp_t *parser) {
    int result = headers_end(parser);
    if (result) return result;
    return admission_candidate(parser) ? HPE_PAUSED : 0;
}

// Unused in production until a separately reviewed authenticated handoff exists.
static __attribute__((unused)) void request_admission_init(struct request_admission *owner,
    struct server_connection *conn) {
    request_parse_init(&owner->parse, conn);
    owner->parse.settings.on_headers_complete = admission_headers_end;
    owner->state = (struct admission_state){ .phase = ADMISSION_HEADERS };
}

static enum admission_result admission_result(struct admission_state *owner,
    enum request_parse_result result) {
    if (result == REQUEST_NEEDS_INPUT) return ADMISSION_INPUT;
    owner->phase = ADMISSION_DONE;
    return result == REQUEST_COMPLETE ? ADMISSION_COMPLETE : ADMISSION_REFUSED;
}

// The caller retains this input unchanged until resume or disposal; no body copy is made.
static enum admission_result admission_feed(struct request_parse *parse,
    struct admission_state *owner, const char *input, size_t size) {
    if (owner->phase == ADMISSION_PAUSED || owner->phase == ADMISSION_DONE)
        return ADMISSION_REFUSED;
    enum request_parse_result result = request_parse_feed(parse, input, size);
    if (owner->phase == ADMISSION_HEADERS &&
        llhttp_get_errno(&parse->parser) == HPE_PAUSED &&
        admission_candidate(&parse->parser)) {
        const char *position = llhttp_get_error_pos(&parse->parser);
        if (position < input || position > input + size) {
            owner->phase = ADMISSION_DONE;
            return ADMISSION_REFUSED;
        }
        owner->tail = position;
        owner->tail_size = (size_t)(input + size - position);
        owner->phase = ADMISSION_PAUSED;
        return ADMISSION_READY;
    }
    return admission_result(owner, result);
}

static enum admission_result admission_resume(struct request_parse *parse,
    struct admission_state *owner) {
    if (owner->phase != ADMISSION_PAUSED) return ADMISSION_REFUSED;
    const char *tail = owner->tail;
    size_t size = owner->tail_size;
    owner->tail = NULL;
    owner->tail_size = 0;
    owner->phase = ADMISSION_BODY;
    llhttp_resume(&parse->parser);
    // These bytes were counted at receipt; resubmit only llhttp's unread suffix, once.
    return admission_result(owner, request_parse_execute(parse, tail, size));
}

static __attribute__((unused)) enum admission_result request_admission_feed(
    struct request_admission *owner, const char *input, size_t size) {
    return admission_feed(&owner->parse, &owner->state, input, size);
}

static __attribute__((unused)) enum admission_result request_admission_resume(
    struct request_admission *owner) {
    return admission_resume(&owner->parse, &owner->state);
}

static struct server_connection *request_new(int fd) {
    struct server_connection *conn = calloc(1, sizeof(*conn));
    if (!conn) return NULL;
    conn->fd = fd;
    struct sockaddr_storage peer;
    socklen_t peer_length = sizeof(peer);
    if (getpeername(fd, (struct sockaddr *)&peer, &peer_length) ||
        getnameinfo((struct sockaddr *)&peer, peer_length, conn->fields[PEER],
                    sizeof(conn->fields[PEER]), NULL, 0, NI_NUMERICHOST)) {
        OPENSSL_cleanse(conn, sizeof(*conn));
        free(conn);
        return NULL;
    }
    conn->lengths[PEER] = strlen(conn->fields[PEER]);
    return conn;
}

void *nanosync_server_request(int32_t fd, uint32_t *error, uint64_t error_length) {
    if (error_length != 1) return NULL;
    *error = 0;
    struct server_connection *conn = request_new(fd);
    if (!conn) return NULL;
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
    if (conn->body) OPENSSL_cleanse(conn->body, conn->body_length);
    free(conn->body);
    OPENSSL_cleanse(conn, sizeof(*conn));
    free(conn);
    return NULL;
}
int32_t nanosync_server_field(void *handle, uint32_t index, char *out, uint64_t capacity) {
    struct server_connection *conn = handle;
    // Synthetic field 19 carries typed empty-Range presence, not substituted header text.
    if (index == FIELD_COUNT) {
        if (!conn->range_empty) return 0;
        if (capacity < 1) return -EINVAL;
        out[0] = '1';
        return 1;
    }
    if (index >= FIELD_COUNT || conn->lengths[index] > capacity) return -EINVAL;
    if (conn->lengths[index]) memcpy(out, conn->fields[index], conn->lengths[index]);
    return conn->lengths[index];
}
// Borrows a completed accumulator; reports parsed bytes, never a claimed header length.
int64_t nanosync_server_body_length(void *handle) {
    const struct server_connection *conn = handle;
    return (int64_t)conn->body_length;
}
int64_t nanosync_server_body(void *handle, unsigned char *out, uint64_t capacity) {
    struct server_connection *conn = handle;
    if (conn->body_length > capacity) return -EINVAL;
    if (conn->body_length) memcpy(out, conn->body, conn->body_length);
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

enum file_write_result { FILE_WRITE_DONE, FILE_WRITE_MORE };
struct file_write {
    int fd, file;
    const unsigned char *header;
    uint64_t header_length, header_offset, next, end;
    size_t chunk_length, chunk_offset;
    int64_t deadline;
    int result;
    unsigned char chunk[65536];
};

// Borrows the verified file and header; neither may change or close until completion/abort.
static int file_write_init(struct file_write *cursor, int fd, int file, uint64_t length,
    uint64_t start, uint64_t end, const unsigned char *header, uint64_t header_length) {
    _Static_assert(sizeof(off_t) >= 8, "positioned reads require 64-bit off_t");
    if (!((length >= 97 && length <= 4194400) || length > 8388608) ||
        length > 67108864 || start > end || end > length) return -EINVAL;
    struct stat info;
    if (fstat(file, &info)) return -errno;
    if (!S_ISREG(info.st_mode) || info.st_uid != geteuid() || info.st_nlink != 1 ||
        (info.st_mode & 07777) != 0600 || info.st_size < 0 || (uint64_t)info.st_size != length)
        return -EIO;
    *cursor = (struct file_write){ .fd = fd, .file = file, .header = header,
        .header_length = header_length, .next = start, .end = end,
        .deadline = monotonic_ms() + 10000, .result = FILE_WRITE_MORE };
    return 0;
}

// At most one send or pread per call; regular-file pread can still block on storage.
static int file_write_step(struct file_write *cursor) {
    if (cursor->result != FILE_WRITE_MORE) return cursor->result;
    int64_t now = monotonic_ms();
    if (now < 0) return cursor->result = -EIO;
    if (stopping) return cursor->result = -ECANCELED;
    if (now >= cursor->deadline) return cursor->result = -ETIMEDOUT;
    int header = cursor->header_offset < cursor->header_length;
    if (!header && cursor->chunk_offset == cursor->chunk_length && cursor->next < cursor->end) {
        size_t take = cursor->end - cursor->next;
        if (take > sizeof(cursor->chunk)) take = sizeof(cursor->chunk);
        ssize_t size = pread(cursor->file, cursor->chunk, take, (off_t)cursor->next);
        if (size < 0 && errno == EINTR) return FILE_WRITE_MORE;
        if (size <= 0) return cursor->result = size ? -errno : -EIO;
        cursor->next += (uint64_t)size;
        cursor->chunk_length = (size_t)size;
        cursor->chunk_offset = 0;
        return FILE_WRITE_MORE;
    }
    const unsigned char *data = header ? cursor->header + cursor->header_offset
        : cursor->chunk + cursor->chunk_offset;
    uint64_t remaining = header ? cursor->header_length - cursor->header_offset
        : cursor->chunk_length - cursor->chunk_offset;
    if (!remaining) return cursor->result = FILE_WRITE_DONE;
    ssize_t written = send(cursor->fd, data, remaining, MSG_DONTWAIT | MSG_NOSIGNAL);
    if (written < 0 && (errno == EINTR || errno == EAGAIN)) return FILE_WRITE_MORE;
    if (written <= 0) return cursor->result = -EIO;
    if (header) cursor->header_offset += (uint64_t)written;
    else cursor->chunk_offset += (size_t)written;
    if (cursor->header_offset == cursor->header_length && cursor->next == cursor->end &&
        cursor->chunk_offset == cursor->chunk_length) cursor->result = FILE_WRITE_DONE;
    return cursor->result;
}

int32_t nanosync_server_file_reply(int32_t fd, int32_t file, uint64_t length,
    uint64_t start, uint64_t end, const unsigned char *header, uint64_t header_length) {
    struct file_write cursor;
    int result = file_write_init(&cursor, fd, file, length, start, end, header, header_length);
    if (result) return result;
    do {
        result = wait_socket(fd, POLLOUT, cursor.deadline);
        if (result) return result;
        result = file_write_step(&cursor);
    } while (result == FILE_WRITE_MORE);
    return result;
}

void nanosync_server_connection_close(void *handle) {
    struct server_connection *conn = handle;
    if (conn->body) OPENSSL_cleanse(conn->body, conn->body_length);
    free(conn->body);
    OPENSSL_cleanse(conn, sizeof(*conn));
    free(conn);
}

#define RECEIVE_SLOTS 2
#define RECEIVE_SCRATCH 16384
#define FILE_HEADER_LIMIT 4096
// Explicit worst-case heap ceiling, excluding allocator overhead; one body allocation per request.
#define RECEIVE_HEAP_LIMIT \
    (sizeof(struct ingress) + RECEIVE_SLOTS * (BODY_LIMIT + sizeof(struct server_connection)))
struct receive_slot {
    struct server_connection *conn;
    struct request_parse parse;
    int64_t deadline;
    enum request_parse_result terminal;
    int failed_fd; // Allocation failure still owns a deferred malformed completion.
};
struct ingress {
    int listener; // Borrowed; accepted slots and an admitted file reply are owned.
    unsigned cursor;
    int64_t tick;
    struct receive_slot slots[RECEIVE_SLOTS];
    int writing;
    struct file_write write;
    unsigned char header[FILE_HEADER_LIMIT];
};
_Static_assert(RECEIVE_HEAP_LIMIT <= 17 * 1024 * 1024, "receive aggregate cap");

// Private sink ownership transfers only on successful stream_begin. Its stable context and
// borrowed disk must outlive close/abort; dispose must abort, never publish, exactly once.
enum ingress_stream_result {
    INGRESS_STREAM_INPUT, INGRESS_STREAM_COMPLETE, INGRESS_STREAM_FAILED,
    INGRESS_STREAM_EOF_REPLY
};
struct ingress_sink {
    void *context;
    int (*append)(void *, const unsigned char *, size_t);
    int (*dispose)(void *);
    size_t expected, received;
    int error;
    enum ingress_stream_result terminal;
};

// Exclusive private owner; keep at a stable address until close, never mix with public next.
// Its scratch replaces (not supplements) next's stack read buffer. No fd escapes at READY.
struct ingress_handoff {
    struct ingress *owner;
    struct admission_state state;
    int slot;
    struct ingress_sink sink;
    char input[RECEIVE_SCRATCH];
};

static void ingress_handoff_release(struct ingress_handoff *handoff) {
    if (handoff->sink.dispose) {
        int result = handoff->sink.dispose(handoff->sink.context);
        if (!handoff->sink.error) handoff->sink.error = result;
        handoff->sink.dispose = NULL;
    }
    OPENSSL_cleanse(handoff->input, sizeof(handoff->input));
    OPENSSL_cleanse(&handoff->state, sizeof(handoff->state));
    handoff->slot = -1;
}

static void ingress_file_close(struct ingress *owner) {
    if (owner->writing) {
        close(owner->write.fd);
        close(owner->write.file);
    }
    owner->writing = 0;
    OPENSSL_cleanse(&owner->write, sizeof(owner->write));
    OPENSSL_cleanse(owner->header, sizeof(owner->header));
}

// Success alone transfers both exact descriptors; no bytes are written during admission.
int32_t nanosync_server_ingress_file(void *handle, int32_t fd, int32_t file, uint64_t length,
    uint64_t start, uint64_t end, const unsigned char *header, uint64_t header_length) {
    struct ingress *owner = handle;
    if (owner->writing) return -EBUSY;
    if (fd < 0 || file < 0 || fd == file || fd == owner->listener ||
        !header || !header_length || header_length > sizeof(owner->header)) return -EINVAL;
    for (unsigned index = 0; index < RECEIVE_SLOTS; index++) {
        struct receive_slot *slot = &owner->slots[index];
        int pending = slot->conn ? slot->conn->fd : slot->failed_fd;
        if ((slot->conn || slot->terminal == REQUEST_REFUSED) &&
            (pending == fd || pending == file)) return -EINVAL;
    }
    int type;
    socklen_t type_length = sizeof(type);
    if (getsockopt(fd, SOL_SOCKET, SO_TYPE, &type, &type_length)) return -errno;
    if (type != SOCK_STREAM) return -EINVAL;
    int64_t now = monotonic_ms();
    if (stopping || now < 0) return stopping ? -ECANCELED : -EIO;
    int result = file_write_init(&owner->write, fd, file, length, start, end,
        owner->header, header_length);
    if (result) return result;
    memcpy(owner->header, header, header_length);
    owner->writing = 1;
    return 0;
}
int32_t nanosync_server_ingress_writing(void *handle) {
    return ((struct ingress *)handle)->writing;
}

static void ingress_clear(struct ingress *owner) {
    ingress_file_close(owner);
    for (unsigned index = 0; index < RECEIVE_SLOTS; index++) {
        struct receive_slot *slot = &owner->slots[index];
        if (slot->conn) {
            close(slot->conn->fd);
            nanosync_server_connection_close(slot->conn);
        } else if (slot->terminal == REQUEST_REFUSED) close(slot->failed_fd);
        OPENSSL_cleanse(slot, sizeof(*slot));
    }
}
void *nanosync_server_ingress_open(int32_t listener) {
    int flags = fcntl(listener, F_GETFL);
    int64_t now = monotonic_ms();
    if (flags < 0 || now < 0 || fcntl(listener, F_SETFL, flags | O_NONBLOCK)) return NULL;
    struct ingress *owner = calloc(1, sizeof(*owner));
    if (!owner) return NULL;
    owner->listener = listener;
    owner->tick = now + 1000;
    return owner;
}
void nanosync_server_ingress_close(void *handle) {
    struct ingress *owner = handle;
    ingress_clear(owner);
    OPENSSL_cleanse(owner, sizeof(*owner));
    free(owner);
}

// One terminal fd transfers to the caller even on parse failure; NULL never exposes a partial body.
static void *ingress_take(struct ingress *owner, unsigned index, int complete, int64_t *out) {
    struct receive_slot *slot = &owner->slots[index];
    struct server_connection *conn = slot->conn;
    out[0] = conn ? conn->fd : slot->failed_fd;
    out[1] = conn ? conn->error : 0;
    OPENSSL_cleanse(slot, sizeof(*slot));
    owner->cursor = (index + 1) % RECEIVE_SLOTS;
    if (complete) return conn;
    if (conn) nanosync_server_connection_close(conn);
    return NULL;
}

static __attribute__((unused)) int ingress_handoff_open(struct ingress_handoff *handoff,
    int listener) {
    memset(handoff, 0, sizeof(*handoff));
    handoff->slot = -1;
    handoff->owner = nanosync_server_ingress_open(listener);
    return handoff->owner ? 0 : -EIO;
}

static __attribute__((unused)) void ingress_handoff_close(struct ingress_handoff *handoff) {
    ingress_handoff_release(handoff);
    if (handoff->owner) nanosync_server_ingress_close(handoff->owner);
    handoff->owner = NULL;
}

// Explicit disposal transfers nothing, including on a second abort.
static __attribute__((unused)) int ingress_handoff_abort(struct ingress_handoff *handoff) {
    if (handoff->slot < 0) return -EINVAL;
    struct receive_slot *slot = &handoff->owner->slots[handoff->slot];
    close(slot->conn->fd);
    nanosync_server_connection_close(slot->conn);
    OPENSSL_cleanse(slot, sizeof(*slot));
    ingress_handoff_release(handoff);
    return 0;
}

static enum request_parse_result admission_terminal(enum admission_result result) {
    if (result == ADMISSION_COMPLETE) return REQUEST_COMPLETE;
    return result == ADMISSION_INPUT ? REQUEST_NEEDS_INPUT : REQUEST_REFUSED;
}

static __attribute__((unused)) int ingress_handoff_resume(struct ingress_handoff *handoff) {
    if (handoff->slot < 0 || handoff->sink.append ||
        handoff->state.phase != ADMISSION_PAUSED) return -EINVAL;
    struct receive_slot *slot = &handoff->owner->slots[handoff->slot];
    int64_t now = monotonic_ms();
    if (stopping || now < 0) {
        ingress_clear(handoff->owner);
        ingress_handoff_release(handoff);
        return stopping ? -ECANCELED : -EIO;
    }
    if (now >= slot->deadline) {
        slot->terminal = REQUEST_REFUSED;
        ingress_handoff_release(handoff);
        return -ETIMEDOUT;
    }
    // The same parser resumes in place; later body completion cannot become header-ready.
    slot->parse.settings.on_headers_complete = headers_end;
    slot->terminal = admission_terminal(admission_resume(&slot->parse, &handoff->state));
    ingress_handoff_release(handoff);
    return 0;
}

// Only body/message callbacks run in this scope, after ordinary eligible headers paused.
// Never alias conn->body or depend on connection/context layout. Restore before returning.
static int ingress_stream_body(llhttp_t *parser, const char *text, size_t size) {
    struct ingress_sink *sink = parser->data;
    if (size > RECEIVE_SCRATCH || sink->received > sink->expected ||
        size > sink->expected - sink->received) {
        sink->error = -EFBIG;
        return HPE_USER;
    }
    if (!size) return 0;
    sink->error = sink->append(sink->context, (const unsigned char *)text, size);
    if (sink->error) return HPE_USER;
    sink->received += size;
    return 0;
}

// Test-only caller choice, not authorization. Rejection leaves the sink caller-owned.
// Success owns its disposal even on later parse failure; completion retains both resources
// until private abort/close. No buffered Request, write transaction, reply or publication.
static __attribute__((unused)) int ingress_stream_begin(struct ingress_handoff *handoff,
    void *context, int (*append)(void *, const unsigned char *, size_t),
    int (*dispose)(void *)) {
    if (!handoff->owner || handoff->slot < 0 || handoff->sink.append ||
        handoff->state.phase != ADMISSION_PAUSED || !context || !append || !dispose)
        return -EINVAL;
    struct receive_slot *slot = &handoff->owner->slots[handoff->slot];
    handoff->sink = (struct ingress_sink){ .context = context, .append = append,
        .dispose = dispose, .expected = slot->conn->body_capacity };
    return 0;
}

static enum ingress_stream_result ingress_stream_fail(struct ingress_handoff *handoff,
    int error) {
    handoff->sink.error = error;
    handoff->sink.terminal = INGRESS_STREAM_FAILED;
    ingress_handoff_abort(handoff);
    return INGRESS_STREAM_FAILED;
}

// One bounded nonblocking receive per step; while selected, no other slot uses this scratch.
static enum ingress_stream_result ingress_stream_step_with_eof_reply(
    struct ingress_handoff *handoff, int retain_clean_eof) {
    struct ingress_sink *sink = &handoff->sink;
    if (!sink->append || handoff->slot < 0) return INGRESS_STREAM_FAILED;
    struct receive_slot *slot = &handoff->owner->slots[handoff->slot];
    int64_t now = monotonic_ms();
    if (stopping) return ingress_stream_fail(handoff, -ECANCELED);
    if (now < 0) return ingress_stream_fail(handoff, -EIO);
    if (now >= slot->deadline) return ingress_stream_fail(handoff, -ETIMEDOUT);
    if (sink->terminal == INGRESS_STREAM_COMPLETE ||
        sink->terminal == INGRESS_STREAM_EOF_REPLY) return sink->terminal;
    int paused = handoff->state.phase == ADMISSION_PAUSED;
    ssize_t size = 0;
    if (!paused) {
        size = recv(slot->conn->fd, handoff->input, RECEIVE_SCRATCH, MSG_DONTWAIT);
        if (size < 0 && (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK))
            return INGRESS_STREAM_INPUT;
        // Only recv EOF retains the owned slot for a reply; parser/sink errors still abort.
        if (!size && retain_clean_eof && sink->received < sink->expected) {
            sink->error = -EBADMSG;
            sink->terminal = INGRESS_STREAM_EOF_REPLY;
            return sink->terminal;
        }
        if (size <= 0) return ingress_stream_fail(handoff, size ? -errno : -EBADMSG);
    }
    void *saved_data = slot->parse.parser.data;
    llhttp_data_cb saved_body = slot->parse.settings.on_body;
    slot->parse.parser.data = sink;
    slot->parse.settings.on_body = ingress_stream_body;
    enum request_parse_result result = paused
        ? admission_terminal(admission_resume(&slot->parse, &handoff->state))
        : request_parse_feed(&slot->parse, handoff->input, (size_t)size);
    slot->parse.parser.data = saved_data;
    slot->parse.settings.on_body = saved_body;
    OPENSSL_cleanse(handoff->input, sizeof(handoff->input));
    if (result == REQUEST_REFUSED)
        return ingress_stream_fail(handoff, sink->error ? sink->error : -EBADMSG);
    if (result == REQUEST_COMPLETE) {
        if (sink->received != sink->expected) return ingress_stream_fail(handoff, -EBADMSG);
        sink->terminal = INGRESS_STREAM_COMPLETE;
    }
    return sink->terminal;
}

// Existing private callers keep strict close-on-EOF disposal.
static __attribute__((unused)) enum ingress_stream_result ingress_stream_step(
    struct ingress_handoff *handoff) {
    return ingress_stream_step_with_eof_reply(handoff, 0);
}

extern int64_t nanosync_server_asset(const char *path, unsigned char *out, uint64_t capacity);

static int index_host(const char *host) {
    size_t label = 0;
    unsigned char prior = 0;
    for (; *host && *host != ':'; host++) {
        unsigned char byte = *host;
        int alnum = (byte >= 'a' && byte <= 'z') || (byte >= 'A' && byte <= 'Z') ||
            (byte >= '0' && byte <= '9');
        if (byte == '.') {
            if (!label || prior == '-') return 0;
            label = 0;
        } else {
            if ((!alnum && byte != '-') || (!label && byte == '-') || ++label > 63) return 0;
        }
        prior = byte;
    }
    if (!label || prior == '-') return 0;
    if (!*host) return 1;
    unsigned port = 0;
    const char *start = ++host;
    for (; *host; host++) {
        if (*host < '0' || *host > '9' || host - start >= 5) return 0;
        port = port * 10 + (unsigned)(*host - '0');
    }
    return host != start && port > 0 && port <= 65535;
}

// Exact bodyless reads only; Blood retains all head/browser authority checks.
static int ingress_plain_read(const struct receive_slot *slot) {
    const struct server_connection *conn = slot->conn;
    if (slot->terminal != REQUEST_COMPLETE || strcmp(conn->fields[METHOD], "GET") ||
        conn->body_length) return 0;
    int index_page = !strcmp(conn->fields[PATH], "/admin");
    if (index_page) {
        // shortcut: only the small embedded index, revisit admission if it grows beyond 4 KiB.
        int64_t size = nanosync_server_asset("/admin", NULL, 0);
        if (size <= 0 || size > 4096 || conn->unselected_header ||
            !index_host(conn->fields[HOST])) return 0;
    }
    int head = !strcmp(conn->fields[PATH], "/v1/head");
    int browser_read = !strcmp(conn->fields[PATH], "/admin/api/session") ||
        !strcmp(conn->fields[PATH], "/admin/api/activity");
    if (head) {
        if (!conn->lengths[AUTHORIZATION]) return 0;
    } else if (browser_read) {
        if (!conn->lengths[COOKIE]) return 0;
    } else if (!index_page && strcmp(conn->fields[PATH], "/v1/health") &&
               strcmp(conn->fields[PATH], "/v1/capabilities")) return 0;
    for (unsigned index = AUTHORIZATION; index < PEER; index++) {
        if (index == HOST || (head && (index == AUTHORIZATION || index == VAULT)) ||
            (browser_read && (index == ORIGIN || index == COOKIE || index == CSRF)) ||
            (index_page && (index == ORIGIN || index == COOKIE))) continue;
        if (browser_read && index == CONTENT_TYPE &&
            !strcmp(conn->fields[index], "application/json")) continue;
        if (index == CONTENT_LENGTH && !strcmp(conn->fields[index], "0")) continue;
        if (conn->lengths[index]) return 0;
    }
    // Keep Blood UTF-8 decode errors deferred, including admitted authority fields.
    for (unsigned index = AUTHORIZATION; index <= PEER; index++)
        for (size_t offset = 0; offset < conn->lengths[index]; offset++)
            if ((unsigned char)conn->fields[index][offset] >= 128) return 0;
    return 1;
}

static void *ingress_next(struct ingress *owner, int64_t *out, uint64_t length,
    char *input, struct ingress_handoff *handoff) {
    if (length != 2) { ingress_clear(owner); return NULL; }
    out[0] = -EIO;
    out[1] = 0;
    for (;;) {
        int64_t now = monotonic_ms();
        if (stopping || now < 0) {
            out[0] = stopping ? -ECANCELED : -EIO;
            ingress_clear(owner);
            return NULL;
        }
        // An absolute tick survives fragmented progress and calls returning terminal requests.
        if (now >= owner->tick) {
            owner->tick = now + 1000;
            out[0] = -EAGAIN;
            return NULL;
        }
        int64_t wake = owner->tick;
        if (owner->writing) {
            if (now >= owner->write.deadline) {
                ingress_file_close(owner);
                out[0] = -EAGAIN;
                return NULL;
            }
            if (owner->write.deadline < wake) wake = owner->write.deadline;
        }
        struct pollfd polls[RECEIVE_SLOTS + 2];
        int vacant = -1;
        for (unsigned offset = 0; offset < RECEIVE_SLOTS; offset++) {
            unsigned index = (owner->cursor + offset) % RECEIVE_SLOTS;
            struct receive_slot *slot = &owner->slots[index];
            polls[index] = (struct pollfd){ .fd = -1, .events = POLLIN };
            if (!slot->conn && slot->terminal == REQUEST_NEEDS_INPUT) { vacant = (int)index; continue; }
            if (slot->terminal == REQUEST_NEEDS_INPUT && now >= slot->deadline) {
                slot->terminal = REQUEST_REFUSED;
                if (handoff && handoff->slot == (int)index) ingress_handoff_release(handoff);
            }
            if (slot->terminal != REQUEST_NEEDS_INPUT) {
                if (!owner->writing || ingress_plain_read(slot))
                    return ingress_take(owner, index, slot->terminal == REQUEST_COMPLETE, out);
                continue;
            }
            if (handoff && handoff->slot == (int)index) {
                out[0] = -EINPROGRESS; // Private READY, not a descriptor transfer.
                return NULL;
            }
            polls[index].fd = slot->conn->fd;
            if (slot->deadline < wake) wake = slot->deadline;
        }
        polls[RECEIVE_SLOTS] = (struct pollfd){ .fd = vacant < 0 ? -1 : owner->listener, .events = POLLIN };
        polls[RECEIVE_SLOTS + 1] = (struct pollfd){
            .fd = owner->writing ? owner->write.fd : -1, .events = POLLOUT };
        int ready = poll(polls, RECEIVE_SLOTS + 2, (int)(wake - now));
        if (ready < 0) {
            if (errno == EINTR) continue;
            out[0] = -errno;
            ingress_clear(owner);
            return NULL;
        }
        if (!ready) continue;
        if (polls[RECEIVE_SLOTS + 1].revents) {
            int result = file_write_step(&owner->write);
            if (result != FILE_WRITE_MORE) {
                ingress_file_close(owner);
                out[0] = -EAGAIN;
                return NULL;
            }
        }
        // One bounded read per slot per round; rotate priority after every terminal handoff.
        for (unsigned offset = 0; offset < RECEIVE_SLOTS; offset++) {
            unsigned index = (owner->cursor + offset) % RECEIVE_SLOTS;
            struct receive_slot *slot = &owner->slots[index];
            if (!polls[index].revents) continue;
            now = monotonic_ms();
            if (stopping || now < 0 || now >= owner->tick) break;
            if (now >= slot->deadline) {
                if (!owner->writing) return ingress_take(owner, index, 0, out);
                slot->terminal = REQUEST_REFUSED;
                continue;
            }
            ssize_t size = recv(slot->conn->fd, input, RECEIVE_SCRATCH, MSG_DONTWAIT);
            if (size < 0 && errno == EINTR) continue;
            if (size < 0 && (errno == EAGAIN || errno == EWOULDBLOCK) &&
                !(polls[index].revents & (POLLERR | POLLHUP | POLLNVAL))) continue;
            if (size <= 0) {
                if (!owner->writing) return ingress_take(owner, index, 0, out);
                slot->terminal = REQUEST_REFUSED;
                continue;
            }
            enum request_parse_result result;
            if (handoff) {
                handoff->state.phase = slot->parse.settings.on_headers_complete == admission_headers_end
                    ? ADMISSION_HEADERS : ADMISSION_BODY;
                enum admission_result admitted = admission_feed(&slot->parse, &handoff->state,
                    input, (size_t)size);
                if (admitted == ADMISSION_READY) {
                    handoff->slot = (int)index;
                    out[0] = -EINPROGRESS;
                    return NULL;
                }
                result = admission_terminal(admitted);
            } else result = request_parse_feed(&slot->parse, input, (size_t)size);
            OPENSSL_cleanse(input, RECEIVE_SCRATCH);
            slot->terminal = result;
            if (result != REQUEST_NEEDS_INPUT && (!owner->writing || ingress_plain_read(slot)))
                return ingress_take(owner, index, result == REQUEST_COMPLETE, out);
        }
        if (stopping) continue;
        if (polls[RECEIVE_SLOTS].revents) {
            if (!(polls[RECEIVE_SLOTS].revents & POLLIN)) {
                ingress_clear(owner);
                return NULL;
            }
            int fd = accept(owner->listener, NULL, NULL);
            if (fd < 0) {
                if (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK) continue;
                out[0] = -errno;
                ingress_clear(owner);
                return NULL;
            }
            int64_t admitted = monotonic_ms();
            int flags = fcntl(fd, F_GETFL);
            if (flags < 0 || admitted < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) ||
                fcntl(fd, F_SETFD, FD_CLOEXEC)) {
                close(fd);
                ingress_clear(owner);
                return NULL;
            }
            struct receive_slot *slot = &owner->slots[vacant];
            slot->conn = request_new(fd);
            if (!slot->conn) {
                if (owner->writing) {
                    slot->failed_fd = fd;
                    slot->terminal = REQUEST_REFUSED;
                    continue;
                }
                // Allocation/peer capture failures retain the old malformed classification.
                out[0] = fd;
                owner->cursor = ((unsigned)vacant + 1) % RECEIVE_SLOTS;
                return NULL;
            }
            slot->deadline = admitted + 10000;
            request_parse_init(&slot->parse, slot->conn);
            if (handoff) slot->parse.settings.on_headers_complete = admission_headers_end;
        }
    }
}

void *nanosync_server_ingress_next(void *handle, int64_t *out, uint64_t length) {
    char input[RECEIVE_SCRATCH];
    return ingress_next(handle, out, length, input, NULL);
}

// READY retains the socket/connection and one borrowed scratch suffix until disposition.
static __attribute__((unused)) void *ingress_handoff_next(struct ingress_handoff *handoff,
    int64_t *out) {
    if (handoff->sink.append) {
        // A selected stream can never escape as an empty/partial buffered Request.
        out[0] = -EBUSY;
        out[1] = 0;
        return NULL;
    }
    void *result = ingress_next(handoff->owner, out, 2, handoff->input, handoff);
    if (handoff->slot >= 0 && !handoff->owner->slots[handoff->slot].conn)
        ingress_handoff_release(handoff);
    return result;
}

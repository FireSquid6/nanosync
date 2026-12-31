#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <llhttp.h>
#include <poll.h>
#include <stdint.h>
#include <string.h>
#include <strings.h>
#include <sys/socket.h>
#include <time.h>

struct rpc_frame {
    char *body;
    size_t capacity;
    size_t written;
    char field[12];
    size_t field_length;
    char value[16];
    size_t value_length;
    size_t url_length;
    int content_type;
    int headers_complete;
};

static int rpc_url(llhttp_t *parser, const char *text, size_t length) {
    struct rpc_frame *frame = parser->data;
    static const char path[] = "/rpc";
    if (length > 4 - frame->url_length ||
        memcmp(text, path + frame->url_length, length) != 0) return HPE_USER;
    frame->url_length += length;
    return 0;
}

static int rpc_header_field(llhttp_t *parser, const char *text, size_t length) {
    struct rpc_frame *frame = parser->data;
    if (frame->headers_complete) return HPE_USER;
    if (frame->field_length + length <= sizeof(frame->field)) {
        memcpy(frame->field + frame->field_length, text, length);
    }
    frame->field_length += length;
    return 0;
}

static int rpc_header_value(llhttp_t *parser, const char *text, size_t length) {
    struct rpc_frame *frame = parser->data;
    if (frame->value_length + length <= sizeof(frame->value)) {
        memcpy(frame->value + frame->value_length, text, length);
    }
    frame->value_length += length;
    return 0;
}

static int rpc_header_end(llhttp_t *parser) {
    struct rpc_frame *frame = parser->data;
    if (frame->field_length == 12 && strncasecmp(frame->field, "content-type", 12) == 0) {
        if (frame->content_type || frame->value_length != 16 ||
            memcmp(frame->value, "application/json", 16) != 0) return HPE_USER;
        frame->content_type = 1;
    }
    frame->field_length = 0;
    frame->value_length = 0;
    return 0;
}

static int rpc_headers_end(llhttp_t *parser) {
    struct rpc_frame *frame = parser->data;
    frame->headers_complete = 1;
    return frame->url_length == 4 && frame->content_type && llhttp_get_method(parser) == HTTP_POST &&
        !llhttp_get_upgrade(parser) ? 0 : HPE_USER;
}

static int rpc_body(llhttp_t *parser, const char *text, size_t length) {
    struct rpc_frame *frame = parser->data;
    if (length > frame->capacity - frame->written) return HPE_USER;
    memcpy(frame->body + frame->written, text, length);
    frame->written += length;
    return 0;
}

static int rpc_message_end(llhttp_t *parser) {
    (void)parser;
    return HPE_PAUSED;
}

static void rpc_parser_init(llhttp_t *parser, llhttp_settings_t *settings, struct rpc_frame *frame) {
    llhttp_settings_init(settings);
    settings->on_url = rpc_url;
    settings->on_header_field = rpc_header_field;
    settings->on_header_value = rpc_header_value;
    settings->on_header_value_complete = rpc_header_end;
    settings->on_headers_complete = rpc_headers_end;
    settings->on_body = rpc_body;
    settings->on_message_complete = rpc_message_end;
    llhttp_init(parser, HTTP_REQUEST, settings);
    parser->data = frame;
}

int32_t nanosync_rpc_http_body(const char *input, uint64_t input_size, char *output, uint64_t output_size) {
    struct rpc_frame frame = { .body = output, .capacity = output_size };
    llhttp_settings_t settings;
    llhttp_t parser;
    rpc_parser_init(&parser, &settings, &frame);
    if (llhttp_execute(&parser, input, input_size) != HPE_PAUSED ||
        llhttp_get_error_pos(&parser) != input + input_size) return -1;
    return (int32_t)frame.written;
}

static int64_t monotonic_ms(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now) < 0) return -1;
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}

// One request per accepted connection. Timeout covers the whole message, not each read.
int32_t nanosync_rpc_http_read(int32_t fd, uint32_t timeout_ms, uint64_t max_wire,
                              char *output, uint64_t output_size) {
    int64_t start = monotonic_ms();
    if (start < 0) return -errno;
    int64_t deadline = start + timeout_ms;
    struct rpc_frame frame = { .body = output, .capacity = output_size };
    llhttp_settings_t settings;
    llhttp_t parser;
    rpc_parser_init(&parser, &settings, &frame);
    struct pollfd connection = { .fd = fd, .events = POLLIN };
    uint64_t remaining = max_wire;
    char input[4096];
    while (remaining > 0) {
        int64_t now = monotonic_ms();
        if (now < 0) return -errno;
        if (now >= deadline) return -ETIMEDOUT;
        int ready = poll(&connection, 1, (int)(deadline - now));
        if (ready < 0 && errno == EINTR) continue;
        if (ready <= 0) return ready == 0 ? -ETIMEDOUT : -errno;
        size_t limit = remaining < sizeof(input) ? remaining : sizeof(input);
        ssize_t size = recv(fd, input, limit, MSG_DONTWAIT);
        if (size < 0 && (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK)) continue;
        if (size <= 0) return size == 0 ? -EINVAL : -errno;
        remaining -= size;
        llhttp_errno_t result = llhttp_execute(&parser, input, size);
        if (result == HPE_PAUSED && llhttp_get_error_pos(&parser) == input + size) {
            return (int32_t)frame.written;
        }
        if (result != HPE_OK) return -EINVAL;
    }
    return -EMSGSIZE;
}

int32_t nanosync_rpc_http_write(int32_t fd, uint32_t timeout_ms,
                               const char *data, uint64_t size) {
    int64_t start = monotonic_ms();
    if (start < 0) return errno;
    int64_t deadline = start + timeout_ms;
    struct pollfd connection = { .fd = fd, .events = POLLOUT };
    while (size > 0) {
        int64_t now = monotonic_ms();
        if (now < 0) return errno;
        if (now >= deadline) return ETIMEDOUT;
        int ready = poll(&connection, 1, (int)(deadline - now));
        if (ready < 0 && errno == EINTR) continue;
        if (ready <= 0) return ready == 0 ? ETIMEDOUT : errno;
        ssize_t written = send(fd, data, size, MSG_DONTWAIT | MSG_NOSIGNAL);
        if (written < 0 && (errno == EINTR || errno == EAGAIN || errno == EWOULDBLOCK)) continue;
        if (written <= 0) return written == 0 ? EPIPE : errno;
        data += written;
        size -= written;
    }
    return 0;
}

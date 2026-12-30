// Benign incremental parsing and controlled peer EOF; no timing assertions.
#include "../server-storage/transport.c"
#include <assert.h>
#include <fcntl.h>

static struct server_connection *connection(void) {
    struct server_connection *conn = calloc(1, sizeof(*conn));
    assert(conn);
    conn->body = malloc(BODY_LIMIT);
    assert(conn->body);
    return conn;
}

static void early_close(const char *input, size_t size) {
    int64_t packed = nanosync_server_listen(0);
    assert(packed >= 0);
    int listener = (int)(packed >> 16);
    int client = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(client >= 0);
    struct sockaddr_in address = {
        .sin_family = AF_INET, .sin_port = htons((uint16_t)packed),
        .sin_addr.s_addr = htonl(INADDR_LOOPBACK)
    };
    assert(connect(client, (struct sockaddr *)&address, sizeof(address)) == 0);
    int accepted = accept(listener, NULL, NULL);
    assert(accepted >= 0);
    assert(send(client, input, size, MSG_NOSIGNAL) == (ssize_t)size);
    assert(shutdown(client, SHUT_WR) == 0);

    uint32_t error = 99;
    assert(nanosync_server_request(accepted, &error, 1) == NULL);
    assert(error == 0);
    // Request cleanup owns memory, not the caller's socket.
    assert(fcntl(accepted, F_GETFD) >= 0);
    assert(close(accepted) == 0);
    assert(close(client) == 0);
    assert(close(listener) == 0);
}

static void completed_body(size_t size) {
    struct server_connection *conn = connection();
    struct request_parse state;
    request_parse_init(&state, conn);
    char header[128];
    int length = snprintf(header, sizeof(header),
        "POST /fixture HTTP/1.1\r\nHost: localhost\r\nContent-Length: %zu\r\n\r\n", size);
    assert(length > 0 && (size_t)length < sizeof(header));
    assert(request_parse_feed(&state, header, (size_t)length) ==
        (size ? REQUEST_NEEDS_INPUT : REQUEST_COMPLETE));
    char fragment[4096];
    for (size_t offset = 0; offset < size;) {
        size_t take = size - offset;
        if (take > sizeof(fragment)) take = sizeof(fragment);
        for (size_t index = 0; index < take; index++)
            fragment[index] = (char)((offset + index) % 251);
        offset += take;
        assert(request_parse_feed(&state, fragment, take) ==
            (offset == size ? REQUEST_COMPLETE : REQUEST_NEEDS_INPUT));
    }
    assert(nanosync_server_body_length(conn) == (int64_t)size);
    unsigned char *copy = malloc(size + 2);
    assert(copy);
    memset(copy, 0xff, size + 2);
    assert(nanosync_server_body(conn, copy + 1, size) == (int64_t)size);
    assert(copy[0] == 0xff && copy[size + 1] == 0xff);
    for (size_t index = 0; index < size; index++) assert(copy[index + 1] == index % 251);
    if (!size) assert(nanosync_server_body(conn, NULL, 0) == 0);
    OPENSSL_cleanse(copy, size + 2);
    free(copy);
    nanosync_server_connection_close(conn);
}

int main(void) {
    const char *fragments[] = {
        "PO", "ST /fix", "ture HTTP/1.", "1\r\nHo", "st: local", "host\r\n",
        "Content-Ty", "pe: text/plain\r\nContent-Length: 1", "1\r\n",
        "X-Nanosync-Protocol-Version: 1\r\n\r", "\nhe", "llo ", "world"
    };
    char input[1024] = {0};
    size_t length = 0;
    for (size_t index = 0; index < sizeof(fragments) / sizeof(*fragments); index++) {
        size_t size = strlen(fragments[index]);
        assert(size <= sizeof(input) - length);
        memcpy(input + length, fragments[index], size);
        length += size;
    }
    struct server_connection *whole = connection();
    struct request_parse whole_state;
    request_parse_init(&whole_state, whole);
    assert(request_parse_feed(&whole_state, input, length) == REQUEST_COMPLETE);
    assert(whole_state.total == length);

    struct server_connection *parts = connection();
    struct request_parse parts_state;
    request_parse_init(&parts_state, parts);
    const size_t count = sizeof(fragments) / sizeof(*fragments);
    for (size_t index = 0; index < count; index++) {
        enum request_parse_result expected = index + 1 == count
            ? REQUEST_COMPLETE : REQUEST_NEEDS_INPUT;
        assert(request_parse_feed(&parts_state, fragments[index], strlen(fragments[index]))
            == expected);
    }
    assert(parts_state.total == length);
    const char *expected[FIELD_COUNT] = {
        [METHOD] = "POST", [PATH] = "/fixture", [HOST] = "localhost",
        [CONTENT_TYPE] = "text/plain", [CONTENT_LENGTH] = "11", [PROTOCOL_VERSION] = "1"
    };
    for (size_t index = 0; index < FIELD_COUNT; index++) {
        const char *value = expected[index] ? expected[index] : "";
        assert(whole->lengths[index] == strlen(value));
        assert(memcmp(whole->fields[index], value, strlen(value)) == 0);
        assert(parts->lengths[index] == whole->lengths[index]);
        assert(memcmp(parts->fields[index], whole->fields[index], whole->lengths[index]) == 0);
    }
    assert(whole->body_length == 11 && parts->body_length == whole->body_length);
    assert(memcmp(whole->body, "hello world", 11) == 0);
    assert(memcmp(parts->body, whole->body, whole->body_length) == 0);
    assert(whole->error == 0 && parts->error == 0);
    nanosync_server_connection_close(whole);
    nanosync_server_connection_close(parts);

    const size_t sizes[] = {0, 11, 4097, BODY_LIMIT};
    for (size_t index = 0; index < sizeof(sizes) / sizeof(*sizes); index++)
        completed_body(sizes[index]);
    early_close(input, length - strlen("world"));
    puts("incremental exact fields/body; completed 0/11/4097/limit length and copy; peer EOF cleaned up");
    return 0;
}

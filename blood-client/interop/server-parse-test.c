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

    early_close(input, length - strlen("world"));
    puts("incremental request line/header/body equals one-shot exact fields/body; peer EOF cleaned up");
    return 0;
}

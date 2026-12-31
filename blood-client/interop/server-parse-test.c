// Benign incremental parsing and controlled peer EOF; no timing assertions.
#define _POSIX_C_SOURCE 200809L
#include <stdlib.h>
#include <openssl/crypto.h>
static void *checked_malloc(size_t size);
static void checked_cleanse(void *pointer, size_t size);
#define malloc checked_malloc
#define OPENSSL_cleanse checked_cleanse
#include "../server-storage/transport.c"
#include "../server-storage/assets.c"
#undef malloc
#undef OPENSSL_cleanse
#include <assert.h>
#include <fcntl.h>

static size_t allocations, allocation_capacity, cleansed_bytes;
static int fail_allocation;
static void *checked_malloc(size_t size) {
    allocations++;
    allocation_capacity = size;
    if (fail_allocation) { fail_allocation = 0; return NULL; }
    return malloc(size);
}
static void checked_cleanse(void *pointer, size_t size) {
    assert(pointer);
    OPENSSL_cleanse(pointer, size);
    const unsigned char *bytes = pointer;
    for (size_t index = 0; index < size; index++) assert(bytes[index] == 0);
    cleansed_bytes += size;
}

static struct server_connection *connection(void) {
    struct server_connection *conn = calloc(1, sizeof(*conn));
    assert(conn);
    return conn;
}

static void early_close(const char *input, size_t size, size_t stored) {
    size_t before = cleansed_bytes, allocated = allocations;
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
    assert(allocations == allocated + (stored != 0));
    assert(cleansed_bytes == before + stored + sizeof(struct server_connection));
    // Request cleanup owns memory, not the caller's socket.
    assert(fcntl(accepted, F_GETFD) >= 0);
    assert(close(accepted) == 0);
    assert(close(client) == 0);
    assert(close(listener) == 0);
}

static void completed_body(size_t size) {
    size_t allocated = allocations, before = cleansed_bytes;
    struct server_connection *conn = connection();
    struct request_parse state;
    request_parse_init(&state, conn);
    char header[128];
    int length = snprintf(header, sizeof(header),
        "POST /fixture HTTP/1.1\r\nHost: localhost\r\nContent-Length: %zu\r\n\r\n", size);
    assert(length > 0 && (size_t)length < sizeof(header));

    for (int index = 0; index < length; index++)
        assert(request_parse_feed(&state, header + index, 1) ==
            (index + 1 == length && !size ? REQUEST_COMPLETE : REQUEST_NEEDS_INPUT));

    assert(!conn->body && !conn->body_length && conn->body_capacity == size);
    assert(allocations == allocated);
    assert(body_part(&state.parser, NULL, 0) == 0 && !conn->body);
    assert(nanosync_server_field(conn, AUTHORIZATION, NULL, 0) == 0);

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
    assert(allocations == allocated + (size != 0));
    if (size) assert(allocation_capacity == size);
    assert(conn->body_capacity == size);
    assert(nanosync_server_body_length(conn) == (int64_t)size);
    unsigned char *copy = malloc(size + 2);
    assert(copy);
    memset(copy, 0xff, size + 2);
    if (size) {
        assert(nanosync_server_body(conn, copy + 1, size - 1) == -EINVAL);
        for (size_t index = 0; index < size + 2; index++) assert(copy[index] == 0xff);
    }
    assert(nanosync_server_body(conn, copy + 1, size) == (int64_t)size);
    assert(copy[0] == 0xff && copy[size + 1] == 0xff);
    for (size_t index = 0; index < size; index++) assert(copy[index + 1] == index % 251);
    if (!size) assert(nanosync_server_body(conn, NULL, 0) == 0);
    OPENSSL_cleanse(copy, size + 2);
    free(copy);
    nanosync_server_connection_close(conn);
    assert(cleansed_bytes == before + size + sizeof(*conn));
}

static void allocation_failure(void) {
    struct server_connection *conn = connection();
    struct request_parse state;
    request_parse_init(&state, conn);
    const char *header = "POST /fixture HTTP/1.1\r\nHost: localhost\r\nContent-Length: 11\r\n\r\n";
    assert(request_parse_feed(&state, header, strlen(header)) == REQUEST_NEEDS_INPUT);
    assert(!conn->body && conn->body_capacity == 11);
    fail_allocation = 1;
    assert(request_parse_feed(&state, "hello", 5) == REQUEST_REFUSED);
    assert(!fail_allocation && !conn->body && !conn->body_length && !conn->error);
    nanosync_server_connection_close(conn);
}

static void empty_range_fields(void) {
    const char *id = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    struct { const char *method, *route, *headers; int complete, empty; } cases[] = {
        { "GET", "chunk", "", 1, 0 },
        { "GET", "chunk", "Range:\r\n", 1, 1 },
        { "GET", "manifest", "Range:   \r\n", 1, 1 },
        { "GET", "revision-private", "rAnGe: \t\r\n", 1, 1 },
        { "GET", "chunk", "Range: bytes=1-2\r\n", 1, 0 },
        { "GET", "chunk", "Range:\r\nRange:\r\n", 0, 1 },
        { "GET", "chunk", "Range:\r\nRange: bytes=1-2\r\n", 0, 1 },
        { "GET", "chunk", "Range: bytes=1-2\r\nRange:\r\n", 0, 0 },
        { "GET", "chunk", "Range: bytes=1-2\r\nRange: bytes=3-4\r\n", 0, 0 },
        { "GET", "chunk", "Content-Type:\r\n", 0, 0 },
        { "GET", "chunk", "Authorization:   \r\n", 0, 0 },
        { "PUT", "chunk", "Range:\r\n", 0, 0 },
        { "HEAD", "chunk", "Range:\r\n", 0, 0 },
        { "GET", "other", "Range:\r\n", 0, 0 },
    };
    for (size_t index = 0; index < sizeof(cases) / sizeof(*cases); index++) {
        char input[512];
        int size = snprintf(input, sizeof(input),
            "%s /v1/objects/%s/%s?ordinary=1 HTTP/1.1\r\nHost: localhost\r\n%s\r\n",
            cases[index].method, cases[index].route, id, cases[index].headers);
        assert(size > 0 && (size_t)size < sizeof(input));
        struct server_connection *conn = connection();
        struct request_parse state;
        request_parse_init(&state, conn);
        enum request_parse_result result = REQUEST_NEEDS_INPUT;
        for (int offset = 0; offset < size && result == REQUEST_NEEDS_INPUT; offset++)
            result = request_parse_feed(&state, input + offset, 1);
        assert(result == (cases[index].complete ? REQUEST_COMPLETE : REQUEST_REFUSED));
        assert(conn->range_empty == (uint32_t)cases[index].empty);
        char presence = 0;
        assert(nanosync_server_field(conn, FIELD_COUNT, &presence, 1) == cases[index].empty);
        if (cases[index].empty) {
            assert(presence == '1' && conn->lengths[RANGE] == 0);
            assert(nanosync_server_field(conn, FIELD_COUNT, NULL, 0) == -EINVAL);
        }
        nanosync_server_connection_close(conn);
    }
    const char *paths[] = { "/v1/health", "/v1/objects/presence", "/v1/objects/chunk/abc",
        "/v1/objects/chunk/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdeF",
        "/v1/objects/chunk/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef/extra" };
    for (size_t index = 0; index < sizeof(paths) / sizeof(*paths); index++) {
        char input[256];
        int size = snprintf(input, sizeof(input),
            "GET %s HTTP/1.1\r\nHost: localhost\r\nRange:\r\n\r\n", paths[index]);
        assert(size > 0 && (size_t)size < sizeof(input));
        struct server_connection *conn = connection();
        struct request_parse state;
        request_parse_init(&state, conn);
        assert(request_parse_feed(&state, input, (size_t)size) == REQUEST_REFUSED);
        assert(!conn->range_empty);
        nanosync_server_connection_close(conn);
    }
}

static size_t admission_body_calls;
static int admission_body(llhttp_t *parser, const char *text, size_t size) {
    admission_body_calls++;
    return body_part(parser, text, size);
}

static const char admission_header[] =
    "PUT /v1/objects/chunk/0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    " HTTP/1.1\r\nHost: localhost\r\nContent-Length: 11\r\n\r\n";

static void admission_offsets(void) {
    char input[256];
    size_t header_size = strlen(admission_header);
    memcpy(input, admission_header, header_size);
    memcpy(input + header_size, "hello world!", 12);
    for (size_t split = 0; split < header_size; split++) {
        for (size_t body_size = 0; body_size <= 12; body_size++) {
            size_t allocated = allocations, calls = admission_body_calls;
            struct server_connection *conn = connection();
            struct request_admission owner;
            request_admission_init(&owner, conn);
            owner.parse.settings.on_body = admission_body;
            assert(request_admission_resume(&owner) == ADMISSION_REFUSED);
            if (split) assert(request_admission_feed(&owner, input, split) == ADMISSION_INPUT);

            size_t received = header_size + body_size;
            assert(request_admission_feed(&owner, input + split, received - split) == ADMISSION_READY);
            assert(owner.state.tail == input + header_size && owner.state.tail_size == body_size);
            assert(owner.parse.total == received);
            assert(!conn->body && !conn->body_length && conn->body_capacity == 11);
            assert(allocations == allocated && admission_body_calls == calls);
            assert(request_admission_feed(&owner, "ignored", 7) == ADMISSION_REFUSED);
            assert(owner.parse.total == received && owner.state.tail_size == body_size);
            assert(!conn->body && admission_body_calls == calls);

            enum admission_result resumed = request_admission_resume(&owner);
            assert(resumed == (body_size < 11 ? ADMISSION_INPUT :
                body_size == 11 ? ADMISSION_COMPLETE : ADMISSION_REFUSED));
            assert(owner.parse.total == received && !owner.state.tail && !owner.state.tail_size);
            assert(request_admission_resume(&owner) == ADMISSION_REFUSED);
            if (body_size < 11) {
                assert(llhttp_finish(&owner.parse.parser) == HPE_INVALID_EOF_STATE);
                assert(request_admission_feed(&owner, input + header_size + body_size,
                    11 - body_size) == ADMISSION_COMPLETE);
                assert(owner.parse.total == header_size + 11);
            }
            assert(conn->body_length == 11 && allocations == allocated + 1);
            assert(!memcmp(conn->body, "hello world", 11));
            assert(request_admission_feed(&owner, "!", 1) == ADMISSION_REFUSED);
            nanosync_server_connection_close(conn);
        }
    }
}

static void admission_bytewise_and_default(void) {
    struct server_connection *conn = connection();
    struct request_admission owner;
    request_admission_init(&owner, conn);
    owner.parse.settings.on_body = admission_body;
    size_t header_size = strlen(admission_header), calls = admission_body_calls;
    for (size_t offset = 0; offset < header_size - 1; offset++)
        assert(request_admission_feed(&owner, admission_header + offset, 1) == ADMISSION_INPUT);
    char final[] = "\nhello world";
    assert(request_admission_feed(&owner, final, sizeof(final) - 1) == ADMISSION_READY);
    assert(owner.state.tail == final + 1 && owner.state.tail_size == 11);
    assert(!conn->body && admission_body_calls == calls);
    final[0] = '!'; // The consumed prefix is not submitted again.
    assert(request_admission_resume(&owner) == ADMISSION_COMPLETE);
    assert(owner.parse.total == header_size + 11 && !memcmp(conn->body, "hello world", 11));
    nanosync_server_connection_close(conn);

    conn = connection();
    struct request_parse buffered;
    request_parse_init(&buffered, conn);
    char input[256];
    memcpy(input, admission_header, header_size);
    memcpy(input + header_size, "hello world", 11);
    assert(request_parse_feed(&buffered, input, header_size + 11) == REQUEST_COMPLETE);
    assert(buffered.total == header_size + 11 && !memcmp(conn->body, "hello world", 11));
    nanosync_server_connection_close(conn);
}

static void admission_disposal_and_limits(void) {
    struct server_connection *conn = connection();
    struct request_admission owner;
    request_admission_init(&owner, conn);
    size_t allocated = allocations;
    assert(request_admission_feed(&owner, admission_header, strlen(admission_header)) == ADMISSION_READY);
    // EOF/disconnect before authorization/resume just disposes the untouched connection.
    assert(!conn->body && allocations == allocated);
    nanosync_server_connection_close(conn);

    conn = connection();
    request_admission_init(&owner, conn);
    assert(request_admission_feed(&owner, admission_header, strlen(admission_header)) == ADMISSION_READY);
    assert(request_admission_resume(&owner) == ADMISSION_INPUT);
    assert(!conn->body && allocations == allocated);
    fail_allocation = 1;
    assert(request_admission_feed(&owner, "hello", 5) == ADMISSION_REFUSED);
    assert(!conn->body && !conn->body_length && !fail_allocation);
    nanosync_server_connection_close(conn);

    for (size_t tail_size = 0; tail_size <= 12; tail_size++) {
        char input[256];
        size_t header_size = strlen(admission_header);
        memcpy(input, admission_header, header_size);
        memcpy(input + header_size, "hello world!", 12);
        conn = connection();
        request_admission_init(&owner, conn);
        owner.parse.total = BODY_LIMIT + 32768;
        assert(request_admission_feed(&owner, input, header_size + tail_size) == ADMISSION_READY);
        assert(!conn->body);
        assert(request_admission_resume(&owner) ==
            (tail_size == 11 ? ADMISSION_COMPLETE : ADMISSION_REFUSED));
        assert(owner.parse.total == BODY_LIMIT + 32768 + header_size + tail_size);
        nanosync_server_connection_close(conn);
    }

    for (size_t extra = 0; extra <= 1; extra++) {
        conn = connection();
        request_admission_init(&owner, conn);
        assert(request_admission_feed(&owner, admission_header, strlen(admission_header)) == ADMISSION_READY);
        assert(request_admission_resume(&owner) == ADMISSION_INPUT);
        owner.parse.total = BODY_LIMIT + 32768;
        assert(request_admission_feed(&owner, "hello world!", 11 + extra) ==
            (extra ? ADMISSION_REFUSED : ADMISSION_COMPLETE));
        assert(owner.parse.total == BODY_LIMIT + 32768 + 11 + extra);
        nanosync_server_connection_close(conn);
    }
    conn = connection();
    request_admission_init(&owner, conn);
    owner.parse.total = BODY_LIMIT + 32769;
    assert(request_admission_feed(&owner, admission_header, strlen(admission_header)) == ADMISSION_REFUSED);
    assert(!conn->body && !conn->body_capacity);
    nanosync_server_connection_close(conn);
}

static void admission_guards(void) {
    const char *id = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    struct { const char *method, *route, *version, *headers; enum admission_result expected; } cases[] = {
        { "PUT", "chunk", "1.1", "Content-Length: 0\r\n", ADMISSION_COMPLETE },
        { "PUT", "manifest", "1.1", "Content-Length: 11\r\n", ADMISSION_READY },
        { "PUT", "revision-private", "1.1", "Content-Length: 11\r\n", ADMISSION_READY },
        { "PUT", "chunk", "1.1", "Content-Length: 011\r\n", ADMISSION_INPUT },
        { "POST", "chunk", "1.1", "Content-Length: 11\r\n", ADMISSION_INPUT },
        { "PUT", "other", "1.1", "Content-Length: 11\r\n", ADMISSION_INPUT },
        { "PUT", "chunk", "1.1", "", ADMISSION_COMPLETE },
        { "PUT", "chunk", "1.0", "Content-Length: 11\r\n", ADMISSION_REFUSED },
        { "PUT", "chunk", "1.1", "Transfer-Encoding: chunked\r\n", ADMISSION_REFUSED },
        { "PUT", "chunk", "1.1", "Content-Length: 11\r\nExpect: 100-continue\r\n", ADMISSION_REFUSED },
        { "PUT", "chunk", "1.1", "Content-Length: 11\r\nContent-Length: 11\r\n", ADMISSION_REFUSED },
        { "PUT", "chunk", "1.1", "Content-Length: 8388609\r\n", ADMISSION_REFUSED },
    };
    for (size_t index = 0; index < sizeof(cases) / sizeof(*cases); index++) {
        char input[512];
        int size = snprintf(input, sizeof(input),
            "%s /v1/objects/%s/%s HTTP/%s\r\nHost: localhost\r\n%s\r\n",
            cases[index].method, cases[index].route, id, cases[index].version, cases[index].headers);
        assert(size > 0 && (size_t)size < sizeof(input));
        struct server_connection *conn = connection();
        struct request_admission owner;
        request_admission_init(&owner, conn);
        assert(request_admission_feed(&owner, input, (size_t)size) == cases[index].expected);
        assert(!conn->body && !conn->body_length);
        nanosync_server_connection_close(conn);
    }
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
    assert(allocations == 2 && allocation_capacity == 11);
    assert(whole->body_capacity == 11 && parts->body_capacity == 11);
    assert(whole->body_length == 11 && parts->body_length == whole->body_length);
    assert(memcmp(whole->body, "hello world", 11) == 0);
    assert(memcmp(parts->body, whole->body, whole->body_length) == 0);
    assert(whole->error == 0 && parts->error == 0);
    nanosync_server_connection_close(whole);
    nanosync_server_connection_close(parts);

    const size_t sizes[] = {0, 11, 4097, BODY_LIMIT};
    for (size_t index = 0; index < sizeof(sizes) / sizeof(*sizes); index++)
        completed_body(sizes[index]);
    early_close(input, length - strlen("world"), 6);
    early_close(input, length - strlen("hello world"), 0);
    early_close(input, strlen("POST /fixture HTTP/1.1\r\nHost: localhost\r\n"), 0);
    allocation_failure();
    empty_range_fields();
    admission_offsets();
    admission_bytewise_and_default();
    admission_disposal_and_limits();
    admission_guards();
    assert(RECEIVE_HEAP_LIMIT == 16889256 && RECEIVE_HEAP_LIMIT <= 17 * 1024 * 1024);
    puts("incremental exact fields/body; deferred single 0/11/4097/limit capacity and exact copy; "
        "allocation refusal and header/partial-body EOF cleansing; "
        "download-only empty-Range presence, unrelated/duplicate refusals; heap cap <=17 MiB");
    puts("PRIVATE_ADMISSION_OFFSETS_RESUME_ONCE_EOF_TOTAL_GUARDS_PASS");
    return 0;
}

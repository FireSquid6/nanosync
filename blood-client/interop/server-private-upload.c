// Test-only amalgam, compiled solely in the disposable replay overlay.
#define _GNU_SOURCE
#include <openssl/evp.h>
static int fixture_inspections;
static int fixture_digest_init(EVP_MD_CTX *context, const EVP_MD *type, ENGINE *engine) {
    fixture_inspections++;
    return EVP_DigestInit_ex(context, type, engine);
}
#define EVP_DigestInit_ex fixture_digest_init
#include "disk.c"
#undef EVP_DigestInit_ex
#undef _POSIX_C_SOURCE
#include "transport.c"
#include <assert.h>
#include <sys/wait.h>

struct fixture_upload {
    struct ingress_handoff ingress;
    struct stream_validation stage;
    struct server_connection *read_request;
    pid_t child;
    int listener, gate, staged, phase, publications, inspections;
};

static void fixture_write(int fd, const unsigned char *bytes, size_t length) {
    while (length) {
        ssize_t count = write(fd, bytes, length);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) _exit(91);
        bytes += count;
        length -= (size_t)count;
    }
}

static int fixture_append(void *context, const unsigned char *bytes, size_t length) {
    return staged_write_append(&((struct fixture_upload *)context)->stage.write, bytes, length);
}

static int fixture_dispose(void *context) {
    return stream_validation_abort(&((struct fixture_upload *)context)->stage);
}

// All byte arguments are borrowed only for this call. The child inherits a private COW
// snapshot; it executes only socket/pipe IO and _exit, never calls back into Blood.
void *ns_fixture_open(const unsigned char *header, uint64_t header_size,
    const unsigned char *body, uint64_t body_size,
    const unsigned char *expected, uint64_t expected_size) {
    assert(header_size && header_size < 4096 && (!body_size || body_size == 4194400));
    struct fixture_upload *owner = calloc(1, sizeof(*owner));
    assert(owner);
    owner->listener = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(owner->listener >= 0);
    struct sockaddr_in address = { .sin_family = AF_INET, .sin_addr.s_addr = htonl(INADDR_LOOPBACK) };
    assert(!bind(owner->listener, (struct sockaddr *)&address, sizeof(address)));
    assert(!listen(owner->listener, 2));
    socklen_t address_size = sizeof(address);
    assert(!getsockname(owner->listener, (struct sockaddr *)&address, &address_size));
    assert(!ingress_handoff_open(&owner->ingress, owner->listener));
    int gate[2], ready[2];
    assert(!pipe2(gate, O_CLOEXEC) && !pipe2(ready, O_CLOEXEC));
    owner->child = fork();
    assert(owner->child >= 0);
    if (!owner->child) {
        close(gate[1]); close(ready[0]); close(owner->listener);
        int client = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
        if (client < 0 || connect(client, (struct sockaddr *)&address, sizeof(address))) _exit(92);
        // Queue a genuine body suffix before admission; the same handoff scratch must
        // retain it untouched until Blood's fresh pre-body authorization permits stage.
        unsigned char initial[4608];
        size_t prefix = body_size ? 512 : 0;
        memcpy(initial, header, header_size);
        if (prefix) memcpy(initial + header_size, body, prefix);
        fixture_write(client, initial, header_size + prefix);
        fixture_write(ready[1], (const unsigned char *)"r", 1);
        close(ready[1]);
        if (body_size) {
            unsigned char permission;
            if (read(gate[0], &permission, 1) != 1) _exit(93);
            fixture_write(client, body + prefix, body_size - prefix);
        }
        close(gate[0]);
        unsigned char buffer[16384];
        uint64_t used = 0;
        for (;;) {
            ssize_t count = read(client, buffer, sizeof(buffer));
            if (count < 0 && errno == EINTR) continue;
            if (count < 0 || (uint64_t)count > expected_size - used) _exit(94);
            if (!count) break;
            if (memcmp(buffer, expected + used, (size_t)count)) _exit(95);
            used += (uint64_t)count;
        }
        close(client);
        _exit(used == expected_size ? 0 : 96);
    }
    close(gate[0]); close(ready[1]);
    owner->gate = gate[1];
    unsigned char queued;
    assert(read(ready[0], &queued, 1) == 1);
    close(ready[0]);
    int64_t result[2];
    void *request;
    do { request = ingress_handoff_next(&owner->ingress, result); } while (result[0] == -EAGAIN);
    if (body_size) {
        assert(!request && result[0] == -EINPROGRESS);
        assert(owner->ingress.state.phase == ADMISSION_PAUSED);
        // TCP may fragment the queued prefix; preserve whichever real suffix arrived.
        assert(owner->ingress.state.tail_size <= 512);
        assert(!owner->ingress.sink.append);
    } else {
        assert(request && result[0] >= 0);
        owner->read_request = request;
    }
    owner->phase = 1;
    return owner;
}

int32_t ns_fixture_field(void *handle, uint32_t index, char *out, uint64_t capacity) {
    struct fixture_upload *owner = handle;
    assert(owner->phase == 1);
    struct server_connection *request = owner->read_request ? owner->read_request :
        owner->ingress.owner->slots[owner->ingress.slot].conn;
    return nanosync_server_field(request, index, out, capacity);
}

int32_t ns_fixture_stage(void *handle, void *disk, uint64_t expected) {
    struct fixture_upload *owner = handle;
    assert(owner->phase == 1 && !owner->read_request);
    int result = stream_validation_begin(&owner->stage, disk, expected);
    owner->staged = 1;
    if (result) return result;
    result = ingress_stream_begin(&owner->ingress, owner, fixture_append, fixture_dispose);
    if (result) return result;
    fixture_write(owner->gate, (const unsigned char *)"s", 1);
    close(owner->gate);
    owner->gate = -1;

    enum ingress_stream_result state;
    do { state = ingress_stream_step(&owner->ingress); } while (state == INGRESS_STREAM_INPUT);
    if (state != INGRESS_STREAM_COMPLETE) return owner->ingress.sink.error;
    assert(owner->stage.write.received == expected);
    owner->phase = 2;
    return 0;
}

int32_t ns_fixture_evidence(void *handle, unsigned char *out, uint64_t out_size) {
    struct fixture_upload *owner = handle;
    assert(owner->phase == 2 && !owner->inspections && out_size == 112);
    int before = fixture_inspections;
    int result = stream_validation_start(&owner->stage, NULL);
    if (result) return result;
    do { result = stream_validation_step(&owner->stage); } while (result == -EAGAIN);
    if (result) return result;
    result = stream_validation_take(&owner->stage, out);
    owner->inspections = fixture_inspections - before;
    assert(owner->inspections == 1);
    if (!result) {
        // Borrowed copies exercise refusal only: never dispose or publish these aliases.
        struct stream_validation missing = owner->stage, wrong = owner->stage;
        assert(stream_validation_bind(&missing, "must-not-bind/object") == -EPERM);
        assert(missing.write.parent == -1 && !missing.matched);
        assert(stream_validation_match(&missing, out + 80, 32) == -EPERM);
        missing = owner->stage;
        assert(stream_validation_match(&missing, NULL, 0) == -EPERM);
        assert(stream_validation_bind(&missing, "must-not-bind/object") == -EPERM);
        unsigned char digest[32];
        memcpy(digest, out + 80, 32);
        digest[0] ^= 1;
        assert(stream_validation_match(&wrong, digest, 32) == -EBADMSG);
        assert(stream_validation_match(&wrong, out + 80, 32) == -EBADMSG);
        assert(stream_validation_bind(&wrong, "must-not-bind/object") == -EBADMSG);
        assert(wrong.write.parent == -1 && !wrong.matched);
        owner->phase = 3;
    }
    return result;
}

int32_t ns_fixture_publish(void *handle, const char *key,
    const unsigned char *digest, uint64_t digest_size) {
    struct fixture_upload *owner = handle;
    assert(owner->phase == 3 && !owner->publications);
    owner->publications++;
    int result = stream_validation_match(&owner->stage, digest, digest_size);
    if (!result) result = stream_validation_bind(&owner->stage, key);
    return result ? result : stream_validation_publish(&owner->stage);
}

int32_t ns_fixture_calls(void *handle) { return ((struct fixture_upload *)handle)->publications; }
int32_t ns_fixture_inspections(void *handle) { return ((struct fixture_upload *)handle)->inspections; }
uint64_t ns_fixture_length(void *handle) {
    return ((struct fixture_upload *)handle)->stage.write.received;
}

// No socket or connection pointer escapes; the slot still owns both until close.
int32_t ns_fixture_reply(void *handle, const unsigned char *header, uint64_t header_size,
    const unsigned char *body, uint64_t body_size, int32_t file, uint64_t length,
    uint64_t start, uint64_t end) {
    struct fixture_upload *owner = handle;
    assert((owner->phase == 1 && owner->read_request) || owner->phase == 2 || owner->phase == 3);
    int fd = owner->read_request ? owner->read_request->fd :
        owner->ingress.owner->slots[owner->ingress.slot].conn->fd;
    int result = file >= 0 ? nanosync_server_file_reply(fd, file, length, start, end, header, header_size) :
        nanosync_server_reply(fd, header, header_size);
    if (!result && file < 0) result = nanosync_server_reply(fd, body, body_size);
    if (result) return result;
    owner->phase = 4;
    return 0;
}

// Consumes the only opaque owner; must run before the borrowed Disk is closed.
int32_t ns_fixture_close(void *handle) {
    struct fixture_upload *owner = handle;
    if (owner->gate >= 0) close(owner->gate);
    if (owner->read_request) {
        close(owner->read_request->fd);
        nanosync_server_connection_close(owner->read_request);
    }
    if (owner->staged && !owner->ingress.sink.dispose) stream_validation_abort(&owner->stage);
    ingress_handoff_close(&owner->ingress);
    close(owner->listener);
    if (owner->phase != 4) kill(owner->child, SIGKILL);
    int status = 0;
    pid_t child;
    do { child = waitpid(owner->child, &status, 0); } while (child < 0 && errno == EINTR);
    int result = child == owner->child && WIFEXITED(status) && WEXITSTATUS(status) == 0 ? 0 : -ECHILD;
    if (result) {
        fprintf(stderr, "fixture cleanup: phase=%d child_status=%d publications=%d\n",
            owner->phase, status, owner->publications);
    } else {
        fprintf(stderr, "WIRE_CLIENT_EXACT_PASS publications=%d staged=%d inspections=%d\n",
            owner->publications, owner->staged, owner->inspections);
    }
    OPENSSL_cleanse(owner, sizeof(*owner));
    free(owner);
    return result;
}

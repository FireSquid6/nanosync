// Disposable preview overlay only; fixed-address native owner, no descriptor/layout aliases.
#define _GNU_SOURCE
#include "disk.c"
#undef _POSIX_C_SOURCE
#include "transport.c"
#include <assert.h>

struct preview_stage {
    struct ingress_handoff ingress;
    struct stream_validation stage;
    int live, stages, inspections, publications, disposals, prefix;
    int read_slot, deferred;
    size_t reply_size, reply_offset;
    unsigned char reply[4096];
};

static int preview_append(void *context, const unsigned char *bytes, size_t length) {
    struct preview_stage *owner = context;
    int result = staged_write_append(&owner->stage.write, bytes, length);
    if (!result && !owner->prefix && owner->stage.write.received >= 512) {
        owner->prefix = 1;
        fprintf(stderr, "PREVIEW_STAGE_PREFIX\n");
    }
    if (!result && owner->stage.write.received == owner->stage.write.expected - 512)
        fprintf(stderr, "PREVIEW_STAGE_TAIL_HELD\n");
    return result;
}

static int preview_dispose(void *context) {
    struct preview_stage *owner = context;
    assert(owner->live && !owner->disposals);
    int result = owner->stage.terminal ? owner->stage.write.result :
        stream_validation_abort(&owner->stage);
    owner->live = 0;
    owner->disposals++;
    return result;
}

void *ns_preview_open(int32_t listener) {
    struct preview_stage *owner = calloc(1, sizeof(*owner));
    if (!owner) return NULL;
    if (ingress_handoff_open(&owner->ingress, listener)) { free(owner); return NULL; }
    owner->read_slot = -1;
    return owner;
}

// Explicit borrowed ingress for the existing queued GET path; never cast the opaque owner.
void *ns_preview_ingress(void *handle) {
    return ((struct preview_stage *)handle)->ingress.owner;
}

void *ns_preview_next(void *handle, int64_t *out, uint64_t length) {
    struct preview_stage *owner = handle;
    if (length != 2 || owner->live) return NULL;
    return ingress_handoff_next(&owner->ingress, out);
}

int32_t ns_preview_field(void *handle, uint32_t index, char *out, uint64_t capacity) {
    struct preview_stage *owner = handle;
    if (owner->ingress.slot < 0) return -EINVAL;
    struct server_connection *request = owner->ingress.owner->slots[owner->ingress.slot].conn;
    return nanosync_server_field(request, index, out, capacity);
}

// Socket remains owned by the native ingress; valid only until release, never transferred.
int32_t ns_preview_fd(void *handle) {
    struct preview_stage *owner = handle;
    return owner->ingress.slot < 0 ? -1 :
        owner->ingress.owner->slots[owner->ingress.slot].conn->fd;
}

int32_t ns_preview_stage(void *handle, void *disk, uint64_t expected) {
    struct preview_stage *owner = handle;
    if (owner->live || owner->ingress.slot < 0) return -EINVAL;
    owner->live = 1;
    owner->stages++;
    int result = stream_validation_begin(&owner->stage, disk, expected);
    if (result) return result;
    result = ingress_stream_begin(&owner->ingress, owner, preview_append, preview_dispose);
    if (result) return result;
    fprintf(stderr, "PREVIEW_STAGE_BEGIN\n");
    return 0;
}

static void preview_read_close(struct preview_stage *owner) {
    if (owner->read_slot >= 0) {
        struct receive_slot *slot = &owner->ingress.owner->slots[owner->read_slot];
        close(slot->conn->fd);
        nanosync_server_connection_close(slot->conn);
        OPENSSL_cleanse(slot, sizeof(*slot));
    }
    owner->read_slot = -1;
    owner->reply_size = owner->reply_offset = 0;
    OPENSSL_cleanse(owner->reply, sizeof(owner->reply));
}

static void preview_reply_send(struct preview_stage *owner) {
    struct receive_slot *slot = &owner->ingress.owner->slots[owner->read_slot];
    ssize_t size = send(slot->conn->fd, owner->reply + owner->reply_offset,
        owner->reply_size - owner->reply_offset, MSG_DONTWAIT | MSG_NOSIGNAL);
    if (size > 0) owner->reply_offset += (size_t)size;
    if (owner->reply_offset == owner->reply_size) preview_read_close(owner);
    else if (!size || (size < 0 && errno != EINTR && errno != EAGAIN && errno != EWOULDBLOCK)) {
        fprintf(stderr, "PREVIEW_REPLY_FAILED send\n");
        preview_read_close(owner);
    }
}

// Blood decodes and applies policy before dispatch; rejected candidates stay in their slot.
void ns_preview_defer(void *handle) {
    struct preview_stage *owner = handle;
    assert(owner->read_slot >= 0 && !owner->reply_size);
    owner->read_slot = -1;
    owner->deferred = 1;
}

// Borrow only the other complete slot; never move its fd/parser or the primary sink.
void *ns_preview_step(void *handle, int64_t *out, uint64_t length) {
    struct preview_stage *owner = handle;
    if (length != 1) return NULL;
    *out = -EIO;
    if (!owner->live || (owner->read_slot >= 0 && !owner->reply_size)) return NULL;
    enum ingress_stream_result state = ingress_stream_step_with_eof_reply(&owner->ingress, 1);
    if (state == INGRESS_STREAM_EOF_REPLY) {
        assert(owner->live && owner->ingress.slot >= 0 && !owner->disposals);
        fprintf(stderr, "PREVIEW_STAGE_EOF_REPLY\n");
        *out = 2; // Owned socket retained until Blood writes 400, then release aborts once.
        return NULL;
    }
    if (state == INGRESS_STREAM_FAILED) { *out = owner->ingress.sink.error; return NULL; }
    if (state == INGRESS_STREAM_COMPLETE) {
        // Release drains the bounded reply AFTER Blood replies to the primary.
        fprintf(stderr, "PREVIEW_STAGE_COMPLETE\n");
        *out = 0;
        return NULL;
    }
    struct ingress *ingress = owner->ingress.owner;
    int primary = owner->ingress.slot;
    int other = 1 - primary;
    struct receive_slot *slot = &ingress->slots[other];
    int64_t now = monotonic_ms();
    if (now < 0) return NULL;
    int64_t wake = ingress->slots[primary].deadline;
    if (slot->conn && now >= slot->deadline) {
        if (owner->read_slot >= 0) {
            fprintf(stderr, "PREVIEW_REPLY_FAILED deadline\n");
            preview_read_close(owner);
        }
        else slot->terminal = REQUEST_REFUSED;
    }
    int candidate = slot->conn &&
        ((ingress_plain_read(slot) && (!strcmp(slot->conn->fields[PATH], "/v1/health") ||
          !strcmp(slot->conn->fields[PATH], "/v1/capabilities"))) ||
         (!strcmp(slot->conn->fields[METHOD], "PUT") &&
          !strncmp(slot->conn->fields[PATH], "/v1/objects/", 12)));
    if (slot->terminal == REQUEST_COMPLETE && owner->read_slot < 0 &&
        !owner->deferred && candidate) {
        owner->read_slot = other;
        *out = 1;
        return slot->conn;
    }
    int receiving = slot->conn && slot->terminal == REQUEST_NEEDS_INPUT;
    if ((receiving || owner->read_slot >= 0) && slot->deadline < wake) wake = slot->deadline;
    struct pollfd polls[3] = {
        { .fd = ingress->slots[primary].conn->fd, .events = POLLIN },
        { .fd = receiving || owner->read_slot >= 0 ? slot->conn->fd : -1,
          .events = owner->read_slot >= 0 ? POLLOUT : POLLIN },
        { .fd = !slot->conn && slot->terminal == REQUEST_NEEDS_INPUT ? ingress->listener : -1, .events = POLLIN }
    };
    int ready = poll(polls, 3, wake > now ? (int)(wake - now) : 0);
    if (ready < 0 && errno != EINTR) return NULL;
    *out = -EAGAIN;
    if (ready <= 0 || stopping) return NULL;
    if (polls[1].revents) {
        if (owner->read_slot >= 0) preview_reply_send(owner);
        else {
            char input[RECEIVE_SCRATCH];
            ssize_t size = recv(slot->conn->fd, input, sizeof(input), MSG_DONTWAIT);
            if (size > 0) slot->terminal = request_parse_feed(&slot->parse, input, (size_t)size);
            else if (!size || (errno != EINTR && errno != EAGAIN && errno != EWOULDBLOCK) ||
                (polls[1].revents & (POLLERR | POLLHUP | POLLNVAL))) slot->terminal = REQUEST_REFUSED;
            OPENSSL_cleanse(input, sizeof(input));
        }
    }
    if (polls[2].revents) {
        int fd = accept(ingress->listener, NULL, NULL);
        if (fd < 0) {
            if (errno != EINTR && errno != EAGAIN && errno != EWOULDBLOCK) *out = -EIO;
            return NULL;
        }
        int flags = fcntl(fd, F_GETFL);
        now = monotonic_ms();
        if (flags < 0 || now < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) ||
            fcntl(fd, F_SETFD, FD_CLOEXEC)) { close(fd); *out = -EIO; return NULL; }
        slot->conn = request_new(fd);
        if (!slot->conn) { slot->failed_fd = fd; slot->terminal = REQUEST_REFUSED; return NULL; }
        slot->deadline = now + 10000;
        request_parse_init(&slot->parse, slot->conn);
    }
    return NULL;
}

// Copies one bounded response; the secondary socket stays in its ingress slot until close.
int32_t ns_preview_reply(void *handle, const unsigned char *bytes, uint64_t size) {
    struct preview_stage *owner = handle;
    if (owner->read_slot < 0 || owner->reply_size || !size || size > sizeof(owner->reply))
        return -EINVAL;
    memcpy(owner->reply, bytes, (size_t)size);
    owner->reply_size = (size_t)size;
    return 0;
}

int32_t ns_preview_evidence(void *handle, unsigned char *out, uint64_t size) {
    struct preview_stage *owner = handle;
    if (!owner->live || owner->inspections || size != 112 ||
        owner->ingress.sink.terminal != INGRESS_STREAM_COMPLETE) return -EINVAL;
    owner->inspections++;
    int result = stream_validation_start(&owner->stage, NULL);
    if (result) return result;
    do { result = stream_validation_step(&owner->stage); } while (result == -EAGAIN);
    return result ? result : stream_validation_take(&owner->stage, out);
}

uint64_t ns_preview_length(void *handle) {
    return ((struct preview_stage *)handle)->stage.write.received;
}

int32_t ns_preview_publish(void *handle, const char *key,
    const unsigned char *digest, uint64_t size) {
    struct preview_stage *owner = handle;
    if (!owner->live || owner->publications) return -EINVAL;
    owner->publications++;
    int result = stream_validation_match(&owner->stage, digest, size);
    if (!result) result = stream_validation_bind(&owner->stage, key);
    return result ? result : stream_validation_publish(&owner->stage);
}

// Preserve accepted replies on primary completion/error/stop, using the same absolute deadline.
// This private bounded buffer has no general Reply/file writer or stop-cancelled wait_socket.
static void preview_reply_drain(struct preview_stage *owner) {
    assert(owner->ingress.slot < 0 && !owner->live);
    while (owner->reply_size && owner->reply_offset < owner->reply_size) {
        struct receive_slot *slot = &owner->ingress.owner->slots[owner->read_slot];
        int64_t now = monotonic_ms();
        if (now < 0 || now >= slot->deadline) {
            fprintf(stderr, "PREVIEW_REPLY_FAILED deadline\n");
            break;
        }
        struct pollfd output = { .fd = slot->conn->fd, .events = POLLOUT };
        int ready = poll(&output, 1, (int)(slot->deadline - now));
        if (ready < 0 && errno == EINTR) continue;
        if (ready < 0) { fprintf(stderr, "PREVIEW_REPLY_FAILED poll\n"); break; }
        if (!ready) continue;
        preview_reply_send(owner);
    }
    preview_read_close(owner);
}

void ns_preview_release(void *handle) {
    struct preview_stage *owner = handle;
    if (owner->ingress.slot >= 0) ingress_handoff_abort(&owner->ingress);
    if (owner->live) preview_dispose(owner); // Begin failed before sink ownership transferred.
    preview_reply_drain(owner);
    assert(owner->disposals == owner->stages && owner->stages <= 1);
    fprintf(stderr, "PREVIEW_RELEASE stages=%d inspections=%d publications=%d disposals=%d\n",
        owner->stages, owner->inspections, owner->publications, owner->disposals);
    memset(&owner->ingress.sink, 0, sizeof(owner->ingress.sink));
    OPENSSL_cleanse(&owner->stage, sizeof(owner->stage));
    owner->stages = owner->inspections = owner->publications = owner->disposals = owner->prefix = 0;
    owner->deferred = 0;
}

void ns_preview_close(void *handle) {
    struct preview_stage *owner = handle;
    assert(!owner->live && owner->ingress.slot < 0);
    ingress_handoff_close(&owner->ingress);
    OPENSSL_cleanse(owner, sizeof(*owner));
    free(owner);
}

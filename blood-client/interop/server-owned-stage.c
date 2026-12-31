// Disposable preview overlay only; fixed-address native owner, no descriptor/layout aliases.
#define _GNU_SOURCE
#include "disk.c"
#undef _POSIX_C_SOURCE
#include "transport.c"
#include <assert.h>

struct preview_stage {
    struct ingress_handoff ingress;
    struct stream_validation stage;
    int live, stages, inspections, publications, disposals;
};

static int preview_append(void *context, const unsigned char *bytes, size_t length) {
    return staged_write_append(&((struct preview_stage *)context)->stage.write, bytes, length);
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
    // shortcut: one exclusive stage blocks other slots; upgrade before any non-disposable use.
    for (;;) {
        enum ingress_stream_result state = ingress_stream_step(&owner->ingress);
        if (state == INGRESS_STREAM_COMPLETE) {
            fprintf(stderr, "PREVIEW_STAGE_COMPLETE\n");
            return 0;
        }
        if (state == INGRESS_STREAM_FAILED) return owner->ingress.sink.error;
        struct receive_slot *slot = &owner->ingress.owner->slots[owner->ingress.slot];
        int64_t now = monotonic_ms();
        if (now < 0) return -EIO;
        int64_t remaining = slot->deadline - now;
        struct pollfd input = { .fd = slot->conn->fd, .events = POLLIN };
        if (poll(&input, 1, remaining > 0 ? (int)remaining : 0) < 0 && errno != EINTR)
            return -errno;
    }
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

void ns_preview_release(void *handle) {
    struct preview_stage *owner = handle;
    if (owner->ingress.slot >= 0) ingress_handoff_abort(&owner->ingress);
    if (owner->live) preview_dispose(owner); // Begin failed before sink ownership transferred.
    assert(owner->disposals == owner->stages && owner->stages <= 1);
    fprintf(stderr, "PREVIEW_RELEASE stages=%d inspections=%d publications=%d disposals=%d\n",
        owner->stages, owner->inspections, owner->publications, owner->disposals);
    memset(&owner->ingress.sink, 0, sizeof(owner->ingress.sink));
    OPENSSL_cleanse(&owner->stage, sizeof(owner->stage));
    owner->stages = owner->inspections = owner->publications = owner->disposals = 0;
}

void ns_preview_close(void *handle) {
    struct preview_stage *owner = handle;
    assert(!owner->live && owner->ingress.slot < 0);
    ingress_handoff_close(&owner->ingress);
    OPENSSL_cleanse(owner, sizeof(*owner));
    free(owner);
}

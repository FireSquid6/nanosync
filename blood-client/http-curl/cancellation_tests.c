// Standalone native test: include the implementation to exercise the real progress callback.
#include "http.c"
#include <assert.h>
#include <unistd.h>

static void assert_context(struct nanosync_http_cancellation_context expected) {
    struct nanosync_http_cancellation_context actual;
    nanosync_http_capture_cancellation(&actual);
    assert(actual.cancel_fd == expected.cancel_fd);
    assert(actual.peer_fd == expected.peer_fd);
}

static int is_cancelled(void) { return cancelled(NULL, 0, 0, 0, 0); }

static void assert_preflight_aborted(void) {
    uint8_t output = 0;
    struct response response = {0};
    // Empty URL cannot transfer even if this assertion regresses.
    assert(nanosync_http_request("", "", "", 5000, NULL, 0, "", "", 0, "",
                                 &output, 1, &response) == CURLE_ABORTED_BY_CALLBACK);
    assert(response.written == 0 && response.status == 0 && response.json == 0);
}

struct worker_input {
    struct nanosync_http_cancellation_context captured;
    struct nanosync_http_cancellation_context previous;
    pthread_mutex_t mutex;
    pthread_cond_t condition;
    int ready;
    int signalled;
    int expect_cancelled;
};

static void *run_worker(void *argument) {
    struct worker_input *input = argument;
    assert_context((struct nanosync_http_cancellation_context){-1, -1});
    nanosync_http_restore_cancellation(&input->previous);
    assert_context(input->previous);
    nanosync_http_restore_cancellation(&input->captured);
    assert_context(input->captured);
    assert(!is_cancelled());

    assert(pthread_mutex_lock(&input->mutex) == 0);
    input->ready = 1;
    assert(pthread_cond_signal(&input->condition) == 0);
    while (!input->signalled) assert(pthread_cond_wait(&input->condition, &input->mutex) == 0);
    assert(pthread_mutex_unlock(&input->mutex) == 0);

    assert(!!is_cancelled() == input->expect_cancelled);
    if (input->expect_cancelled) assert_preflight_aborted();
    nanosync_http_restore_cancellation(&input->previous);
    assert_context(input->previous);
    assert(!is_cancelled());
    return NULL;
}

static void check_handoff(int use_cancel, int use_peer) {
    int cancellation[2], peer[2], previous[2];
    assert(pipe(cancellation) == 0);
    assert(pipe(peer) == 0);
    assert(pipe(previous) == 0);
    struct nanosync_http_cancellation_context owner = {
        .cancel_fd = use_cancel ? cancellation[0] : -1,
        .peer_fd = use_peer ? peer[0] : -1
    };
    nanosync_http_cancel_fd(owner.cancel_fd);
    nanosync_http_peer_fd(owner.peer_fd);
    struct worker_input input = {
        .previous = {previous[0], previous[0]},
        .mutex = PTHREAD_MUTEX_INITIALIZER,
        .condition = PTHREAD_COND_INITIALIZER,
        .expect_cancelled = use_cancel || use_peer,
    };
    nanosync_http_capture_cancellation(&input.captured);
    assert_context(owner);
    pthread_t worker;
    assert(pthread_create(&worker, NULL, run_worker, &input) == 0);
    assert(pthread_mutex_lock(&input.mutex) == 0);
    while (!input.ready) assert(pthread_cond_wait(&input.condition, &input.mutex) == 0);
    assert_context(owner);
    // The worker is installed and idle; now exercise the ongoing callback, not just preflight.
    assert(write(cancellation[1], "x", 1) == 1);
    assert(close(peer[1]) == 0);
    input.signalled = 1;
    assert(pthread_cond_signal(&input.condition) == 0);
    assert(pthread_mutex_unlock(&input.mutex) == 0);
    assert(pthread_join(worker, NULL) == 0);
    assert_context(owner);
    assert(!!is_cancelled() == input.expect_cancelled);
    assert(pthread_cond_destroy(&input.condition) == 0);
    assert(pthread_mutex_destroy(&input.mutex) == 0);

    // Capturing/restoring never consumes the cancel byte or closes any borrowed descriptor.
    char byte = 0;
    assert(read(cancellation[0], &byte, 1) == 1 && byte == 'x');
    assert(read(peer[0], &byte, 1) == 0);
    struct nanosync_http_cancellation_context disabled = {-1, -1};
    nanosync_http_restore_cancellation(&disabled);
    assert_context(disabled);
    assert(close(cancellation[0]) == 0);
    assert(close(cancellation[1]) == 0);
    assert(close(peer[0]) == 0);
    assert(close(previous[0]) == 0);
    assert(close(previous[1]) == 0);
}

int main(void) {
    assert_context((struct nanosync_http_cancellation_context){-1, -1});
    check_handoff(0, 0);
    check_handoff(1, 0);
    check_handoff(0, 1);
    check_handoff(1, 1);
    return 0;
}

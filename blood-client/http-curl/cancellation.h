#ifndef NANOSYNC_HTTP_CANCELLATION_H
#define NANOSYNC_HTTP_CANCELLATION_H

#include <stdint.h>

// Borrowed descriptors only: join every user before closing or reusing either fd.
struct nanosync_http_cancellation_context {
    int32_t cancel_fd;
    int32_t peer_fd;
};

void nanosync_http_capture_cancellation(struct nanosync_http_cancellation_context *out);
void nanosync_http_restore_cancellation(const struct nanosync_http_cancellation_context *context);

#endif

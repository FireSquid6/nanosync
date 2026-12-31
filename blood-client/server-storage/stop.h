#ifndef NANOSYNC_SERVER_STOP_H
#define NANOSYNC_SERVER_STOP_H

// Private native seam; the signal flag remains owned by transport.
__attribute__((visibility("hidden"))) int nanosync_server_stop_requested(void);

#endif

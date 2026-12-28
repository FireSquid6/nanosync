#include <sqlite3.h>
#include <unistd.h>
#include <errno.h>

/* Interop-only: a TEMP trigger parks the child until its owner sends SIGKILL. */
static void crash_checkpoint(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)context;
    (void)count;
    (void)values;
    const char message[] = "crash-ready\n";
    size_t written = 0;
    while (written < sizeof(message) - 1) {
        ssize_t result = write(STDOUT_FILENO, message + written, sizeof(message) - 1 - written);
        if (result < 0 && errno == EINTR) continue;
        if (result <= 0) _exit(3);
        written += (size_t)result;
    }
    for (;;) pause();
}

static int crash_after_commit(void *data, sqlite3 *database, const char *name, int pages) {
    (void)data;
    (void)database;
    (void)name;
    (void)pages;
    crash_checkpoint(NULL, 0, NULL);
    return SQLITE_OK;
}

static void arm_commit(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)count;
    (void)values;
    sqlite3_wal_hook(sqlite3_context_db_handle(context), crash_after_commit, NULL);
    sqlite3_result_null(context);
}

static int register_checkpoint(sqlite3 *database, char **error, const sqlite3_api_routines *api) {
    (void)error;
    (void)api;
    int result = sqlite3_create_function(database, "interop_crash", 0, SQLITE_UTF8, NULL,
        crash_checkpoint, NULL, NULL);
    if (result != SQLITE_OK) return result;
    return sqlite3_create_function(database, "interop_arm_commit", 0, SQLITE_UTF8, NULL,
        arm_commit, NULL, NULL);
}

int nanosync_interop_arm_crash(void) {
    return sqlite3_auto_extension((void (*)(void))register_checkpoint);
}

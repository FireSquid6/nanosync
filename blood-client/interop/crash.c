#include <sqlite3.h>
#include <unistd.h>
#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <sys/stat.h>

static char drain_gate[4096];
static int drain_pending;
extern int nanosync_foreground_stopping(void);

static void drain_checkpoint(sqlite3_context *context, int count, sqlite3_value **values) {
    (void)count;
    (void)values;
    if (!drain_pending) { sqlite3_result_null(context); return; }
    drain_pending = 0;
    const char ready[] = "mutation-ready\n";
    if (write(STDOUT_FILENO, ready, sizeof ready - 1) != sizeof ready - 1) _exit(3);
    int gate = open(drain_gate, O_RDONLY | O_CLOEXEC);
    if (gate < 0) _exit(3);
    char byte;
    ssize_t result;
    do { result = read(gate, &byte, 1); } while (result < 0 && errno == EINTR);
    close(gate);
    if (result != 1 || !nanosync_foreground_stopping()) _exit(3);
    const char drained[] = "mutation-drained\n";
    if (write(STDOUT_FILENO, drained, sizeof drained - 1) != sizeof drained - 1) _exit(3);
    sqlite3_result_null(context);
}

static int register_drain(sqlite3 *database, char **error, const sqlite3_api_routines *api) {
    (void)api;
    const char *path = sqlite3_db_filename(database, "main");
    if (!path || !*path) return SQLITE_OK;
    int result = sqlite3_create_function(database, "interop_drain", 0, SQLITE_UTF8, NULL,
        drain_checkpoint, NULL, NULL);
    if (result != SQLITE_OK) return result;
    // This TEMP trigger stops after filesystem installation, inside the verified apply commit.
    return sqlite3_exec(database,
        "CREATE TEMP TRIGGER interop_cancel_apply AFTER UPDATE OF state ON operations "
        "WHEN NEW.kind='apply' AND NEW.state='done' BEGIN SELECT interop_drain(); END;",
        NULL, NULL, error);
}

int nanosync_interop_arm_drain(const char *path) {
    if (strlen(path) >= sizeof drain_gate || mkfifo(path, 0600) < 0) return -1;
    strcpy(drain_gate, path);
    drain_pending = 1;
    return sqlite3_auto_extension((void (*)(void))register_drain);
}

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

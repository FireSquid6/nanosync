#include <limits.h>
#include <stdint.h>
#include <string.h>
#include <sqlite3.h>

sqlite3 *nanosync_sqlite_open(const char *path, int32_t readonly) {
    if (!sqlite3_threadsafe()) return NULL;
    sqlite3 *database = NULL;
    int flags = SQLITE_OPEN_NOFOLLOW | (readonly ? SQLITE_OPEN_READONLY : SQLITE_OPEN_READWRITE);
    if (strcmp(path, ":memory:") == 0 && !readonly) flags |= SQLITE_OPEN_CREATE;
    if (sqlite3_open_v2(path, &database, flags, NULL) != SQLITE_OK) {
        sqlite3_close_v2(database);
        return NULL;
    }
    return database;
}

int32_t nanosync_sqlite_exec(sqlite3 *database, const char *sql) {
    return sqlite3_exec(database, sql, NULL, NULL, NULL);
}

sqlite3_stmt *nanosync_sqlite_prepare(sqlite3 *database, const char *sql) {
    sqlite3_stmt *statement = NULL;
    const char *tail = NULL;
    if (sqlite3_prepare_v2(database, sql, -1, &statement, &tail) != SQLITE_OK) return NULL;
    if (tail[strspn(tail, " \t\r\n")] == '\0') return statement;
    sqlite3_finalize(statement);
    return NULL;
}

int32_t nanosync_sqlite_bind_text(sqlite3_stmt *statement, int32_t index,
                                 const uint8_t *value, size_t length) {
    if (length > INT_MAX) return SQLITE_TOOBIG;
    const char *text = length ? (const char *)value : "";
    return sqlite3_bind_text(statement, index, text, (int)length, SQLITE_TRANSIENT);
}

int32_t nanosync_sqlite_bind_blob(sqlite3_stmt *statement, int32_t index,
                                 const uint8_t *value, size_t length) {
    if (length > INT_MAX) return SQLITE_TOOBIG;
    if (!length) return sqlite3_bind_zeroblob(statement, index, 0);
    return sqlite3_bind_blob(statement, index, value, (int)length, SQLITE_TRANSIENT);
}

int32_t nanosync_sqlite_copy_column(sqlite3_stmt *statement, int32_t index,
                                   uint8_t *output, size_t length) {
    int type = sqlite3_column_type(statement, index);
    if (type != SQLITE_TEXT && type != SQLITE_BLOB) return SQLITE_MISMATCH;
    const void *value = NULL;
    if (type == SQLITE_TEXT) {
        value = sqlite3_column_text(statement, index);
    } else {
        value = sqlite3_column_blob(statement, index);
    }

    if ((size_t)sqlite3_column_bytes(statement, index) != length) return SQLITE_MISMATCH;
    if (!length) return SQLITE_OK;
    if (!value) return SQLITE_NOMEM;
    memcpy(output, value, length);
    return SQLITE_OK;
}

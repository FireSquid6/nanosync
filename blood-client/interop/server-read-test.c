// Functional same-descriptor checks on private synthetic files only.
#define _GNU_SOURCE
#include <unistd.h>
#include <openssl/evp.h>
#include <sys/stat.h>
static ssize_t checked_compare_pread(int fd, void *data, size_t size, off_t offset);
static int checked_compare_stat(int fd, struct stat *info);
#define pread checked_compare_pread
#define fstat checked_compare_stat
static ssize_t checked_inspect_read(int fd, void *data, size_t size);
static int checked_stage_link(int source, const char *name, int target, const char *leaf, int flags);
#define linkat checked_stage_link
static EVP_MD_CTX *checked_hash_new(void);
static void checked_hash_free(EVP_MD_CTX *hash);
static int checked_hash_init(EVP_MD_CTX *hash, const EVP_MD *type, ENGINE *engine);
static int checked_hash_update(EVP_MD_CTX *hash, const void *data, size_t size);
static int checked_hash_final(EVP_MD_CTX *hash, unsigned char *out, unsigned int *size);
#define read checked_inspect_read
#define EVP_MD_CTX_new checked_hash_new
#define EVP_MD_CTX_free checked_hash_free
#define EVP_DigestInit_ex checked_hash_init
#define EVP_DigestUpdate checked_hash_update
#define EVP_DigestFinal_ex checked_hash_final
#include "../server-storage/disk.c"
#undef read
#undef pread
#undef fstat
#undef linkat
#undef EVP_MD_CTX_new
#undef EVP_MD_CTX_free
#undef EVP_DigestInit_ex
#undef EVP_DigestUpdate
#undef EVP_DigestFinal_ex
#undef _POSIX_C_SOURCE
#include <sys/socket.h>
static ssize_t checked_send(int fd, const void *data, size_t size, int flags);
static ssize_t checked_pread(int fd, void *data, size_t size, off_t offset);
static ssize_t stream_recv(int fd, void *data, size_t size, int flags);
static void *stream_malloc(size_t size);
static int stream_clock(clockid_t clock, struct timespec *now);
#define recv stream_recv
#define malloc stream_malloc
#define clock_gettime stream_clock
#define send checked_send
#define pread checked_pread
#include "../server-storage/transport.c"
#include "../server-storage/assets.c"
#undef send
#undef pread
#undef recv
#undef malloc
#undef clock_gettime
#include <assert.h>
#include <sys/wait.h>

static int inspect_inject, inspect_calls;
static size_t inspect_limit;
static int hash_failure, hashes_live;
static int stop_after_read, stop_on_final, cancel_signal, inspected_fd;
static int stop_after_stage_link;
static int compare_behavior, compare_calls, compare_stage, compare_writer;

static int checked_compare_stat(int fd, struct stat *info) {
    if (compare_behavior == 7 && compare_calls) { errno = EIO; return -1; }
    return fstat(fd, info);
}

static ssize_t checked_compare_pread(int fd, void *data, size_t size, off_t offset) {
    assert(size <= 65536);
    compare_calls++;
    if (compare_behavior == 2 || (compare_behavior == 3 && fd == compare_stage)) {
        errno = EIO; return -1;
    }
    if (compare_behavior == 4) return 0;
    if (compare_behavior == 5 && compare_calls == 1) { errno = EINTR; return -1; }
    if (compare_behavior == 1 && size > 4093) size = 4093;
    off_t position = lseek(fd, 0, SEEK_CUR);
    assert(position >= 0);
    ssize_t result = pread(fd, data, size, offset);
    assert(lseek(fd, 0, SEEK_CUR) == position);
    if (compare_calls == 1) {
        if (compare_behavior == 6) assert(!raise(SIGTERM));
        if (compare_behavior == 8) assert(!fchmod(compare_writer, 0640));
        if (compare_behavior == 9) assert(pwrite(compare_stage, "x", 1, 0) == 1);
        if (compare_behavior == 10) assert(!ftruncate(compare_writer, 1));
    }
    return result;
}

static int checked_stage_link(int source, const char *name, int target, const char *leaf, int flags) {
    int result = linkat(source, name, target, leaf, flags);
    if (!result && stop_after_stage_link) {
        stop_after_stage_link = 0;
        assert(!raise(SIGTERM));
    }
    return result;
}

static EVP_MD_CTX *checked_hash_new(void) {
    if (hash_failure == 1) { hash_failure = 0; return NULL; }
    EVP_MD_CTX *hash = EVP_MD_CTX_new();
    if (hash) hashes_live++;
    return hash;
}

static void checked_hash_free(EVP_MD_CTX *hash) {
    if (hash) { assert(hashes_live > 0); hashes_live--; }
    EVP_MD_CTX_free(hash);
}

static int checked_hash_init(EVP_MD_CTX *hash, const EVP_MD *type, ENGINE *engine) {
    if (hash_failure == 2) { hash_failure = 0; return 0; }
    return EVP_DigestInit_ex(hash, type, engine);
}

static int checked_hash_update(EVP_MD_CTX *hash, const void *data, size_t size) {
    if (hash_failure == 3) { hash_failure = 0; return 0; }
    return EVP_DigestUpdate(hash, data, size);
}

static int checked_hash_final(EVP_MD_CTX *hash, unsigned char *out, unsigned int *size) {
    if (hash_failure == 4) { hash_failure = 0; return 0; }
    int result = EVP_DigestFinal_ex(hash, out, size);
    if (stop_on_final) { stop_on_final = 0; assert(raise(cancel_signal) == 0); }
    if (hash_failure == 5) { hash_failure = 0; *size = 31; }
    return result;
}

static ssize_t checked_inspect_read(int fd, void *data, size_t size) {
    assert(size <= 65536);
    inspect_calls++;
    inspected_fd = fd;
    if (inspect_inject) {
        if (stop_after_read == inspect_calls) assert(raise(cancel_signal) == 0);
        int behavior = inspect_inject;
        inspect_inject = 0;
        if (behavior == 1) return 0;
        errno = behavior;
        return -1;
    }
    if (inspect_limit && size > inspect_limit) size = inspect_limit;
    ssize_t result = read(fd, data, size);
    if (stop_after_read == inspect_calls) assert(raise(cancel_signal) == 0);
    return result;
}

static int inject, send_calls, read_calls, read_failure;
static off_t read_offsets[4];

static ssize_t checked_send(int fd, const void *data, size_t size, int flags) {
    if (!inject) return send(fd, data, size, flags);
    assert(flags == (MSG_DONTWAIT | MSG_NOSIGNAL));
    send_calls++;
    if (inject == 2) { errno = EPIPE; return -1; }
    if (inject == 3) return 0;
    if (send_calls % 3) {
        errno = send_calls % 3 == 1 ? EAGAIN : EINTR;
        return -1;
    }
    if (size > 4093) size = 4093;
    if (send_calls == 3 && size > 2) size = 2;
    return send(fd, data, size, flags);
}

static ssize_t checked_pread(int fd, void *data, size_t size, off_t offset) {
    if (!inject) return pread(fd, data, size, offset);
    assert(size <= 65536 && read_calls < 4);
    read_offsets[read_calls++] = offset;
    if (read_failure) {
        int failure = read_failure;
        read_failure = 0;
        if (failure == 1) return 0;
        errno = failure;
        return -1;
    }
    return pread(fd, data, size, offset);
}

static int descriptor_count(void) {
    DIR *entries = opendir("/proc/self/fd");
    assert(entries);
    int count = 0;
    while (readdir(entries)) count++;
    assert(closedir(entries) == 0);
    return count;
}

static void digest_is(const unsigned char *bytes, const char *expected) {
    char hex[65];
    for (size_t index = 0; index < 32; index++) snprintf(hex + index * 2, 3, "%02x", bytes[index]);
    assert(strcmp(hex, expected) == 0);
}

static void transfer(int file, uint64_t length, uint64_t start, uint64_t end) {
    int sockets[2];
    assert(socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sockets) == 0);
    pid_t reader = fork();
    assert(reader >= 0);
    if (!reader) {
        assert(close(sockets[0]) == 0);
        unsigned char buffer[65536];
        uint64_t used = 0;
        for (;;) {
            ssize_t size = read(sockets[1], buffer, sizeof(buffer));
            if (size < 0 && errno == EINTR) continue;
            assert(size >= 0);
            if (!size) break;
            for (ssize_t index = 0; index < size; index++) {
                unsigned char expected = used < 6 ? (unsigned char)"header"[used] : 0;
                assert(buffer[index] == expected);
                used++;
            }
        }
        assert(used == 6 + end - start);
        assert(close(sockets[1]) == 0);
        _exit(0);
    }
    assert(close(sockets[1]) == 0);
    assert(nanosync_server_file_reply(sockets[0], file, length, start, end,
        (const unsigned char *)"header", 6) == 0);
    assert(close(sockets[0]) == 0);
    int status;
    assert(waitpid(reader, &status, 0) == reader);
    assert(WIFEXITED(status) && WEXITSTATUS(status) == 0);
}

static void inspect_checks(int writer, struct server_disk *disk, int baseline) {
    const size_t length = 70003;
    unsigned char bytes[70003], expected[112], actual[112];
    for (size_t index = 0; index < length; index++) bytes[index] = (unsigned char)(index * 37);
    assert(ftruncate(writer, (off_t)length) == 0);
    assert(pwrite(writer, bytes, length, 0) == (ssize_t)length);
    assert(nanosync_server_inspect(disk, "object", length, expected, sizeof(expected)) == length);
    assert(memcmp(expected, bytes, 80) == 0);
    unsigned int digest_length;
    unsigned char digest[32];
    assert(EVP_Digest(bytes, length, digest, &digest_length, EVP_sha256(), NULL) == 1);
    assert(digest_length == 32 && memcmp(expected + 80, digest, 32) == 0);

    const int behaviors[] = { 0, EINTR, 1, EIO, EAGAIN };
    for (size_t index = 0; index < sizeof(behaviors) / sizeof(*behaviors); index++) {
        int file = object_open(disk, "object");
        assert(file >= 0);
        struct file_inspect cursor;
        file_inspect_init(&cursor, file, length, actual);
        assert(!cursor.done && cursor.hash);
        inspect_inject = behaviors[index];
        inspect_limit = 37;
        inspect_calls = 0;

        for (unsigned steps = 0; !cursor.done; steps++) {
            assert(steps < 2000);
            int calls = inspect_calls;
            uint64_t used = cursor.used;
            file_inspect_step(&cursor);
            assert(inspect_calls == calls + 1);
            if (!steps && behaviors[index] == EINTR)
                assert(!cursor.done && cursor.used == used && lseek(file, 0, SEEK_CUR) == 0);
            assert(lseek(file, 0, SEEK_CUR) == (off_t)cursor.used);
        }
        int behavior = behaviors[index];
        int64_t result = (int64_t)length;
        if (behavior == 1) result = 0;
        if (behavior == EIO || behavior == EAGAIN) result = -behavior;
        assert(cursor.result == result && !cursor.hash);
        if (!behavior || behavior == EINTR) assert(memcmp(actual, expected, 112) == 0);
        int calls = inspect_calls;
        file_inspect_step(&cursor);
        assert(inspect_calls == calls && cursor.result == result);
        file_inspect_close(&cursor);
        assert(fcntl(file, F_GETFD) >= 0 && close(file) == 0);
        assert(descriptor_count() == baseline);
    }
    inspect_limit = 0;

    int file = object_open(disk, "object");
    assert(file >= 0);
    struct file_inspect cursor;
    memset(actual, 0xa5, sizeof(actual));
    file_inspect_init(&cursor, file, length + 1, actual);
    assert(cursor.done && cursor.result == length && !cursor.hash && actual[0] == 0xa5);
    file_inspect_close(&cursor);
    file_inspect_init(&cursor, file, length, actual);
    file_inspect_step(&cursor);
    assert(!cursor.done && cursor.hash && cursor.used == 65536);
    inspect_inject = 1;
    file_inspect_step(&cursor);
    assert(cursor.done && cursor.result == 65536 && !cursor.hash);
    assert(EVP_Digest(bytes, 65536, digest, &digest_length, EVP_sha256(), NULL) == 1);
    assert(memcmp(actual, bytes, 80) == 0 && memcmp(actual + 80, digest, 32) == 0);

    assert(lseek(file, 0, SEEK_SET) == 0);
    file_inspect_init(&cursor, file, length, actual);
    file_inspect_step(&cursor);
    assert(!cursor.done && cursor.hash && cursor.used == 65536);
    file_inspect_close(&cursor);
    file_inspect_close(&cursor);
    assert(!cursor.hash && fcntl(file, F_GETFD) >= 0);
    assert(close(file) == 0 && descriptor_count() == baseline);
    assert(ftruncate(writer, 0) == 0);
}

static void verify_checks(int writer, struct server_disk *disk, int baseline) {
    const uint64_t length = 8388609;
    unsigned char expected[112], actual[112], untouched[112];
    memset(untouched, 0xa5, sizeof(untouched));
    assert(ftruncate(writer, (off_t)length) == 0);
    assert(pwrite(writer, untouched, 80, 0) == 80);
    assert(nanosync_server_inspect(disk, "object", length, expected, sizeof(expected)) == length);
    assert(memcmp(expected, untouched, 80) == 0 && hashes_live == 0);

    struct file_verify owner;
    file_verify_begin(&owner, disk, "object", length);
    int file = owner.inspect.file;
    assert(file >= 0 && !owner.inspect.done && hashes_live == 1);
    memcpy(actual, untouched, sizeof(actual));
    assert(file_verify_take(&owner, actual) == -EAGAIN);

    inspect_calls = 0;
    inspect_inject = EINTR;
    file_verify_step(&owner);
    assert(inspect_calls == 1 && owner.inspect.used == 0 && !owner.inspect.done);
    file_verify_step(&owner);
    assert(inspect_calls == 2 && owner.inspect.used == 65536 && hashes_live == 1);
    assert(file_verify_take(&owner, actual) == -EAGAIN);
    assert(memcmp(actual, untouched, sizeof(actual)) == 0);

    file_verify_close(&owner);
    assert(file_verify_take(&owner, actual) == -ECANCELED);
    assert(owner.inspect.done && !owner.inspect.hash && hashes_live == 0);
    assert(fcntl(file, F_GETFD) == -1 && errno == EBADF);

    int reused = dup(writer);
    assert(reused >= 0);
    file_verify_close(&owner);
    file_verify_step(&owner);
    assert(inspect_calls == 2 && fcntl(reused, F_GETFD) >= 0);
    assert(close(reused) == 0 && descriptor_count() == baseline);

    // Distinct terminal paths retain exact errors and never publish partial output.
    const int failures[] = { 0, 1, 2, 3, 4, 5, 100 + EIO, 100 + EAGAIN, -1, -2 };
    for (size_t index = 0; index < sizeof(failures) / sizeof(*failures); index++) {
        int failure = failures[index];
        hash_failure = failure > 0 && failure <= 5 ? failure : 0;
        file_verify_begin(&owner, disk, "object", length);
        file = owner.inspect.file;
        if (failure >= 100) inspect_inject = failure - 100;
        if (failure == -1) {
            file_verify_step(&owner);
            assert(owner.inspect.used == 65536 && !owner.inspect.done);
        }
        if (failure < 0) inspect_inject = 1;
        for (unsigned steps = 0; !owner.inspect.done; steps++) {
            assert(steps < 140);
            int calls = inspect_calls;
            file_verify_step(&owner);
            assert(inspect_calls == calls + 1);
        }
        assert(hashes_live == 0 && !owner.inspect.hash && hash_failure == 0);
        memcpy(actual, untouched, sizeof(actual));
        int result = file_verify_take(&owner, actual);
        int error = failure == 100 + EAGAIN ? -EAGAIN : -EIO;
        if (failure < 0) error = -EBADMSG;
        if (!failure) {
            assert(result == file && memcmp(actual, expected, sizeof(actual)) == 0);
            assert(lseek(file, 0, SEEK_CUR) == (off_t)length);
            memcpy(actual, untouched, sizeof(actual));
            assert(file_verify_take(&owner, actual) == -EBADF);
        } else {
            assert(result == error && owner.inspect.file == -1);
            assert(file_verify_take(&owner, actual) == error);
            if (file >= 0) assert(fcntl(file, F_GETFD) == -1 && errno == EBADF);
        }
        assert(memcmp(actual, untouched, sizeof(actual)) == 0);

        int calls = inspect_calls;
        file_verify_step(&owner);
        file_verify_close(&owner);
        file_verify_close(&owner);
        assert(inspect_calls == calls && hashes_live == 0);
        if (!failure) assert(fcntl(file, F_GETFD) >= 0 && close(file) == 0);
        assert(descriptor_count() == baseline);
        if (failure) {
            hash_failure = failure > 0 && failure <= 5 ? failure : 0;
            if (failure >= 100) inspect_inject = failure - 100;
            if (failure < 0) inspect_inject = 1;
            assert(nanosync_server_read_open(disk, "object", length, actual, sizeof(actual)) == error);
            assert(memcmp(actual, untouched, sizeof(actual)) == 0);
            assert(hashes_live == 0 && descriptor_count() == baseline);
        }
    }

    file_verify_begin(&owner, disk, "object", length);
    file = owner.inspect.file;
    while (!owner.inspect.done) file_verify_step(&owner);
    assert(owner.inspect.result == (int64_t)length && hashes_live == 0);
    file_verify_close(&owner);
    assert(fcntl(file, F_GETFD) == -1 && errno == EBADF);
    assert(file_verify_take(&owner, actual) == -EBADF);
    assert(memcmp(actual, untouched, sizeof(actual)) == 0);
    assert(descriptor_count() == baseline);

    const char *keys[] = { "absent", "../object", "object", "object", "object", "object" };
    const uint64_t lengths[] = { length, length, length + 1, 8388608, 67108865, 67108864 };
    const int errors[] = { -ENOENT, -EINVAL, -EBADMSG, -EINVAL, -EINVAL, -EBADMSG };
    for (size_t index = 0; index < sizeof(errors) / sizeof(*errors); index++) {
        file_verify_begin(&owner, disk, keys[index], lengths[index]);
        assert(owner.inspect.done && owner.inspect.file == -1 && hashes_live == 0);
        memcpy(actual, untouched, sizeof(actual));
        assert(file_verify_take(&owner, actual) == errors[index]);
        file_verify_close(&owner);
        assert(memcmp(actual, untouched, sizeof(actual)) == 0);
        assert(descriptor_count() == baseline);
    }
    assert(nanosync_server_read_open(disk, "object", length, actual, 111) == -EINVAL);
    assert(fchmod(writer, 0640) == 0);
    file_verify_begin(&owner, disk, "object", length);
    assert(file_verify_take(&owner, actual) == -EPERM);
    file_verify_close(&owner);
    assert(memcmp(actual, untouched, sizeof(actual)) == 0);
    assert(fchmod(writer, 0600) == 0 && descriptor_count() == baseline);
    assert(ftruncate(writer, 0) == 0 && hashes_live == 0);
}

static void cancellation_checks(int writer, struct server_disk *disk, int baseline) {
    const uint64_t length = 8388609;
    unsigned char expected[112], actual[112], untouched[112];
    memset(untouched, 0xa5, sizeof(untouched));
    assert(ftruncate(writer, (off_t)length) == 0);
    assert(nanosync_server_inspect(disk, "object", length, expected, sizeof(expected)) == length);
    struct sigaction action = { .sa_handler = stop_server }, old_term, old_int;
    sigemptyset(&action.sa_mask);
    assert(sigaction(SIGTERM, &action, &old_term) == 0);
    assert(sigaction(SIGINT, &action, &old_int) == 0);

    // Negative cases cancel in digest finalization (-1) or an interrupted first read (-2).
    const int boundaries[] = { 0, 1, 3, 129, 130, -1, -2 };
    for (int signal_index = 0; signal_index < 2; signal_index++) {
        cancel_signal = signal_index ? SIGINT : SIGTERM;
        for (size_t index = 0; index < sizeof(boundaries) / sizeof(*boundaries); index++) {
            int boundary = boundaries[index];
            stopping = inspect_calls = 0;
            inspected_fd = -1;
            stop_after_read = boundary > 0 ? boundary : 0;
            inspect_inject = boundary == -2 ? EINTR : 0;
            if (inspect_inject) stop_after_read = 1;
            stop_on_final = boundary == -1;
            if (!boundary) assert(raise(cancel_signal) == 0);

            memcpy(actual, untouched, sizeof(actual));
            assert(nanosync_server_read_open(disk, "object", length, actual, sizeof(actual)) == -ECANCELED);
            assert(nanosync_server_stop_requested());
            int expected_calls = boundary;
            if (boundary < 0) expected_calls = boundary == -2 ? 1 : 130;
            assert(inspect_calls == expected_calls);
            assert(memcmp(actual, untouched, sizeof(actual)) == 0);
            assert(hashes_live == 0 && descriptor_count() == baseline);
            if (inspected_fd >= 0) assert(fcntl(inspected_fd, F_GETFD) == -1 && errno == EBADF);
            stop_after_read = stop_on_final = 0;
        }
    }

    // Offline inspection ignores the serving flag and still returns every output byte.
    assert(nanosync_server_inspect(disk, "object", length, actual, sizeof(actual)) == length);
    assert(memcmp(actual, expected, sizeof(actual)) == 0);
    stopping = 0;
    int file = (int)nanosync_server_read_open(disk, "object", length, actual, sizeof(actual));
    assert(file >= 0 && memcmp(actual, expected, sizeof(actual)) == 0);
    assert(lseek(file, 0, SEEK_CUR) == (off_t)length && close(file) == 0);
    assert(hashes_live == 0 && descriptor_count() == baseline);
    assert(sigaction(SIGTERM, &old_term, NULL) == 0);
    assert(sigaction(SIGINT, &old_int, NULL) == 0);
    assert(ftruncate(writer, 0) == 0);
}

static void cursor_checks(int writer, struct server_disk *disk, int baseline) {
    const uint64_t length = 67108864, start = 65530;
    unsigned char expected[70006];
    memcpy(expected, "header", 6);
    for (size_t index = 6; index < sizeof(expected); index++)
        expected[index] = (unsigned char)(index * 37);
    assert(pwrite(writer, expected + 6, sizeof(expected) - 6, start) == sizeof(expected) - 6);
    unsigned char metadata[112];
    int file = (int)nanosync_server_read_open(disk, "object", length, metadata, sizeof(metadata));
    assert(file >= 0);

    int sockets[2];
    assert(socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sockets) == 0);
    struct file_write cursor;
    assert(file_write_init(&cursor, sockets[0], file, length - 1, start, start + 70000,
        expected, 6) == -EIO);
    assert(file_write_init(&cursor, sockets[0], sockets[1], length, start, start + 70000,
        expected, 6) == -EIO);
    assert(fchmod(writer, 0640) == 0);
    assert(file_write_init(&cursor, sockets[0], file, length, start, start + 70000,
        expected, 6) == -EIO);
    assert(fchmod(writer, 0600) == 0);
    unsigned char byte;
    assert(recv(sockets[1], &byte, 1, MSG_DONTWAIT) == -1 && errno == EAGAIN);

    assert(file_write_init(&cursor, sockets[0], file, length, start, start + 70000,
        expected, 6) == 0);

    cursor.deadline = INT64_MAX;
    inject = 1;
    send_calls = read_calls = 0;
    read_failure = EINTR;

    size_t received = 0;
    int result = FILE_WRITE_MORE;
    for (unsigned steps = 0; result == FILE_WRITE_MORE; steps++) {
        assert(steps < 200);
        struct file_write before;
        memcpy(&before, &cursor, sizeof(before));
        int sends = send_calls, reads = read_calls;
        result = file_write_step(&cursor);
        assert(result == FILE_WRITE_MORE || result == FILE_WRITE_DONE);
        assert(cursor.deadline == before.deadline);
        if (sends != send_calls && send_calls % 3 && reads == read_calls)
            assert(memcmp(&cursor, &before, sizeof(cursor)) == 0);

        unsigned char buffer[8192];
        ssize_t size = recv(sockets[1], buffer, sizeof(buffer), MSG_DONTWAIT);
        if (size < 0) { assert(errno == EAGAIN); continue; }
        assert(size > 0 && received + (size_t)size <= sizeof(expected));
        assert(memcmp(buffer, expected + received, (size_t)size) == 0);
        received += (size_t)size;
    }
    assert(received == sizeof(expected));
    assert(read_calls == 3 && read_offsets[0] == start && read_offsets[1] == start &&
        read_offsets[2] == start + 65536);
    assert(lseek(file, 0, SEEK_CUR) == (off_t)length);

    int sends = send_calls, reads = read_calls;
    assert(file_write_step(&cursor) == FILE_WRITE_DONE);
    assert(send_calls == sends && read_calls == reads);

    // Terminal failures latch: the owner aborts, never retries or appends a second response.
    const int failures[] = { ECANCELED, ETIMEDOUT, EPIPE, 0, 1, EIO, EAGAIN, ECANCELED, ETIMEDOUT };
    for (size_t index = 0; index < sizeof(failures) / sizeof(*failures); index++) {
        assert(file_write_init(&cursor, sockets[0], file, length, start, start + 70000,
            expected, 6) == 0);
        cursor.deadline = INT64_MAX;
        inject = 1;
        send_calls = 2;
        read_calls = 0;

        assert(file_write_step(&cursor) == FILE_WRITE_MORE && cursor.header_offset == 2);
        unsigned char header[6];
        assert(recv(sockets[1], header, 2, 0) == 2 && memcmp(header, expected, 2) == 0);

        if (index >= 7) {
            inject = 0;
            assert(file_write_step(&cursor) == FILE_WRITE_MORE && cursor.header_offset == 6);
            assert(recv(sockets[1], header, 4, 0) == 4);
            assert(file_write_step(&cursor) == FILE_WRITE_MORE && cursor.chunk_length == 65536);
            assert(cursor.chunk_offset == 0);
            inject = 1;
        }
        int failure = failures[index];
        if (failure == ECANCELED) stopping = 1;
        else if (failure == ETIMEDOUT) cursor.deadline = 0;
        else if (failure == EPIPE) inject = 2;
        else if (!failure) inject = 3;
        else {
            inject = 0;
            assert(file_write_step(&cursor) == FILE_WRITE_MORE && cursor.header_offset == 6);
            assert(recv(sockets[1], header, 4, 0) == 4 && memcmp(header, expected + 2, 4) == 0);
            inject = 1;
            read_failure = failure;
        }

        int error = -EIO;
        if (failure == ECANCELED || failure == ETIMEDOUT || failure == EAGAIN) error = -failure;
        assert(file_write_step(&cursor) == error);
        stopping = 0;
        sends = send_calls;
        reads = read_calls;
        assert(file_write_step(&cursor) == error);
        assert(send_calls == sends && read_calls == reads);
        assert(recv(sockets[1], header, sizeof(header), MSG_DONTWAIT) == -1 && errno == EAGAIN);
    }

    inject = 0;
    assert(fcntl(file, F_GETFD) >= 0 && fcntl(sockets[0], F_GETFD) >= 0);
    assert(close(sockets[0]) == 0 && close(sockets[1]) == 0 && close(file) == 0);
    assert(descriptor_count() == baseline);
}

static void ordinary_chunk_checks(int writer, struct server_disk *disk, int baseline) {
    const uint64_t lengths[] = { 97, 4194400 };
    for (size_t index = 0; index < sizeof(lengths) / sizeof(*lengths); index++) {
        uint64_t length = lengths[index];
        assert(ftruncate(writer, 0) == 0 && ftruncate(writer, (off_t)length) == 0);
        unsigned char out[112];
        int file = (int)nanosync_server_read_open(disk, "object", length, out, sizeof(out));
        assert(file >= 0 && file == inspected_fd);
        assert(lseek(file, 0, SEEK_CUR) == (off_t)length);
        transfer(file, length, 0, length);
        transfer(file, length, length - 1, length);
        assert(lseek(file, 0, SEEK_CUR) == (off_t)length);
        assert(close(file) == 0 && descriptor_count() == baseline);

        assert(ftruncate(writer, 8388610) == 0);
        inspect_calls = 0;
        memset(out, 0xa5, sizeof(out));
        assert(nanosync_server_read_open(disk, "object", length, out, sizeof(out)) == -EFBIG);
        assert(inspect_calls == 0 && out[0] == 0xa5 && hashes_live == 0);
        assert(nanosync_server_read_open(disk, "object", 8388609, out, sizeof(out)) == -EBADMSG);
        assert(descriptor_count() == baseline);

        assert(symlinkat("object", disk->objects, "fixture-alias") == 0);
        assert(nanosync_server_read_open(disk, "fixture-alias", length, out, sizeof(out)) == -ELOOP);
        assert(unlinkat(disk->objects, "fixture-alias", 0) == 0);
        assert(fchmod(writer, 0644) == 0);
        assert(nanosync_server_read_open(disk, "object", length, out, sizeof(out)) == -EPERM);
        assert(fchmod(writer, 0600) == 0);
        assert(descriptor_count() == baseline);
    }
    const uint64_t retained[] = { 0, 1, 96, 4194401, 8388608, 67108865 };
    for (size_t index = 0; index < sizeof(retained) / sizeof(*retained); index++) {
        unsigned char out[112];
        struct file_write cursor;
        assert(nanosync_server_read_open(disk, "object", retained[index], out, sizeof(out)) == -EINVAL);
        assert(file_write_init(&cursor, -1, writer, retained[index], 0, retained[index], out, 1) == -EINVAL);
        assert(descriptor_count() == baseline);
    }
}

static int stream_testing;
static int64_t stream_now = 1000;
static size_t stream_expected_read, stream_body_allocations;

static int stream_clock(clockid_t clock, struct timespec *now) {
    if (!stream_testing || clock != CLOCK_MONOTONIC) return clock_gettime(clock, now);
    now->tv_sec = stream_now / 1000;
    now->tv_nsec = (stream_now % 1000) * 1000000;
    return 0;
}

static void *stream_malloc(size_t size) {
    if (stream_testing) stream_body_allocations++;
    return malloc(size);
}

static ssize_t stream_recv(int fd, void *data, size_t size, int flags) {
    if (stream_testing) assert(size <= RECEIVE_SCRATCH);
    if (stream_expected_read) {
        assert(stream_expected_read <= size);
        int mode = fcntl(fd, F_GETFL);
        assert(mode >= 0 && !fcntl(fd, F_SETFL, mode & ~O_NONBLOCK));
        assert(recv(fd, data, stream_expected_read, MSG_PEEK | MSG_WAITALL) ==
            (ssize_t)stream_expected_read);
        assert(!fcntl(fd, F_SETFL, mode));
        stream_expected_read = 0;
    }
    return recv(fd, data, size, flags);
}

struct stream_stage {
    struct stream_validation validation;
    size_t calls, largest;
    int disposals, fail_append;
};

static int stream_append(void *context, const unsigned char *bytes, size_t size) {
    struct stream_stage *stage = context;
    assert(size && size <= RECEIVE_SCRATCH && size <= 65536);
    stage->calls++;
    if (size > stage->largest) stage->largest = size;
    if (stage->fail_append) return -EIO;
    return staged_write_append(&stage->validation.write, bytes, size);
}

static int stream_dispose(void *context) {
    struct stream_stage *stage = context;
    assert(stage->disposals++ == 0);
    return stream_validation_abort(&stage->validation);
}

static void stream_send(int client, const unsigned char *bytes, size_t length) {
    while (length) {
        ssize_t size = send(client, bytes, length, MSG_NOSIGNAL);
        if (size < 0 && errno == EINTR) continue;
        assert(size > 0);
        bytes += size;
        length -= (size_t)size;
    }
}

// Positive fstat/open/read checks hold a real unpublished stage at both barriers.
static void stream_held(struct ingress_handoff *handoff, struct stream_stage *stage,
    const unsigned char *bytes, size_t length, int client) {
    struct receive_slot *slot = &handoff->owner->slots[handoff->slot];
    assert(!slot->conn->body && !slot->conn->body_length && !stream_body_allocations);
    assert(slot->parse.parser.data == slot->conn);
    assert(slot->parse.parser.settings == &slot->parse.settings);
    assert(slot->parse.settings.on_body == body_part);
    struct staged_write *write = &stage->validation.write;
    assert(handoff->sink.received == length && write->received == length);
    assert(!stage->disposals && write->file >= 0 && write->parent == -1);
    struct stat info;
    assert(!fstat(write->file, &info) && info.st_size == (off_t)length && info.st_nlink == 1);
    assert(faccessat(write->disk->objects, "validated-target", F_OK, 0) == -1 && errno == ENOENT);
    int file = openat(write->disk->temporary, write->staged, O_RDONLY | O_CLOEXEC);
    assert(file >= 0);
    unsigned char buffer[RECEIVE_SCRATCH];
    size_t used = 0;
    while (used < length) {
        size_t piece = length - used;
        if (piece > sizeof(buffer)) piece = sizeof(buffer);
        assert(read(file, buffer, piece) == (ssize_t)piece);
        assert(!memcmp(buffer, bytes + used, piece));
        used += piece;
    }
    assert(!close(file));
    unsigned char reply;
    assert(recv(client, &reply, 1, MSG_DONTWAIT) == -1 && errno == EAGAIN);
    int64_t out[2];
    assert(!ingress_handoff_next(handoff, out) && out[0] == -EBUSY);
    assert(ingress_handoff_resume(handoff) == -EINVAL);
}

enum stream_case { STREAM_DONE, STREAM_EOF, STREAM_ABORT, STREAM_STOP,
    STREAM_EXPIRE, STREAM_CLOSE, STREAM_IO_FAILURE, STREAM_BAD_DIGEST,
    STREAM_BAD_LENGTH, STREAM_PUBLISH, STREAM_EXISTS, STREAM_VALID_STOP,
    STREAM_POSTLINK_STOP, STREAM_VALIDATE_STOP, STREAM_INSPECT_ABORT, STREAM_FILE_LENGTH,
    STREAM_IDENTICAL_CASE, STREAM_DIFFERENT_CASE, STREAM_SHORT_COMPARE,
    STREAM_EXISTING_READ_ERROR, STREAM_STAGE_READ_ERROR, STREAM_COMPARE_EOF,
    STREAM_COMPARE_EINTR, STREAM_COMPARE_STOP, STREAM_COMPARE_STAT_ERROR,
    STREAM_COMPARE_MODE_ERROR, STREAM_COMPARE_STAGE_CHANGE, STREAM_COMPARE_LENGTH_CHANGE };

// Structurally valid chunk frame, with deterministic opaque payload/tag (not authenticated).
static void stream_frame(unsigned char *bytes, size_t length) {
    for (size_t index = 0; index < length; index++) bytes[index] = (unsigned char)('a' + index % 26);
    memset(bytes, 0, 80);
    memcpy(bytes, "NSOBJ001", 8);
    bytes[9] = bytes[11] = bytes[12] = 1;
    const unsigned char vault[16] = {0x12,0x34,0x56,0x78,0x12,0x34,0x42,0x34,
        0x82,0x34,0x12,0x34,0x56,0x78,0x9a,0xbc};
    memcpy(bytes + 16, vault, sizeof(vault));
    memset(bytes + 32, 0x11, 32);
    for (size_t index = 0; index < 8; index++) {
        bytes[71 - index] = bytes[79 - index] = (unsigned char)((length - 96) >> (8 * index));
    }
}

static void stream_final(struct stream_stage *stage, enum stream_case action,
    const unsigned char *bytes, size_t length) {
    struct stream_validation *owner = &stage->validation;
    struct staged_write *write = &owner->write;
    unsigned char expected[112], out[112];
    memcpy(expected, bytes, 80);
    const char *hex = length == 97 ?
        "febb999fbd46c9a696b917b0e77db6dd38f1f5a272a5ae776bea688419252958" :
        "d5e56a9b48af595af13154e8c8a40347fa5a4d298d4053af93d03068f6a7f389";
    for (size_t index = 0; index < 32; index++) {
        unsigned int byte;
        assert(sscanf(hex + index * 2, "%2x", &byte) == 1);
        expected[80 + index] = (unsigned char)byte;
    }
    unsigned char digest[32];
    memcpy(digest, expected + 80, 32);
    if (action == STREAM_BAD_DIGEST) digest[0] ^= 1;
    memset(out, 0xa5, sizeof(out));
    assert(stream_validation_take(owner, out) == -EAGAIN);
    for (size_t index = 0; index < sizeof(out); index++) assert(out[index] == 0xa5);
    if (action == STREAM_FILE_LENGTH) assert(!ftruncate(write->file, (off_t)length - 1));
    int result = stream_validation_start(owner, digest);
    if (action == STREAM_INSPECT_ABORT) {
        assert(!result && hashes_live == 1);
        assert(stream_validation_step(owner) == -EAGAIN);
        assert(inspected_fd == write->file && hashes_live == 1);
        assert(stream_validation_abort(owner) == -ECANCELED && !hashes_live);
        assert(stream_validation_abort(owner) == -ECANCELED);
        assert(stream_validation_take(owner, out) == -ECANCELED);
        assert(stream_validation_bind(owner, "validated-target/object") == -ECANCELED);
        for (size_t index = 0; index < sizeof(out); index++) assert(out[index] == 0xa5);
        return;
    }
    if (action == STREAM_VALIDATE_STOP) { stop_on_final = 1; cancel_signal = SIGTERM; }
    size_t steps = 0;
    if (!result) do {
        result = stream_validation_step(owner);
        steps++;
        assert(steps <= length / 65536 + 2);
        if (result == -EAGAIN) {
            assert(stream_validation_take(owner, out) == -EAGAIN);
            for (size_t index = 0; index < sizeof(out); index++) assert(out[index] == 0xa5);
        }
    } while (result == -EAGAIN);
    if (action == STREAM_BAD_DIGEST || action == STREAM_BAD_LENGTH ||
        action == STREAM_VALIDATE_STOP || action == STREAM_FILE_LENGTH) {
        int wanted = action == STREAM_VALIDATE_STOP ? -ECANCELED : -EBADMSG;
        stopping = 0;
        assert(result == wanted);
        assert(stream_validation_step(owner) == wanted);
        assert(stream_validation_take(owner, out) == wanted);
        for (size_t index = 0; index < sizeof(out); index++) assert(out[index] == 0xa5);
        assert(stream_validation_bind(owner, "validated-target/object") == wanted);
        return;
    }
    assert(!result && steps == length / 65536 + 1 + (length % 65536 != 0));
    assert(!hashes_live && inspected_fd == write->file);
    assert(!stream_validation_take(owner, out) && !memcmp(out, expected, sizeof(out)));
    assert(stream_validation_take(owner, out) == -EAGAIN);
    assert(write->parent == -1 && write->file == owner->inspect.file);
    if (action == STREAM_DONE) return; // Valid evidence still aborts without an explicit bind.
    struct stat verified, published;
    assert(!fstat(write->file, &verified));
    assert(!stream_validation_bind(owner, "validated-target/object"));
    int duplicate = action >= STREAM_IDENTICAL_CASE;
    struct stat original = {0};
    if (action == STREAM_EXISTS || duplicate) {
        compare_writer = openat(write->parent, write->leaf, O_RDWR | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
        assert(compare_writer >= 0);
        assert(pwrite(compare_writer, duplicate ? bytes : (const unsigned char *)"old",
            duplicate ? length : 3, 0) == (ssize_t)(duplicate ? length : 3));
        if (action == STREAM_DIFFERENT_CASE)
            assert(pwrite(compare_writer, "!", 1, (off_t)length - 1) == 1);
        assert(!fstat(compare_writer, &original));
    }
    if (action == STREAM_VALID_STOP) assert(!raise(SIGTERM));
    if (action == STREAM_POSTLINK_STOP) stop_after_stage_link = 1;
    compare_calls = 0;
    compare_stage = write->file;
    compare_behavior = action >= STREAM_SHORT_COMPARE ? action - STREAM_SHORT_COMPARE + 1 : 0;
    int wanted = STREAM_STORED;
    if (action == STREAM_EXISTS || action == STREAM_DIFFERENT_CASE) wanted = STREAM_CONFLICT;
    if (action == STREAM_IDENTICAL_CASE || action == STREAM_SHORT_COMPARE) wanted = STREAM_IDENTICAL;
    if (action == STREAM_VALID_STOP || action == STREAM_COMPARE_STOP) wanted = -ECANCELED;
    if (action == STREAM_EXISTING_READ_ERROR || action == STREAM_STAGE_READ_ERROR ||
        action == STREAM_COMPARE_EOF || action == STREAM_COMPARE_STAT_ERROR) wanted = -EIO;
    if (action == STREAM_COMPARE_EINTR) wanted = STREAM_IDENTICAL;
    if (action == STREAM_COMPARE_MODE_ERROR) wanted = -EPERM;
    if (action == STREAM_COMPARE_STAGE_CHANGE) wanted = -EBADMSG;
    if (action == STREAM_COMPARE_LENGTH_CHANGE) wanted = -EIO;
    assert(stream_validation_publish(owner) == wanted);
    if (action == STREAM_EXISTS || action == STREAM_VALID_STOP || action == STREAM_POSTLINK_STOP)
        assert(!compare_calls);
    if (action == STREAM_IDENTICAL_CASE || action == STREAM_DIFFERENT_CASE) assert(compare_calls == 6);
    if (action == STREAM_COMPARE_EINTR) assert(compare_calls == 7);
    compare_behavior = 0;
    if (action == STREAM_EXISTS || duplicate) assert(!close(compare_writer));
    if (action == STREAM_POSTLINK_STOP) assert(stopping && !stop_after_stage_link);
    stopping = 0;
    assert(write->file == -1 && write->parent == -1 && owner->terminal);
    assert(stream_validation_publish(owner) == (wanted < 0 ? wanted : -EBADF));
    assert(stream_validation_abort(owner) == (wanted < 0 ? wanted : 0));
    int parent = openat(write->disk->objects, "validated-target", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(parent >= 0);
    if (action == STREAM_PUBLISH || action == STREAM_POSTLINK_STOP) {
        int file = openat(parent, "object", O_RDONLY | O_CLOEXEC);
        assert(file >= 0 && !fstat(file, &published));
        assert(published.st_dev == verified.st_dev && published.st_ino == verified.st_ino &&
            published.st_size == (off_t)length && published.st_nlink == 1);
        unsigned char actual[70003];
        assert(read(file, actual, length) == (ssize_t)length && !memcmp(actual, bytes, length));
        assert(!close(file) && !unlinkat(parent, "object", 0));
    } else if (action == STREAM_EXISTS || duplicate) {
        unsigned char actual[70003];
        int file = openat(parent, "object", O_RDONLY | O_CLOEXEC);
        assert(file >= 0 && !fstat(file, &published));
        assert(published.st_dev == original.st_dev && published.st_ino == original.st_ino);
        size_t retained = action == STREAM_COMPARE_LENGTH_CHANGE ? 1 : duplicate ? length : 3;
        assert(published.st_size == (off_t)retained);
        assert(read(file, actual, retained) == (ssize_t)retained);
        if (action == STREAM_DIFFERENT_CASE) {
            assert(actual[length - 1] == '!');
            actual[length - 1] = bytes[length - 1];
        }
        assert(!memcmp(actual, duplicate ? bytes : (const unsigned char *)"old", retained));
        assert(!close(file) && !unlinkat(parent, "object", 0));
    } else assert(faccessat(parent, "object", F_OK, 0) == -1 && errno == ENOENT);
    assert(!close(parent) && !unlinkat(write->disk->objects, "validated-target", AT_REMOVEDIR));
}

static void stream_exercise(int listener, struct server_disk *disk, enum stream_case action,
    size_t length, size_t prefix) {
    struct ingress_handoff handoff;
    assert(!ingress_handoff_open(&handoff, listener));
    struct sockaddr_in address;
    socklen_t address_size = sizeof(address);
    assert(!getsockname(listener, (struct sockaddr *)&address, &address_size));
    int client = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(client >= 0 && !connect(client, (struct sockaddr *)&address, address_size));
    unsigned char bytes[70003];
    assert(length <= sizeof(bytes));
    stream_frame(bytes, length);
    char headers[1024];
    int header_size = snprintf(headers, sizeof(headers),
        "PUT /v1/objects/chunk/"
        "1111111111111111111111111111111111111111111111111111111111111111 HTTP/1.1\r\n"
        "Host: localhost\r\nContent-Length: %zu\r\n"
        "Authorization: test-only-not-a-credential\r\n\r\n", length);
    assert(header_size > 0 && (size_t)header_size + prefix <= RECEIVE_SCRATCH);
    stream_send(client, (const unsigned char *)headers, (size_t)header_size);
    stream_send(client, bytes, prefix);
    stream_expected_read = (size_t)header_size + prefix;
    int64_t out[2];
    do { assert(!ingress_handoff_next(&handoff, out)); } while (out[0] == -EAGAIN);
    assert(out[0] == -EINPROGRESS && !stream_expected_read);
    struct receive_slot *slot = &handoff.owner->slots[handoff.slot];
    int socket = slot->conn->fd;
    int64_t deadline = slot->deadline;
    size_t total = slot->parse.total;
    assert(!slot->conn->body && !stream_body_allocations);
    assert(handoff.state.tail_size == prefix && !memcmp(handoff.state.tail, bytes, prefix));

    // Test-only selection: no production authorization or publication authority.
    struct stream_stage stage = {0};
    assert(!stream_validation_begin(&stage.validation, disk, length + (action == STREAM_BAD_LENGTH)));
    int file = stage.validation.write.file;
    assert(stage.validation.write.parent == -1);
    assert(!ingress_stream_begin(&handoff, &stage, stream_append, stream_dispose));
    assert(ingress_stream_begin(&handoff, &stage, stream_append, stream_dispose) == -EINVAL);
    enum ingress_stream_result result = ingress_stream_step(&handoff);
    assert(result == (prefix == length ? INGRESS_STREAM_COMPLETE : INGRESS_STREAM_INPUT));
    assert(slot->parse.total == total && slot->deadline == deadline);
    stream_held(&handoff, &stage, bytes, prefix, client);
    puts("STREAM_ACTUAL_STAGE_PREFIX_HELD_NO_BODY_HEAP_NO_PUBLICATION");
    if (prefix < length) {
        size_t calls = stage.calls;
        assert(ingress_stream_step(&handoff) == INGRESS_STREAM_INPUT && stage.calls == calls);
        assert(handoff.sink.received == prefix && slot->deadline == deadline);
    }

    if (action == STREAM_DONE || action >= STREAM_BAD_DIGEST) {
        size_t sent = prefix;
        while (sent < length) {
            size_t piece = length - sent;
            if (piece > RECEIVE_SCRATCH) piece = RECEIVE_SCRATCH;
            stream_send(client, bytes + sent, piece);
            stream_expected_read = piece;
            result = ingress_stream_step(&handoff);
            sent += piece;
            assert(result == (sent == length ? INGRESS_STREAM_COMPLETE : INGRESS_STREAM_INPUT));
            assert(slot->deadline == deadline && handoff.sink.received == sent);
            assert(slot->parse.parser.data == slot->conn && !slot->conn->body);
        }
        assert(result == INGRESS_STREAM_COMPLETE && stage.calls && stage.largest <= RECEIVE_SCRATCH);
        assert(slot->parse.total == (size_t)header_size + length);
        stream_held(&handoff, &stage, bytes, length, client);
        size_t calls = stage.calls;
        assert(ingress_stream_step(&handoff) == INGRESS_STREAM_COMPLETE && stage.calls == calls);
        puts("STREAM_DISTINCT_COMPLETE_EXACT_STAGE_HELD_NO_REQUEST_NO_PUBLICATION");
        stream_final(&stage, action, bytes, length);
        assert(!ingress_handoff_abort(&handoff));
    } else if (action == STREAM_ABORT) assert(!ingress_handoff_abort(&handoff));
    else if (action == STREAM_CLOSE) ingress_handoff_close(&handoff);
    else {
        int error = -EBADMSG;
        if (action == STREAM_EOF) assert(!shutdown(client, SHUT_WR));
        if (action == STREAM_STOP) { assert(!raise(SIGTERM)); error = -ECANCELED; }
        if (action == STREAM_EXPIRE) { stream_now = deadline; error = -ETIMEDOUT; }
        if (action == STREAM_IO_FAILURE) {
            stage.fail_append = 1;
            stream_send(client, bytes + prefix, 1);
            stream_expected_read = 1;
            error = -EIO;
        }
        assert(ingress_stream_step(&handoff) == INGRESS_STREAM_FAILED);
        assert(handoff.sink.error == error);
        stopping = 0;
    }
    assert(stage.disposals == 1 && stage.validation.write.file == -1 && stage.validation.write.parent == -1);
    assert(fcntl(socket, F_GETFD) == -1 && errno == EBADF);
    assert(fcntl(file, F_GETFD) == -1 && errno == EBADF);
    assert(faccessat(disk->temporary, stage.validation.write.staged, F_OK, 0) == -1 && errno == ENOENT);
    assert(faccessat(disk->objects, "validated-target", F_OK, 0) == -1 && errno == ENOENT);
    assert(faccessat(disk->objects, "unpublished-stream", F_OK, 0) == -1 && errno == ENOENT);
    assert(handoff.slot == -1 && !handoff.state.tail && !handoff.state.tail_size);
    for (size_t index = 0; index < sizeof(handoff.input); index++) assert(!handoff.input[index]);

    int sentinel = open("/dev/null", O_RDONLY | O_CLOEXEC);
    assert(sentinel >= 0 && ingress_handoff_abort(&handoff) == -EINVAL);
    assert(ingress_stream_step(&handoff) == INGRESS_STREAM_FAILED);
    ingress_handoff_close(&handoff);
    ingress_handoff_close(&handoff);
    assert(stage.disposals == 1 && fcntl(sentinel, F_GETFD) >= 0);
    assert(!close(sentinel) && !close(client) && fcntl(listener, F_GETFD) >= 0);
}

static void streaming_checks(void) {
    int baseline = descriptor_count();
    char directory[] = "/tmp/nanosync-stream-test-XXXXXX";
    assert(mkdtemp(directory));
    int root = open(directory, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(root >= 0 && !mkdirat(root, "stages", 0700));
    int temporary = openat(root, "stages", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(temporary >= 0);
    struct server_disk disk = { .objects = root, .temporary = temporary };

    stream_testing = 1;
    int64_t packed = nanosync_server_listen(0);
    assert(packed >= 0);
    int listener = packed >> 16;
    for (enum stream_case action = STREAM_DONE; action <= STREAM_COMPARE_LENGTH_CHANGE; action++)
        stream_exercise(listener, &disk, action, 70003, 513);
    stream_exercise(listener, &disk, STREAM_DONE, 97, 0);
    stream_exercise(listener, &disk, STREAM_DONE, 97, 97);

    assert(!close(listener) && !close(temporary));
    assert(!unlinkat(root, "stages", AT_REMOVEDIR) && !close(root) && !rmdir(directory));
    stream_testing = 0;
    assert(!stream_body_allocations && descriptor_count() == baseline);
    puts("PRIVATE_NATIVE_STREAM_STAGE_BOUNDED_EXACT_EOF_ABORT_STOP_EXPIRY_CLEAN_PASS");
    puts("PRIVATE_FINAL_VALIDATION_EXACT_EVIDENCE_STICKY_REJECT_ABORT_NOREPLACE_STOP_PASS");
    puts("PRIVATE_EXISTING_EXACT_DUPLICATE_CONFLICT_PREAD_ERRORS_STOP_DISPOSAL_PASS");
}

int main(int argc, char **argv) {
    streaming_checks();
    if (argc == 2 && !strcmp(argv[1], "--stream-only")) return 0;
    char directory[] = "/tmp/nanosync-read-test-XXXXXX";
    assert(mkdtemp(directory));
    int parent = open(directory, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(parent >= 0);
    struct server_disk disk = { .objects = parent };
    int writer = openat(parent, "object", O_CREAT | O_EXCL | O_RDWR | O_CLOEXEC, 0600);
    assert(writer >= 0 && fchmod(writer, 0600) == 0);
    unsigned char out[112];
    int baseline = descriptor_count();
    assert(nanosync_server_read_open(&disk, "object", 8388608, out, sizeof(out)) == -EINVAL);
    assert(nanosync_server_read_open(&disk, "object", 67108865, out, sizeof(out)) == -EINVAL);
    assert(nanosync_server_read_open(&disk, "absent", 8388609, out, sizeof(out)) == -ENOENT);
    assert(nanosync_server_read_open(&disk, "object", 8388609, out, sizeof(out)) == -EBADMSG);
    assert(descriptor_count() == baseline);
    ordinary_chunk_checks(writer, &disk, baseline);
    inspect_checks(writer, &disk, baseline);
    verify_checks(writer, &disk, baseline);
    cancellation_checks(writer, &disk, baseline);
    const uint64_t lengths[] = { 8388609, 9437292, 67108864 };
    const char *digests[] = {
        "4459f957d031a8b782dfee09d2c7070a4b5e6c33130a8f20ac35393fd97fc57a",
        "1dfe81154a2e08f33711d6f452a15af1375be34946455262025dbecf6916e59c",
        "3b6a07d0d404fab4e23b6d34bc6696a6a312dd92821332385e5af7c01c421351"
    };
    for (size_t index = 0; index < sizeof(lengths) / sizeof(*lengths); index++) {
        uint64_t length = lengths[index];
        assert(ftruncate(writer, (off_t)length) == 0);

        inspect_inject = EIO;
        assert(nanosync_server_read_open(&disk, "object", length, out, sizeof(out)) == -EIO);
        inspect_inject = 1;
        assert(nanosync_server_read_open(&disk, "object", length, out, sizeof(out)) == -EBADMSG);
        inspect_inject = EIO;
        assert(nanosync_server_inspect(&disk, "object", length, out, sizeof(out)) == -EIO);
        assert(descriptor_count() == baseline);

        int64_t opened = nanosync_server_read_open(&disk, "object", length, out, sizeof(out));
        assert(opened >= 0 && opened <= INT_MAX);
        int file = (int)opened;
        digest_is(out + 80, digests[index]);
        assert(lseek(file, 0, SEEK_CUR) == (off_t)length);

        transfer(file, length, 65530, 65550);
        transfer(file, length, length - 1, length);
        transfer(file, length, 0, length);

        int sockets[2];
        assert(socketpair(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0, sockets) == 0);
        assert(nanosync_server_file_reply(sockets[0], file, length, length, length + 1,
            (const unsigned char *)"header", 6) == -EINVAL);
        unsigned char byte;
        assert(recv(sockets[1], &byte, 1, MSG_DONTWAIT) == -1 && errno == EAGAIN);

        assert(send_before(sockets[0], (const unsigned char *)"x", 1, 0) == -ETIMEDOUT);
        stop_server(SIGTERM);
        assert(nanosync_server_file_reply(sockets[0], file, length, 0, length,
            (const unsigned char *)"header", 6) == -ECANCELED);
        stopping = 0;
        assert(close(sockets[1]) == 0);
        assert(nanosync_server_file_reply(sockets[0], file, length, 0, length,
            (const unsigned char *)"header", 6) != 0);
        assert(close(sockets[0]) == 0);
        // Transport borrows; the Blood Reply owns closure even on failure/abort.
        assert(fcntl(file, F_GETFD) >= 0);
        assert(close(file) == 0);
        assert(descriptor_count() == baseline);
    }
    cursor_checks(writer, &disk, baseline);
    assert(close(writer) == 0);
    assert(unlinkat(parent, "object", 0) == 0);
    assert(close(parent) == 0);
    assert(rmdir(directory) == 0);
    puts("owning verification signal cancellation/abort/failure/take-once, "
        "inspection step equality/known bytes/cleanup, "
        "read ceiling, exact SHA/length, "
        "positioned full/range, partial cursor/retry, "
        "deadline/cancel/failure passed; "
        "scratch removed");
    return 0;
}

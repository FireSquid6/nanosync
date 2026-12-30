// Functional same-descriptor checks on private synthetic files only.
#include "../server-storage/disk.c"
#undef _POSIX_C_SOURCE
#include <sys/socket.h>
static ssize_t checked_send(int fd, const void *data, size_t size, int flags);
static ssize_t checked_pread(int fd, void *data, size_t size, off_t offset);
#define send checked_send
#define pread checked_pread
#include "../server-storage/transport.c"
#undef send
#undef pread
#include <assert.h>
#include <sys/wait.h>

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

int main(void) {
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
    const uint64_t lengths[] = { 8388609, 9437292, 67108864 };
    const char *digests[] = {
        "4459f957d031a8b782dfee09d2c7070a4b5e6c33130a8f20ac35393fd97fc57a",
        "1dfe81154a2e08f33711d6f452a15af1375be34946455262025dbecf6916e59c",
        "3b6a07d0d404fab4e23b6d34bc6696a6a312dd92821332385e5af7c01c421351"
    };
    for (size_t index = 0; index < sizeof(lengths) / sizeof(*lengths); index++) {
        uint64_t length = lengths[index];
        assert(ftruncate(writer, (off_t)length) == 0);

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
    puts("read ceiling, exact SHA/length, positioned full/range, partial cursor/retry, "
        "deadline/cancel/failure passed; "
        "scratch removed");
    return 0;
}

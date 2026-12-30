// Functional same-descriptor checks on private synthetic zero-filled files only.
#include "../server-storage/disk.c"
#undef _POSIX_C_SOURCE
#include "../server-storage/transport.c"
#include <assert.h>
#include <sys/wait.h>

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
    assert(close(writer) == 0);
    assert(unlinkat(parent, "object", 0) == 0);
    assert(close(parent) == 0);
    assert(rmdir(directory) == 0);
    puts("read ceiling, exact SHA/length, positioned full/range, deadline/cancel/failure passed; "
        "scratch removed");
    return 0;
}

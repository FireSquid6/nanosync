// Deterministic private-file checks; real transport flag/handler, no timing boundary.
#include "../server-storage/transport.c"
#include "../server-storage/assets.c"
#include <assert.h>
#include <dirent.h>

void *nanosync_server_disk_open(const char *path);
void nanosync_server_disk_close(void *handle);
int32_t nanosync_server_put(void *handle, const char *key, const unsigned char *data, uint64_t length);

ssize_t __real_write(int fd, const void *data, size_t size);
int __real_fsync(int fd);
int __real_close(int fd);
int __real_fchmod(int fd, mode_t mode);
int __real_linkat(int from, const char *name, int to, const char *leaf, int flags);
int __real_unlinkat(int fd, const char *name, int flags);

enum boundary { BEFORE, CREATED, FIRST, LAST, SYNCED, CLOSED, LINKED, INTERRUPTED, SHORT, NORMAL };
static enum boundary boundary;
static int active, cancel_signal, writes, file_syncs, directory_syncs, links, unlinks, staged_fd;
static size_t written;

int __wrap_fchmod(int fd, mode_t mode) {
    int result = __real_fchmod(fd, mode);
    if (active && boundary == CREATED) {
        assert(result == 0 && raise(cancel_signal) == 0);
    }
    return result;
}

ssize_t __wrap_write(int fd, const void *data, size_t size) {
    if (!active) return __real_write(fd, data, size);
    assert(!nanosync_server_stop_requested() && size <= 65536);
    staged_fd = fd;
    writes++;
    if (boundary == INTERRUPTED) {
        assert(raise(cancel_signal) == 0);
        errno = EINTR;
        return -1;
    }
    if (boundary == SHORT && size > 17) size = 17;
    ssize_t result = __real_write(fd, data, size);
    assert(result > 0);
    written += (size_t)result;
    if (boundary == FIRST || (boundary == LAST && written == 131073))
        assert(raise(cancel_signal) == 0);
    return result;
}

int __wrap_fsync(int fd) {
    int result = __real_fsync(fd);
    if (!active) return result;
    assert(result == 0);
    struct stat info;
    assert(fstat(fd, &info) == 0);
    if (S_ISREG(info.st_mode)) {
        file_syncs++;
        staged_fd = fd;
        if (boundary == SYNCED) assert(raise(cancel_signal) == 0);
    } else {
        assert(S_ISDIR(info.st_mode));
        directory_syncs++;
    }
    return result;
}

int __wrap_close(int fd) {
    int result = __real_close(fd);
    if (active && fd == staged_fd && boundary == CLOSED) {
        assert(result == 0 && raise(cancel_signal) == 0);
    }
    return result;
}

int __wrap_linkat(int from, const char *name, int to, const char *leaf, int flags) {
    if (active) { assert(!nanosync_server_stop_requested()); links++; }
    int result = __real_linkat(from, name, to, leaf, flags);
    if (active && boundary == LINKED) {
        assert(result == 0 && raise(cancel_signal) == 0);
    }
    return result;
}

int __wrap_unlinkat(int fd, const char *name, int flags) {
    if (active) unlinks++;
    return __real_unlinkat(fd, name, flags);
}

static int entries(const char *path) {
    DIR *directory = opendir(path);
    assert(directory);
    int count = 0;
    struct dirent *entry;
    while ((entry = readdir(directory))) {
        if (strcmp(entry->d_name, ".") && strcmp(entry->d_name, "..")) count++;
    }
    assert(closedir(directory) == 0);
    return count;
}

static void check_case(const char *root, enum boundary selected, int signal_number, size_t length) {
    boundary = selected;
    cancel_signal = signal_number;
    stopping = writes = file_syncs = directory_syncs = links = unlinks = 0;
    staged_fd = -1;
    written = 0;
    void *disk = nanosync_server_disk_open(root);
    assert(disk);
    int baseline = entries("/proc/self/fd");

    unsigned char content[131073];
    memset(content, 0xa5, sizeof(content));
    if (boundary == BEFORE) assert(raise(cancel_signal) == 0);
    active = 1;
    int result = nanosync_server_put(disk, "object", content, length);
    active = 0;

    int cancelled = boundary <= CLOSED || boundary == INTERRUPTED;
    assert(result == (cancelled ? -ECANCELED : 0));
    assert(links == !cancelled && entries("/proc/self/fd") == baseline);

    char path[512];
    snprintf(path, sizeof(path), "%s/objects/.nanosync-tmp", root);
    assert(entries(path) == 0);
    snprintf(path, sizeof(path), "%s/objects/object", root);
    struct stat info;
    if (cancelled) {
        assert(lstat(path, &info) == -1 && errno == ENOENT);
        assert(nanosync_server_stop_requested());
        if (boundary == BEFORE) assert(writes == 0 && unlinks == 0);
        else assert(unlinks == 1 && directory_syncs == 2);
        if (boundary == CREATED) assert(writes == 0 && written == 0);
        if (boundary == FIRST) assert(writes == 1 && written == 65536);
        if (boundary == LAST) assert(writes == 3 && written == length);
        if (boundary == INTERRUPTED) assert(writes == 1 && written == 0);
        assert(file_syncs == (boundary == SYNCED || boundary == CLOSED));
    } else {
        assert(lstat(path, &info) == 0 && info.st_size == (off_t)length);
        assert(info.st_nlink == 1 && (info.st_mode & 0777) == 0600);
        assert(file_syncs == 1 && directory_syncs == 2 && unlinks == 1);
        int file = open(path, O_RDONLY | O_CLOEXEC);
        unsigned char actual[sizeof(content)];
        assert(file >= 0 && read(file, actual, sizeof(actual)) == (ssize_t)length);
        assert(memcmp(content, actual, length) == 0 && close(file) == 0);
        stopping = 0;
        assert(nanosync_server_put(disk, "object", content, length) == -EEXIST);
        assert(unlink(path) == 0);
    }
    nanosync_server_disk_close(disk);

    // Ordinary reopen succeeds without staging recovery after either outcome.
    stopping = 0;
    disk = nanosync_server_disk_open(root);
    assert(disk);
    nanosync_server_disk_close(disk);
}

int main(void) {
    char root[] = "/tmp/nanosync-write-stop-XXXXXX";
    assert(mkdtemp(root));
    char objects[512];
    snprintf(objects, sizeof(objects), "%s/objects", root);
    assert(mkdir(objects, 0700) == 0);
    int64_t listener = nanosync_server_listen(0);
    assert(listener >= 0 && close((int)(listener >> 16)) == 0);
    for (int signal_index = 0; signal_index < 2; signal_index++) {
        int signal_number = signal_index ? SIGINT : SIGTERM;
        for (enum boundary selected = BEFORE; selected <= NORMAL; selected++)
            check_case(root, selected, signal_number, 131073);
        check_case(root, BEFORE, signal_number, 0);
        check_case(root, SYNCED, signal_number, 0);
        check_case(root, NORMAL, signal_number, 0);
    }
    char path[512];
    snprintf(path, sizeof(path), "%s/objects/.nanosync-tmp", root);
    assert(rmdir(path) == 0);
    snprintf(path, sizeof(path), "%s/objects", root);
    assert(rmdir(path) == 0 && rmdir(root) == 0);
    puts("WRITE_STOP_SIGTERM_SIGINT_BOUNDARIES_CLEANUP_POST_LINK_NORMAL_REOPEN_PASS");
    return 0;
}

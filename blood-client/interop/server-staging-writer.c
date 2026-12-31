// Fixture-only: link unchanged disk.c with -Wl,--wrap=linkat.
#define _GNU_SOURCE
#include <assert.h>
#include <errno.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include "../server-storage/stop.h"

// Disk-only publication fixture has no serving lifecycle.
int nanosync_server_stop_requested(void) { return 0; }

void *nanosync_server_disk_open(const char *path);
void nanosync_server_disk_close(void *handle);
int32_t nanosync_server_put(void *handle, const char *key, const unsigned char *data, uint64_t length);
int __real_linkat(int source, const char *name, int destination, const char *leaf, int flags);

int __wrap_linkat(int source, const char *name, int destination, const char *leaf, int flags) {
    int result = __real_linkat(source, name, destination, leaf, flags);
    if (result) return result;
    assert(!strcmp(leaf, "interrupted") && flags == 0);
    // Real publication succeeded; never return to disk.c's stage unlink.
    ssize_t sent;
    do { sent = write(STDOUT_FILENO, "ready\n", 6); } while (sent < 0 && errno == EINTR);
    if (sent != 6) _exit(70);
    unsigned char byte;
    ssize_t received;
    do { received = read(STDIN_FILENO, &byte, 1); } while (received < 0 && errno == EINTR);
    _exit(71); // Any pipe release is a fixture failure, not permission to continue.
}

int main(int argc, char **argv) {
    assert(argc == 2);
    void *disk = nanosync_server_disk_open(argv[1]);
    assert(disk);
    const unsigned char content[] = "owned publication fixture";
    int32_t result = nanosync_server_put(disk, "chunks/interrupted", content, sizeof(content) - 1);
    nanosync_server_disk_close(disk);
    (void)result;
    return 72; // A successful checkpoint can only end by parent-owned SIGKILL.
}

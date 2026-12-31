#define _POSIX_C_SOURCE 200809L
#define _DARWIN_C_SOURCE
#include <assert.h>
#include <errno.h>
#include <fcntl.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

int32_t nanosync_install_rename(int32_t source_dir, const char *source,
                               int32_t destination_dir, const char *destination, int32_t exchange);

static struct stat create_entry(int dir, char content) {
    int file = openat(dir, "entry", O_WRONLY | O_CREAT | O_EXCL, 0600);
    assert(file >= 0);
    assert(write(file, &content, 1) == 1);
    struct stat identity;
    assert(fstat(file, &identity) == 0);
    assert(close(file) == 0);
    return identity;
}

static void check_entry(int dir, const char *name, struct stat identity, char content) {
    int file = openat(dir, name, O_RDONLY | O_NOFOLLOW);
    assert(file >= 0);
    struct stat current;
    assert(fstat(file, &current) == 0);
    assert(current.st_dev == identity.st_dev && current.st_ino == identity.st_ino);
    assert(current.st_size == 1);
    char byte;
    assert(read(file, &byte, 1) == 1 && byte == content);
    assert(close(file) == 0);
}

static void expect_rename_result(const char *operation, int result, int expected) {
    if (result != expected) {
        fprintf(stderr, "%s: expected %d, got %d (%s)\n", operation, expected, result, strerror(result));
    }
    assert(result == expected);
}

int main(int argc, char **argv) {
    assert(argc == 3);
    int staging = open(argv[1], O_RDONLY | O_DIRECTORY);
    int destination = open(argv[2], O_RDONLY | O_DIRECTORY);
    assert(staging >= 0 && destination >= 0);
    struct stat incoming = create_entry(staging, 'I');
    struct stat prior = create_entry(destination, 'P');

    expect_rename_result("occupied no-replace",
        nanosync_install_rename(staging, "entry", destination, "entry", 0), EEXIST);
    check_entry(staging, "entry", incoming, 'I');
    check_entry(destination, "entry", prior, 'P');

    expect_rename_result("absent no-replace",
        nanosync_install_rename(staging, "entry", destination, "new", 0), 0);
    struct stat missing;
    assert(fstatat(staging, "entry", &missing, AT_SYMLINK_NOFOLLOW) == -1 && errno == ENOENT);
    check_entry(destination, "new", incoming, 'I');
    check_entry(destination, "entry", prior, 'P');

    expect_rename_result("stage prior for exchange",
        nanosync_install_rename(destination, "entry", staging, "entry", 0), 0);
    expect_rename_result("exchange",
        nanosync_install_rename(staging, "entry", destination, "new", 1), 0);
    check_entry(staging, "entry", incoming, 'I');
    check_entry(destination, "new", prior, 'P');

    assert(close(staging) == 0);
    assert(close(destination) == 0);
    puts("PASS: occupied no-replace, absent no-replace, and exchange preserve inode and content");
    return 0;
}

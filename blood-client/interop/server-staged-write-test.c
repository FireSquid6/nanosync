// Private writer seam only; the separate write-stop fixture exercises the production adapter.
#include "../server-storage/disk.c"
#include <assert.h>

int nanosync_server_stop_requested(void) { return 0; }

static int fail_stage_mode;
int __real_fchmod(int file, mode_t mode);
int __wrap_fchmod(int file, mode_t mode) {
    if (!fail_stage_mode) return __real_fchmod(file, mode);
    fail_stage_mode = 0;
    errno = EIO;
    return -1;
}

static int entries(int directory) {
    int scan = openat(directory, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(scan >= 0);
    DIR *listing = fdopendir(scan);
    assert(listing);
    int count = 0;
    struct dirent *entry;
    while ((entry = readdir(listing))) {
        if (strcmp(entry->d_name, ".") && strcmp(entry->d_name, "..")) count++;
    }
    assert(closedir(listing) == 0);
    return count;
}

static void unpublished(struct staged_write *owner, uint64_t received) {
    struct stat info;
    assert(owner->received == received && entries(owner->disk->temporary) == 1);
    assert(fstatat(owner->disk->temporary, owner->staged, &info, AT_SYMLINK_NOFOLLOW) == 0);
    assert(S_ISREG(info.st_mode) && (info.st_mode & 07777) == 0600);
    assert(info.st_uid == geteuid() && info.st_nlink == 1 && info.st_size == (off_t)received);
    assert(fstatat(owner->parent, owner->leaf, &info, AT_SYMLINK_NOFOLLOW) == -1 && errno == ENOENT);
}

int main(void) {
    char root[] = "/tmp/nanosync-staged-write-XXXXXX";
    assert(mkdtemp(root));
    int directory = open(root, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(directory >= 0 && mkdirat(directory, "objects", 0700) == 0);
    struct server_disk *disk = nanosync_server_disk_open(root);
    assert(disk);

    int descriptors = open("/proc/self/fd", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(descriptors >= 0);
    int baseline = entries(descriptors);
    unsigned char content[65536];
    memset(content, 0xa5, sizeof(content));

    struct staged_write owner;
    owner.result = staged_write_begin(&owner, disk, "object", 65539);
    assert(owner.result == 0);
    char name[sizeof(owner.staged)];
    memcpy(name, owner.staged, sizeof(name));
    unpublished(&owner, 0);

    assert(staged_write_append(&owner, content, 1) == 0);
    unpublished(&owner, 1);
    assert(staged_write_append(&owner, content, sizeof(content)) == 0);
    unpublished(&owner, 65537);
    assert(staged_write_append(&owner, content, 2) == 0);
    unpublished(&owner, 65539);

    assert(strcmp(name, owner.staged) == 0);
    assert(staged_write_finish(&owner) == 0 && entries(disk->temporary) == 0);
    assert(staged_write_finish(&owner) == -EBADF);
    assert(staged_write_abort(&owner) == 0);

    int file = openat(disk->objects, "object", O_RDONLY | O_CLOEXEC);
    struct stat original;
    assert(file >= 0 && fstat(file, &original) == 0);
    assert(original.st_size == 65539 && original.st_nlink == 1 && (original.st_mode & 07777) == 0600);
    unsigned char actual[65539];
    assert(read(file, actual, sizeof(actual)) == sizeof(actual));
    for (size_t index = 0; index < sizeof(actual); index++) assert(actual[index] == 0xa5);
    assert(close(file) == 0);

    owner.result = staged_write_begin(&owner, disk, "object", 1);
    assert(owner.result == 0 && staged_write_append(&owner, (const unsigned char *)"x", 1) == 0);
    assert(staged_write_finish(&owner) == -EEXIST);
    struct stat retained;
    assert(fstatat(disk->objects, "object", &retained, AT_SYMLINK_NOFOLLOW) == 0);
    assert(retained.st_dev == original.st_dev && retained.st_ino == original.st_ino);
    assert(retained.st_size == original.st_size && retained.st_nlink == 1);
    file = openat(disk->objects, "object", O_RDONLY | O_CLOEXEC);
    assert(file >= 0 && read(file, actual, sizeof(actual)) == sizeof(actual));
    for (size_t index = 0; index < sizeof(actual); index++) assert(actual[index] == 0xa5);
    assert(close(file) == 0);

    // Large expected counts exercise u64 state without allocating or writing a large object.
    owner.result = staged_write_begin(&owner, disk, "incomplete", UINT64_C(64) * 1024 * 1024 * 1024);
    assert(owner.result == 0 && owner.expected == UINT64_C(68719476736));
    assert(staged_write_append(&owner, content, 3) == 0);
    unpublished(&owner, 3);
    assert(staged_write_finish(&owner) == -EBADMSG);
    assert(staged_write_append(&owner, content, 1) == -EBADMSG);
    assert(staged_write_abort(&owner) == -EBADMSG);

    owner.result = staged_write_begin(&owner, disk, "aborted", 4);
    assert(owner.result == 0 && staged_write_append(&owner, content, 2) == 0);
    unpublished(&owner, 2);
    assert(staged_write_abort(&owner) == 0);
    assert(staged_write_finish(&owner) == -EBADF);

    owner.result = staged_write_begin(&owner, disk, "overflow", 2);
    assert(owner.result == 0 && staged_write_append(&owner, content, 3) == -EFBIG);
    unpublished(&owner, 0);
    assert(staged_write_append(&owner, content, 1) == -EFBIG);
    assert(staged_write_finish(&owner) == -EFBIG);

    owner.result = staged_write_begin(&owner, disk, "bounded", 65537);
    assert(owner.result == 0 && staged_write_append(&owner, content, 65537) == -EFBIG);
    unpublished(&owner, 0);
    assert(staged_write_abort(&owner) == -EFBIG);

    fail_stage_mode = 1;
    assert(staged_write_begin(&owner, disk, "mode-failure", 0) == -EIO);
    assert(staged_write_append(&owner, content, 0) == -EIO);
    assert(staged_write_finish(&owner) == -EIO);
    assert(staged_write_abort(&owner) == -EIO);
    assert(entries(disk->temporary) == 0 && entries(disk->objects) == 2);
    assert(entries(descriptors) == baseline && close(descriptors) == 0);
    nanosync_server_disk_close(disk);
    disk = nanosync_server_disk_open(root);
    assert(disk);
    nanosync_server_disk_close(disk);

    assert(unlinkat(directory, "objects/object", 0) == 0);
    assert(unlinkat(directory, "objects/.nanosync-tmp", AT_REMOVEDIR) == 0);
    assert(unlinkat(directory, "objects", AT_REMOVEDIR) == 0);
    assert(close(directory) == 0 && rmdir(root) == 0);
    assert(access(root, F_OK) == -1 && errno == ENOENT);
    puts("STAGED_WRITE_MULTI_APPEND_EXACT_LENGTH_ABORT_NO_REPLACE_CLEANUP_PASS");
    return 0;
}

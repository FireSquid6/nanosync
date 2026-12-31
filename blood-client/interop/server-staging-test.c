// Synthetic guard checks only; no concurrent writer or lock manipulation.
#include "../server-storage/disk.c"
#include <assert.h>

// Disk-only maintenance fixture has no serving lifecycle.
int nanosync_server_stop_requested(void) { return 0; }

int main(void) {
    struct abandoned_stage first = { .identity = {
        .st_dev = 1, .st_ino = 10, .st_mode = S_IFREG | 0600,
        .st_nlink = 2
    } };
    first.identity.st_uid = geteuid();
    assert(stage_valid(&first.identity));

    first.identity.st_nlink = 1;
    assert(stage_valid(&first.identity));

    first.identity.st_nlink = 0;
    assert(!stage_valid(&first.identity));

    first.identity.st_nlink = 3;
    assert(!stage_valid(&first.identity));

    first.identity.st_nlink = 2;
    first.identity.st_mode = S_IFREG | 0644;
    assert(!stage_valid(&first.identity));

    first.identity.st_mode = S_IFLNK | 0600;
    assert(!stage_valid(&first.identity));

    first.identity.st_mode = S_IFREG | 0600;
    first.identity.st_uid = geteuid() ^ 1;
    assert(!stage_valid(&first.identity));
    first.identity.st_uid = geteuid();

    struct abandoned_stage second = { .identity = first.identity };
    struct abandoned_stage third = { .identity = first.identity };
    first.next = &second;
    second.next = &third;
    second.identity.st_ino = 20;
    third.identity.st_ino = 30;
    assert(stages_unique(NULL) == 0);
    assert(stages_unique(&first) == 0);
    third.identity.st_ino = first.identity.st_ino;
    assert(stages_unique(&first) == -EPERM);
    third.identity.st_dev = 2;
    assert(stages_unique(&first) == 0);

    assert(legacy_stage_name("12345678-1234-4234-9234-123456789abc"));
    assert(!legacy_stage_name("123-12345678-1234-4234-9234-123456789abc"));
    assert(!legacy_stage_name("12345678-1234-4234-9234-123456789abC"));

    pid_t writer = -1;
    assert(stage_name("12345678-1234-4234-9234-123456789abc", &writer) && writer == 0);
    assert(stage_name("1-12345678-1234-4234-9234-123456789abc", &writer) && writer == 1);
    char maximum[80];
    snprintf(maximum, sizeof(maximum), "%d-12345678-1234-4234-9234-123456789abc", INT_MAX);
    assert(stage_name(maximum, &writer) && writer == INT_MAX);
    const char *invalid[] = { "0", "00", "01", "-1", "+1", " 1", "2147483648",
        "9007199254740991", "9007199254740992", "999999999999999999999999999999999999" };
    for (size_t index = 0; index < sizeof(invalid) / sizeof(*invalid); index++) {
        char name[100];
        snprintf(name, sizeof(name), "%s-12345678-1234-4234-9234-123456789abc", invalid[index]);
        assert(!stage_name(name, &writer));
    }
    assert(!stage_name("1-12345678-1234-4234-9234-123456789abC", &writer));
    assert(!stage_name("1-12345678-1234-4234-9234-123456789abc-extra", &writer));

    char directory[] = "/tmp/nanosync-stage-guard-XXXXXX";
    assert(mkdtemp(directory));
    int parent = open(directory, O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    assert(parent >= 0);
    strcpy(first.name, "12345678-1234-4234-9234-123456789abc");
    int file = openat(parent, first.name, O_CREAT | O_EXCL | O_RDWR | O_CLOEXEC, 0600);
    assert(file >= 0);
    assert(fchmod(file, 0600) == 0);
    assert(fstat(file, &first.identity) == 0);
    assert(stage_unchanged(parent, &first) == 0);
    // Change only captured metadata, not the filesystem or a live writer.
    first.identity.st_nlink = 2;
    assert(stage_unchanged(parent, &first) == -EPERM);
    first.identity.st_nlink = 1;
    first.identity.st_ino ^= 1;
    assert(stage_unchanged(parent, &first) == -EPERM);
    first.identity.st_ino ^= 1;
    first.identity.st_dev ^= 1;
    assert(stage_unchanged(parent, &first) == -EPERM);
    assert(unlinkat(parent, first.name, 0) == 0);
    assert(close(file) == 0);
    assert(close(parent) == 0);
    assert(rmdir(directory) == 0);
    puts("staging synthetic guards passed; owned scratch removed");
    return 0;
}

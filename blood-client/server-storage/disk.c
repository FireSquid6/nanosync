#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <limits.h>
#include <openssl/rand.h>
#include <openssl/evp.h>
#include <openssl/crypto.h>
#include <stdint.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>
#include "stop.h"

struct server_disk { int root; int objects; int temporary; };

static int private_stat(int fd, int directory) {
    struct stat info;
    if (fstat(fd, &info)) return -errno;
    int type_ok = directory ? S_ISDIR(info.st_mode) : S_ISREG(info.st_mode) && info.st_nlink == 1;
    if (!type_ok || info.st_uid != geteuid() ||
        (info.st_mode & 07777) != (directory ? 0700 : 0600)) return -EPERM;
    return 0;
}

static int directory_at(int parent, const char *name, int create) {
    int made = create && mkdirat(parent, name, 0700) == 0;
    if (create && !made && errno != EEXIST) return -errno;
    int fd = openat(parent, name, O_RDONLY | O_DIRECTORY | O_CLOEXEC | O_NOFOLLOW);
    if (fd < 0) return -errno;
    int result = private_stat(fd, 1);
    if (!result && made && (fsync(fd) || fsync(parent))) result = -errno;
    if (result) { close(fd); return result; }
    return fd;
}

static int root_open(const char *path) {
    char resolved[PATH_MAX];
    if (!realpath(path, resolved)) return -errno;
    if (strcmp(resolved, path)) return -EPERM;
    int fd = open(path, O_RDONLY | O_DIRECTORY | O_CLOEXEC | O_NOFOLLOW);
    if (fd < 0) return -errno;
    int result = private_stat(fd, 1);
    if (result) { close(fd); return result; }
    return fd;
}

void *nanosync_server_disk_open(const char *path) {
    struct server_disk *disk = calloc(1, sizeof(*disk));
    if (!disk) return NULL;
    disk->root = disk->objects = disk->temporary = -1;
    disk->root = root_open(path);
    if (disk->root < 0) goto failed;
    disk->objects = directory_at(disk->root, "objects", 0);
    if (disk->objects < 0) goto failed;
    disk->temporary = directory_at(disk->objects, ".nanosync-tmp", 1);
    if (disk->temporary < 0) goto failed;
    // Generic/offline opens never reclaim staging; only owned serving startup may do so.
    int scan = dup(disk->temporary);
    if (scan < 0) goto failed;
    DIR *entries = fdopendir(scan);
    if (!entries) { close(scan); goto failed; }
    int occupied = 0;
    struct dirent *entry;
    errno = 0;
    while ((entry = readdir(entries))) {
        if (strcmp(entry->d_name, ".") && strcmp(entry->d_name, "..")) occupied = 1;
    }
    int scan_error = errno;
    closedir(entries);
    if (occupied || scan_error) goto failed;
    return disk;
failed:
    if (disk->temporary >= 0) close(disk->temporary);
    if (disk->objects >= 0) close(disk->objects);
    if (disk->root >= 0) close(disk->root);
    free(disk);
    return NULL;
}

struct abandoned_stage {
    char name[NAME_MAX + 1];
    pid_t writer;
    struct stat identity;
    struct abandoned_stage *next;
};

static int legacy_stage_name(const char *name) {
    if (strlen(name) != 36) return 0;
    for (size_t index = 0; index < 36; index++) {
        unsigned char byte = name[index];
        if (index == 8 || index == 13 || index == 18 || index == 23) {
            if (byte != '-') return 0;
        } else if (!((byte >= '0' && byte <= '9') || (byte >= 'a' && byte <= 'f'))) return 0;
    }
    return 1;
}

static int stage_name(const char *name, pid_t *writer) {
    *writer = 0;
    if (legacy_stage_name(name)) return 1;
    if (*name < '1' || *name > '9') return 0;
    // Linux pid_t is a signed int; INT_MAX is also exactly representable in JS.
    _Static_assert(sizeof(pid_t) == sizeof(int) && (pid_t)-1 < 0, "unsupported pid_t");
    int value = 0;
    while (*name >= '0' && *name <= '9') {
        int digit = *name++ - '0';
        if (value > (INT_MAX - digit) / 10) return 0;
        value = value * 10 + digit;
    }
    if (*name != '-' || !legacy_stage_name(name + 1)) return 0;
    *writer = (pid_t)value;
    return 1;
}

static int stage_owner_absent(pid_t writer) {
    if (!writer) return 0;
    if (writer == getpid()) return -EPERM;
    if (kill(writer, 0) == -1 && errno == ESRCH) return 0;
    return -EPERM;
}

static int stage_valid(const struct stat *info) {
    return S_ISREG(info->st_mode) && info->st_uid == geteuid() &&
        (info->st_mode & 07777) == 0600 && (info->st_nlink == 1 || info->st_nlink == 2);
}

static int stage_stat(int directory, const char *name, struct stat *info) {
    if (fstatat(directory, name, info, AT_SYMLINK_NOFOLLOW)) return -errno;
    return stage_valid(info) ? 0 : -EPERM;
}

static int stage_identity_order(const void *left, const void *right) {
    const struct abandoned_stage *a = *(const struct abandoned_stage *const *)left;
    const struct abandoned_stage *b = *(const struct abandoned_stage *const *)right;
    if (a->identity.st_dev != b->identity.st_dev)
        return a->identity.st_dev < b->identity.st_dev ? -1 : 1;
    return (a->identity.st_ino > b->identity.st_ino) - (a->identity.st_ino < b->identity.st_ino);
}

static int stages_unique(struct abandoned_stage *inventory) {
    size_t count = 0;
    for (struct abandoned_stage *stage = inventory; stage; stage = stage->next) {
        if (count == SIZE_MAX / sizeof(stage)) return -ENOMEM;
        count++;
    }
    if (count < 2) return 0;
    struct abandoned_stage **sorted = malloc(count * sizeof(*sorted));
    if (!sorted) return -ENOMEM;
    size_t index = 0;
    for (struct abandoned_stage *stage = inventory; stage; stage = stage->next)
        sorted[index++] = stage;
    qsort(sorted, count, sizeof(*sorted), stage_identity_order);
    int result = 0;
    for (index = 1; index < count; index++) {
        if (!stage_identity_order(&sorted[index - 1], &sorted[index])) { result = -EPERM; break; }
    }
    free(sorted);
    return result;
}

static int stage_unchanged(int directory, const struct abandoned_stage *stage) {
    struct stat current;
    int result = stage_stat(directory, stage->name, &current);
    if (result) return result;
    if (current.st_dev != stage->identity.st_dev || current.st_ino != stage->identity.st_ino ||
        current.st_nlink != stage->identity.st_nlink)
        return -EPERM;
    return stage_owner_absent(stage->writer);
}

// Caller must hold compatible exclusive storage ownership in the same PID namespace
// until serving has stopped; numeric PIDs do not establish cross-namespace identity.
int32_t nanosync_server_reclaim_staging(const char *path) {
    int root = root_open(path);
    if (root < 0) return root;

    int objects = directory_at(root, "objects", 0);
    close(root);
    if (objects < 0) return objects;

    int temporary = directory_at(objects, ".nanosync-tmp", 1);
    close(objects);
    if (temporary < 0) return temporary;

    DIR *entries = fdopendir(temporary);
    if (!entries) { int error = errno; close(temporary); return -error; }

    struct abandoned_stage *inventory = NULL;
    int result = 0;
    for (;;) {
        errno = 0;
        struct dirent *entry = readdir(entries);
        if (!entry) { result = -errno; break; }
        if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
        pid_t writer;
        if (!stage_name(entry->d_name, &writer)) { result = -EPERM; break; }

        struct abandoned_stage *stage = calloc(1, sizeof(*stage));
        if (!stage) { result = -ENOMEM; break; }
        strcpy(stage->name, entry->d_name);
        stage->writer = writer;
        stage->next = inventory;
        inventory = stage;
        result = stage_stat(temporary, stage->name, &stage->identity);
        if (!result) result = stage_owner_absent(stage->writer);
        if (result) break;
    }

    // A second staged alias must never be mistaken for a publication link.
    if (!result) result = stages_unique(inventory);
    // No unlink until the entire inventory and its identities pass validation.
    for (struct abandoned_stage *stage = inventory; !result && stage; stage = stage->next)
        result = stage_unchanged(temporary, stage);
    if (!result) {
        for (struct abandoned_stage *stage = inventory; !result && stage; stage = stage->next) {
            result = stage_unchanged(temporary, stage);
            if (!result && unlinkat(temporary, stage->name, 0)) result = -errno;
        }
        if (fsync(temporary) && !result) result = -errno;
    }

    while (inventory) {
        struct abandoned_stage *next = inventory->next;
        free(inventory);
        inventory = next;
    }
    if (closedir(entries) && !result) result = -errno;
    return result;
}

void nanosync_server_disk_close(void *handle) {
    struct server_disk *disk = handle;
    close(disk->temporary);
    close(disk->objects);
    close(disk->root);
    free(disk);
}

int32_t nanosync_server_private_file(const char *root, const char *name, int32_t optional) {
    int parent = root_open(root);
    if (parent < 0) return parent;
    // Closing another descriptor for SQLite's files would drop this process's POSIX locks.
    struct stat info;
    int result = 0;
    if (fstatat(parent, name, &info, AT_SYMLINK_NOFOLLOW)) {
        result = errno == ENOENT && optional ? 0 : -errno;
    } else if (!S_ISREG(info.st_mode) || info.st_uid != geteuid() ||
               (info.st_mode & 07777) != 0600 || info.st_nlink != 1 ||
               (!strcmp(name, "pepper.hex") && info.st_size != 64)) {
        result = -EPERM;
    }
    close(parent);
    return result;
}

int32_t nanosync_server_pepper(const char *root, unsigned char *out, uint64_t capacity) {
    if (capacity != 64) return -EINVAL;
    int parent = root_open(root);
    if (parent < 0) return parent;
    int file = openat(parent, "pepper.hex", O_RDONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC);
    int result = file < 0 ? -errno : private_stat(file, 0);
    close(parent);
    if (file < 0) return result;
    size_t used = 0;
    while (!result && used < capacity) {
        ssize_t size = read(file, out + used, capacity - used);
        if (size < 0 && errno == EINTR) continue;
        if (size <= 0) { result = -EIO; break; }
        used += size;
    }
    unsigned char extra;
    if (!result && read(file, &extra, 1) != 0) result = -EINVAL;
    close(file);
    return result;
}

int32_t nanosync_server_secret(const char *root, const char *name, unsigned char *out, uint64_t capacity) {
    if (capacity != 64 || strcmp(name, "bootstrap.hex")) return -EINVAL;
    int parent = root_open(root);
    if (parent < 0) return parent;
    int file = openat(parent, name, O_RDONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC);
    int result = file < 0 ? -errno : private_stat(file, 0);
    close(parent);
    if (file < 0) return result;
    size_t used = 0;
    while (!result && used < capacity) {
        ssize_t size = read(file, out + used, capacity - used);
        if (size < 0 && errno == EINTR) continue;
        if (size <= 0) { result = -EIO; break; }
        used += size;
    }
    unsigned char extra;
    if (!result && read(file, &extra, 1) != 0) result = -EINVAL;
    close(file);
    return result;
}

static int new_private_file(int parent, const char *name, int secret) {
    int file = openat(parent, name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
    if (file < 0) return -errno;
    int result = fchmod(file, 0600) ? -errno : 0;
    unsigned char random[32] = {0};
    char hex[65] = {0};
    if (!result && secret) {
        if (RAND_bytes(random, sizeof(random)) != 1) result = -EIO;
        for (size_t index = 0; index < sizeof(random); index++) {
            snprintf(hex + 2 * index, 3, "%02x", random[index]);
        }
        size_t used = 0;
        while (!result && used < 64) {
            ssize_t size = write(file, hex + used, 64 - used);
            if (size < 0 && errno == EINTR) continue;
            if (size <= 0) { result = -EIO; break; }
            used += size;
        }
    }
    OPENSSL_cleanse(random, sizeof(random));
    OPENSSL_cleanse(hex, sizeof(hex));
    if (!result && fsync(file)) result = -errno;
    if (close(file) && !result) result = -errno;
    return result;
}

static int32_t initialize_directory(const char *path, int bootstrap) {
    if (path[0] != '/' || strlen(path) >= PATH_MAX) return -EINVAL;
    char parent_path[PATH_MAX];
    strcpy(parent_path, path);
    char *leaf = strrchr(parent_path, '/');
    if (!leaf || !leaf[1] || !strcmp(leaf + 1, ".") || !strcmp(leaf + 1, "..")) return -EINVAL;
    *leaf = 0;
    char resolved[PATH_MAX];
    const char *parent_name = parent_path[0] ? parent_path : "/";
    if (!realpath(parent_name, resolved) || strcmp(resolved, parent_name)) return -EPERM;
    int parent = open(parent_name, O_RDONLY | O_DIRECTORY | O_CLOEXEC | O_NOFOLLOW);
    if (parent < 0) return -errno;
    if (mkdirat(parent, leaf + 1, 0700) && errno != EEXIST) {
        int error = errno; close(parent); return -error;
    }
    int root = root_open(path);
    if (root < 0) { close(parent); return root; }
    struct stat existing;
    const char *names[] = { "metadata.sqlite", "pepper.hex", "bootstrap.hex" };
    for (size_t index = 0; index < sizeof(names) / sizeof(names[0]); index++) {
        if (!fstatat(root, names[index], &existing, AT_SYMLINK_NOFOLLOW) || errno != ENOENT) {
            close(root); close(parent); return -EEXIST;
        }
    }
    int result = new_private_file(root, "metadata.sqlite", 0);
    if (!result) result = new_private_file(root, "pepper.hex", 1);
    if (!result && bootstrap) result = new_private_file(root, "bootstrap.hex", 1);
    int objects = result ? -1 : directory_at(root, "objects", 1);
    if (objects < 0 && !result) result = objects;
    if (objects >= 0) close(objects);
    if ((fsync(root) || fsync(parent)) && !result) result = -errno;
    close(root);
    close(parent);
    return result;
}

int32_t nanosync_server_initialize(const char *path) { return initialize_directory(path, 1); }
int32_t nanosync_server_initialize_owner(const char *path) { return initialize_directory(path, 0); }
int32_t nanosync_server_provision_bootstrap(const char *path) {
    int root = root_open(path);
    if (root < 0) return root;
    int result = new_private_file(root, "bootstrap.hex", 1);
    if (!result && fsync(root)) result = -errno;
    close(root);
    return result;
}

static int object_parent(struct server_disk *disk, const char *key, char *leaf, int create) {
    if (strlen(key) >= 256 || key[0] == '/' || strchr(key, '\\')) return -EINVAL;
    char copy[256];
    strcpy(copy, key);
    int parent = dup(disk->objects);
    if (parent < 0) return -errno;
    char *part = copy;
    for (;;) {
        char *slash = strchr(part, '/');
        if (slash) *slash = 0;
        if (!*part || !strcmp(part, ".") || !strcmp(part, "..")) { close(parent); return -EINVAL; }
        if (!slash) { strcpy(leaf, part); return parent; }
        int next = directory_at(parent, part, create);
        close(parent);
        if (next < 0) return next;
        parent = next;
        part = slash + 1;
    }
}

int64_t nanosync_server_size(void *handle, const char *key) {
    struct server_disk *disk = handle;
    char leaf[256];
    int parent = object_parent(disk, key, leaf, 0);
    if (parent < 0) return parent;
    int file = openat(parent, leaf, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW);
    int64_t result = file < 0 ? -errno : private_stat(file, 0);
    close(parent);
    if (file < 0) return result;
    struct stat info;
    if (!result && fstat(file, &info)) result = -errno;
    if (!result) result = info.st_size < 0 ? -EIO : info.st_size;
    close(file);
    return result;
}

int64_t nanosync_server_read(void *handle, const char *key, unsigned char *out, uint64_t capacity) {
    struct server_disk *disk = handle;
    char leaf[256];
    int parent = object_parent(disk, key, leaf, 0);
    if (parent < 0) return parent;
    int file = openat(parent, leaf, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW);
    int64_t result = file < 0 ? -errno : private_stat(file, 0);
    close(parent);
    if (file < 0) return result;
    struct stat info;
    if (!result && fstat(file, &info)) result = -errno;
    if (!result && (info.st_size < 0 || (uint64_t)info.st_size > capacity)) result = -EFBIG;
    size_t used = 0;
    while (!result && used < (size_t)info.st_size) {
        ssize_t size = read(file, out + used, info.st_size - used);
        if (size < 0 && errno == EINTR) continue;
        if (size <= 0) { result = size ? -errno : -EIO; break; }
        used += size;
    }
    if (!result) {
        unsigned char extra;
        ssize_t size = read(file, &extra, 1);
        if (size != 0) result = -EIO;
    }
    close(file);
    return result ? result : (int64_t)used;
}

static int object_open(void *handle, const char *key) {
    struct server_disk *disk = handle;
    char leaf[256];
    int parent = object_parent(disk, key, leaf, 0);
    if (parent < 0) return parent;
    int file = openat(parent, leaf, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW);
    int result = file < 0 ? -errno : private_stat(file, 0);
    close(parent);
    if (file < 0) return result;
    if (result) { close(file); return result; }
    return file;
}

struct file_inspect {
    int file, done;
    uint64_t expected, used;
    int64_t result;
    struct stat info;
    EVP_MD_CTX *hash;
    unsigned char *out;
    unsigned char buffer[65536];
};

// Borrows the descriptor/output; also releases EVP state on an abandoned inspection.
static void file_inspect_close(struct file_inspect *cursor) {
    EVP_MD_CTX_free(cursor->hash);
    cursor->hash = NULL;
}

static void file_inspect_init(struct file_inspect *cursor, int file, uint64_t expected,
    unsigned char *out) {
    *cursor = (struct file_inspect){ .file = file, .expected = expected, .out = out, .done = 1 };
    if (fstat(file, &cursor->info)) { cursor->result = -errno; return; }
    if (cursor->info.st_size < 0 || (uint64_t)cursor->info.st_size != expected) {
        cursor->result = cursor->info.st_size < 0 ? -EIO : cursor->info.st_size;
        return;
    }
    cursor->hash = EVP_MD_CTX_new();
    memset(out, 0, 112);
    if (!cursor->hash || EVP_DigestInit_ex(cursor->hash, EVP_sha256(), NULL) != 1) {
        cursor->result = -EIO;
        file_inspect_close(cursor);
        return;
    }
    cursor->done = 0;
}

static void file_inspect_step(struct file_inspect *cursor) {
    if (cursor->done) return;
    size_t take_bytes = cursor->expected - cursor->used + 1;
    if (take_bytes > sizeof(cursor->buffer)) take_bytes = sizeof(cursor->buffer);
    ssize_t size = read(cursor->file, cursor->buffer, take_bytes);
    if (size < 0 && errno == EINTR) return;
    int result = size < 0 ? -errno : 0;
    if (size > 0) {
        size_t take = cursor->used < 80 ? 80 - cursor->used : 0;
        if (take > (size_t)size) take = size;
        if (take) memcpy(cursor->out + cursor->used, cursor->buffer, take);
        if (EVP_DigestUpdate(cursor->hash, cursor->buffer, size) != 1) result = -EIO;
        if (!result) cursor->used += size;
        if (!result && cursor->used <= cursor->expected) return;
    }
    unsigned int digest_length = 0;
    if (!result && (EVP_DigestFinal_ex(cursor->hash, cursor->out + 80, &digest_length) != 1 ||
        digest_length != 32)) result = -EIO;
    file_inspect_close(cursor);
    struct stat after;
    if (!result && (private_stat(cursor->file, 0) || fstat(cursor->file, &after))) result = -EIO;
    const struct stat *info = &cursor->info;
    if (!result && (info->st_dev != after.st_dev || info->st_ino != after.st_ino ||
        info->st_size != after.st_size || info->st_mtim.tv_sec != after.st_mtim.tv_sec ||
        info->st_mtim.tv_nsec != after.st_mtim.tv_nsec || info->st_ctim.tv_sec != after.st_ctim.tv_sec ||
        info->st_ctim.tv_nsec != after.st_ctim.tv_nsec)) result = -EBADMSG;
    cursor->result = result ? result : (int64_t)cursor->used;
    cursor->done = 1;
}

static int64_t inspect_file(int file, uint64_t expected, unsigned char *out) {
    struct file_inspect cursor;
    file_inspect_init(&cursor, file, expected, out);
    while (!cursor.done) file_inspect_step(&cursor);
    file_inspect_close(&cursor);
    return cursor.result;
}

int64_t nanosync_server_inspect(void *handle, const char *key, uint64_t expected,
    unsigned char *out, uint64_t capacity) {
    if (capacity != 112) return -EINVAL;
    int file = object_open(handle, key);
    if (file < 0) return file;
    int64_t result = inspect_file(file, expected, out);
    close(file);
    return result;
}

// Fixed-address owner: the borrowed cursor points into this output until take/close.
struct file_verify {
    struct file_inspect inspect;
    unsigned char out[112];
};

static void file_verify_close(struct file_verify *owner) {
    struct file_inspect *cursor = &owner->inspect;
    file_inspect_close(cursor);
    if (cursor->file >= 0) close(cursor->file);
    cursor->file = -1;
    if (!cursor->done) { cursor->done = 1; cursor->result = -ECANCELED; }
}

// Begin only on fresh/closed storage; opens through the existing safe path helper.
static void file_verify_begin(struct file_verify *owner, void *handle, const char *key,
    uint64_t expected) {
    int file = -EINVAL;
    if (((expected >= 97 && expected <= 4194400) || expected > 8388608) &&
        expected <= 67108864) file = object_open(handle, key);
    if (file < 0) {
        owner->inspect = (struct file_inspect){ .file = -1, .done = 1,
            .expected = expected, .result = file };
        return;
    }
    file_inspect_init(&owner->inspect, file, expected, owner->out);
    // Match the old ordinary read buffer cap before classifying a length mismatch.
    if (expected <= 4194400 && owner->inspect.result > 8388608)
        owner->inspect.result = -EFBIG;
    if (owner->inspect.done) file_verify_close(owner);
}

static void file_verify_step(struct file_verify *owner) {
    struct file_inspect *cursor = &owner->inspect;
    file_inspect_step(cursor);
    if (cursor->done && cursor->result != (int64_t)cursor->expected)
        file_verify_close(owner);
}

// Publishes only complete output; catalog digest comparison still belongs to Blood.
static int file_verify_take(struct file_verify *owner, unsigned char *out) {
    struct file_inspect *cursor = &owner->inspect;
    if (!cursor->done) return -EAGAIN;
    if (cursor->result < 0) return (int)cursor->result;
    if (cursor->result != (int64_t)cursor->expected) return -EBADMSG;
    if (cursor->file < 0) return -EBADF;
    int file = cursor->file;
    cursor->file = -1;
    memcpy(out, owner->out, sizeof(owner->out));
    return file;
}

int64_t nanosync_server_read_open(void *handle, const char *key, uint64_t expected,
    unsigned char *out, uint64_t capacity) {
    if (capacity != 112) return -EINVAL;
    struct file_verify owner;
    file_verify_begin(&owner, handle, key, expected);
    for (;;) {
        // Also check after finalization, before publishing output or transferring the fd.
        if (nanosync_server_stop_requested()) {
            owner.inspect.result = -ECANCELED;
            file_verify_close(&owner);
            break;
        }
        if (owner.inspect.done) break;
        file_verify_step(&owner);
    }
    int file = file_verify_take(&owner, out);
    file_verify_close(&owner);
    // The caller owns this exact verified descriptor, including on digest mismatch.
    return file;
}

static int delete_tree_files(int directory, unsigned depth) {
    if (depth > 5) return -EINVAL;
    int scan = openat(directory, ".", O_RDONLY | O_DIRECTORY | O_CLOEXEC | O_NOFOLLOW);
    if (scan < 0) return -errno;
    DIR *entries = fdopendir(scan);
    if (!entries) { int error = errno; close(scan); return -error; }
    int result = 0;
    struct dirent *entry;
    for (;;) {
        errno = 0;
        entry = readdir(entries);
        if (!entry) { if (errno) result = -errno; break; }
        if (!strcmp(entry->d_name, ".") || !strcmp(entry->d_name, "..")) continue;
        struct stat info;
        if (fstatat(directory, entry->d_name, &info, AT_SYMLINK_NOFOLLOW)) { result = -errno; break; }
        if (S_ISDIR(info.st_mode)) {
            int child = directory_at(directory, entry->d_name, 0);
            if (child < 0) { result = child; break; }
            result = delete_tree_files(child, depth + 1);
            close(child);
        } else {
            int file = openat(directory, entry->d_name, O_RDONLY | O_NONBLOCK | O_NOFOLLOW | O_CLOEXEC);
            result = file < 0 ? -errno : private_stat(file, 0);
            if (file >= 0) close(file);
            if (!result && unlinkat(directory, entry->d_name, 0)) result = -errno;
        }
        if (result) break;
    }
    if (!result && fsync(directory)) result = -errno;
    closedir(entries);
    return result;
}

int32_t nanosync_server_cleanup(void *handle, const char *vault, int32_t legacy) {
    struct server_disk *disk = handle;
    if (strlen(vault) != 36) return -EINVAL;
    for (size_t index = 0; index < 36; index++) {
        char byte = vault[index];
        if (!((byte >= '0' && byte <= '9') || (byte >= 'a' && byte <= 'f') || byte == '-')) return -EINVAL;
    }
    const char *kinds[] = { "chunk", "manifest", "revision-private" };
    for (size_t index = 0; index < (legacy ? 3 : 1); index++) {
        char key[128], leaf[256];
        snprintf(key, sizeof(key), "objects/v1/%s/unused", legacy ? kinds[index] : vault);
        int directory = object_parent(disk, key, leaf, 0);
        if (directory == -ENOENT) continue;
        if (directory < 0) return directory;
        int result = delete_tree_files(directory, 0);
        close(directory);
        if (result) return result;
    }
    return 0;
}

// Noncopyable owner; disk and its caller's exclusive storage ownership must outlive it.
struct staged_write {
    struct server_disk *disk;
    int parent, file, result;
    int unbound, sealed;
    uint64_t expected, received;
    char leaf[256];
    char staged[96];
};

static int staged_write_begin(struct staged_write *owner, struct server_disk *disk,
    const char *key, uint64_t expected) {
    *owner = (struct staged_write){ .disk = disk, .parent = -1, .file = -1, .expected = expected };
    if (nanosync_server_stop_requested()) return owner->result = -ECANCELED;
    int parent = key ? object_parent(disk, key, owner->leaf, 1) : -1;
    if (key && parent < 0) return owner->result = parent;
    unsigned char random[16];
    if (RAND_bytes(random, sizeof(random)) != 1) {
        if (parent >= 0) close(parent);
        return owner->result = -EIO;
    }
    char hex[33];
    for (size_t index = 0; index < sizeof(random); index++) {
        snprintf(hex + 2 * index, 3, "%02x", random[index]);
    }
    snprintf(owner->staged, sizeof(owner->staged), "%d-%.8s-%.4s-%.4s-%.4s-%.12s",
             getpid(), hex, hex+8, hex+12, hex+16, hex+20);
    if (nanosync_server_stop_requested()) {
        if (parent >= 0) close(parent);
        return owner->result = -ECANCELED;
    }
    int file = openat(disk->temporary, owner->staged,
        (key ? O_WRONLY : O_RDWR) | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
    if (file < 0) {
        if (parent >= 0) close(parent);
        return owner->result = -errno;
    }
    owner->parent = parent;
    owner->file = file;
    owner->unbound = !key;
    if (fchmod(file, 0600)) owner->result = -errno;
    return owner->result;
}

// A failed append is terminal; the caller must finish or abort, never retry it.
static int staged_write_append(struct staged_write *owner, const unsigned char *data, size_t length) {
    if (owner->result) return owner->result;
    if (owner->file < 0) return owner->result = -EBADF;
    if (owner->sealed) return owner->result = -EPERM;
    if (length > 65536 || length > owner->expected - owner->received)
        return owner->result = -EFBIG;
    size_t used = 0;
    while (used < length) {
        if (nanosync_server_stop_requested()) return owner->result = -ECANCELED;
        ssize_t size = write(owner->file, data + used, length - used);
        if (size < 0 && errno == EINTR) continue;
        if (size <= 0) return owner->result = size ? -errno : -EIO;
        used += size;
        owner->received += size;
    }
    return 0;
}

static int staged_write_release(struct staged_write *owner) {
    if (owner->parent < 0 && !owner->unbound) return owner->result;
    if (unlinkat(owner->disk->temporary, owner->staged, 0) && !owner->result) owner->result = -errno;
    if (((owner->parent >= 0 && fsync(owner->parent)) || fsync(owner->disk->temporary)) &&
        !owner->result) owner->result = -errno;
    if (owner->parent >= 0) close(owner->parent);
    owner->unbound = 0;
    owner->parent = -1;
    return owner->result;
}

static int staged_write_abort(struct staged_write *owner) {
    if (owner->file >= 0) {
        if (close(owner->file) && !owner->result) owner->result = -errno;
        owner->file = -1;
    }
    return staged_write_release(owner);
}

static int staged_write_finish(struct staged_write *owner) {
    if (owner->file < 0) return owner->result ? owner->result : -EBADF;
    if (owner->unbound || owner->sealed) return owner->result = -EPERM;
    if (!owner->result && owner->received != owner->expected) owner->result = -EBADMSG;
    if (!owner->result && nanosync_server_stop_requested()) owner->result = -ECANCELED;
    if (!owner->result && fsync(owner->file)) owner->result = -errno;
    if (close(owner->file) && !owner->result) owner->result = -errno;
    owner->file = -1;
    // Once linked, finish the existing publication cleanup even if stopping.
    if (!owner->result && nanosync_server_stop_requested()) owner->result = -ECANCELED;
    if (!owner->result && linkat(owner->disk->temporary, owner->staged, owner->parent, owner->leaf, 0))
        owner->result = -errno;
    return staged_write_release(owner);
}

// Private fixed-address owner. The inspector borrows write.file; only abort/publish closes it.
// Caller exclusively owns storage/owner through disposal, including the staged name and fd.
struct stream_validation {
    struct staged_write write;
    struct file_inspect inspect;
    unsigned char evidence[112], digest[32];
    int inspecting, verified, taken, terminal, expected_digest, matched;
};

static __attribute__((unused)) int stream_validation_begin(struct stream_validation *owner,
    struct server_disk *disk, uint64_t expected) {
    *owner = (struct stream_validation){ .write = { .file = -1, .parent = -1 } };
    if (expected < 97 || expected > 67108864) return owner->write.result = -EINVAL;
    return staged_write_begin(&owner->write, disk, NULL, expected);
}

static __attribute__((unused)) int stream_validation_abort(struct stream_validation *owner) {
    if (owner->terminal) return owner->write.result;
    owner->terminal = 1;
    file_inspect_close(&owner->inspect);
    if (!owner->write.result) owner->write.result = -ECANCELED;
    return staged_write_abort(&owner->write);
}

// Seal before inspection: no append, reopen, descriptor transfer or partial evidence output.
// NULL selects private actual-evidence mode; explicit request-digest match is then mandatory.
static __attribute__((unused)) int stream_validation_start(struct stream_validation *owner,
    const unsigned char digest[32]) {
    struct staged_write *write = &owner->write;
    if (write->result) return write->result;
    if (owner->terminal || write->sealed || write->file < 0) return write->result = -EBADF;
    write->sealed = 1;
    if (write->received != write->expected) return write->result = -EBADMSG;
    if (nanosync_server_stop_requested()) return write->result = -ECANCELED;
    if (lseek(write->file, 0, SEEK_SET) < 0) return write->result = -errno;
    owner->expected_digest = digest != NULL;
    if (digest) memcpy(owner->digest, digest, sizeof(owner->digest));
    file_inspect_init(&owner->inspect, write->file, write->expected, owner->evidence);
    owner->inspecting = 1;
    return 0;
}

// At most one existing 64 KiB inspector step. EAGAIN means drive again, not restart.
static __attribute__((unused)) int stream_validation_step(struct stream_validation *owner) {
    struct staged_write *write = &owner->write;
    if (write->result) return write->result;
    if (!owner->inspecting || owner->terminal) return write->result = -EBADF;
    if (nanosync_server_stop_requested()) return write->result = -ECANCELED;
    file_inspect_step(&owner->inspect);
    if (nanosync_server_stop_requested()) return write->result = -ECANCELED;
    if (!owner->inspect.done) return -EAGAIN;
    if (owner->inspect.result != (int64_t)write->expected)
        return write->result = owner->inspect.result < 0 ? (int)owner->inspect.result : -EBADMSG;
    if (owner->expected_digest) {
        if (CRYPTO_memcmp(owner->evidence + 80, owner->digest, 32))
            return write->result = -EBADMSG;
        owner->matched = 1;
    }
    owner->verified = 1;
    return 0;
}

// Evidence is not authorization. Blood must freshly authorize/replay and validate the
// actual frame identity/length/checksum before explicitly binding a publication target.
static __attribute__((unused)) int stream_validation_take(struct stream_validation *owner,
    unsigned char out[112]) {
    if (owner->write.result) return owner->write.result;
    if (nanosync_server_stop_requested()) return owner->write.result = -ECANCELED;
    if (!owner->verified || owner->taken || owner->terminal) return -EAGAIN;
    memcpy(out, owner->evidence, sizeof(owner->evidence));
    owner->taken = 1;
    return 0;
}

// Match only complete, taken evidence; a failed match permanently forbids binding.
static __attribute__((unused)) int stream_validation_match(struct stream_validation *owner,
    const unsigned char *digest, uint64_t length) {
    if (owner->write.result) return owner->write.result;
    if (!owner->taken || owner->terminal || !digest || length != 32)
        return owner->write.result = -EPERM;
    if (CRYPTO_memcmp(owner->evidence + 80, digest, 32))
        return owner->write.result = -EBADMSG;
    owner->matched = 1;
    return 0;
}

static int stream_validation_identity(struct stream_validation *owner) {
    struct stat current, named;
    struct staged_write *write = &owner->write;
    if (fstat(write->file, &current)) return -errno;
    const struct stat *verified = &owner->inspect.info;
    if (!stage_valid(&current) || current.st_nlink != 1 ||
        current.st_dev != verified->st_dev || current.st_ino != verified->st_ino ||
        current.st_size < 0 || (uint64_t)current.st_size != write->expected ||
        current.st_mtim.tv_sec != verified->st_mtim.tv_sec ||
        current.st_mtim.tv_nsec != verified->st_mtim.tv_nsec ||
        current.st_ctim.tv_sec != verified->st_ctim.tv_sec ||
        current.st_ctim.tv_nsec != verified->st_ctim.tv_nsec) return -EBADMSG;
    if (fstatat(write->disk->temporary, write->staged, &named, AT_SYMLINK_NOFOLLOW)) return -errno;
    return named.st_dev == current.st_dev && named.st_ino == current.st_ino ? 0 : -EBADMSG;
}

static __attribute__((unused)) int stream_validation_bind(struct stream_validation *owner,
    const char *key) {
    struct staged_write *write = &owner->write;
    if (write->result) return write->result;
    if (!owner->taken || !owner->matched || owner->terminal || write->parent >= 0)
        return write->result = -EPERM;
    if (nanosync_server_stop_requested()) return write->result = -ECANCELED;
    write->result = stream_validation_identity(owner);
    if (write->result) return write->result;
    int parent = object_parent(write->disk, key, write->leaf, 1);
    if (parent < 0) return write->result = parent;
    write->parent = parent;
    return 0;
}

// Nonnegative publication outcomes; negative errno is always an operational failure.
enum stream_publication { STREAM_STORED, STREAM_IDENTICAL, STREAM_CONFLICT };

static int stream_existing_stat(int parent, const char *leaf, int file, struct stat *info) {
    int result = private_stat(file, 0);
    if (result) return result;
    struct stat named;
    if (fstat(file, info) || fstatat(parent, leaf, &named, AT_SYMLINK_NOFOLLOW)) return -errno;
    if (info->st_size < 0) return -EIO;
    return info->st_dev == named.st_dev && info->st_ino == named.st_ino ? 0 : -EBADMSG;
}

static ssize_t stream_compare_pread(int file, unsigned char *buffer, size_t length, off_t offset) {
    for (;;) {
        if (nanosync_server_stop_requested()) return -ECANCELED;
        ssize_t count = pread(file, buffer, length, offset);
        if (count < 0 && errno == EINTR) continue;
        return count < 0 ? -errno : count;
    }
}

static int stream_compare_read(int file, unsigned char *buffer, size_t length, off_t offset) {
    size_t used = 0;
    while (used < length) {
        ssize_t count = stream_compare_pread(file, buffer + used, length - used, offset + (off_t)used);
        if (count <= 0) return count ? (int)count : -EIO;
        used += (size_t)count;
    }
    return 0;
}

// Only after genuine link EEXIST, while the verified stage fd is still owned.
static int stream_validation_existing(struct stream_validation *owner) {
    struct staged_write *write = &owner->write;
    int file = openat(write->parent, write->leaf, O_RDONLY | O_NONBLOCK | O_CLOEXEC | O_NOFOLLOW);
    if (file < 0) return -errno;
    struct stat before, after;
    int result = stream_existing_stat(write->parent, write->leaf, file, &before);
    int outcome = STREAM_IDENTICAL;
    unsigned char existing[65536], staged[65536];
    if (!result && (uint64_t)before.st_size != write->expected) outcome = STREAM_CONFLICT;
    for (uint64_t offset = 0; !result && (uint64_t)before.st_size == write->expected &&
        offset < write->expected;) {
        size_t count = write->expected - offset;
        if (count > sizeof(existing)) count = sizeof(existing);
        result = stream_compare_read(file, existing, count, (off_t)offset);
        if (!result) result = stream_compare_read(write->file, staged, count, (off_t)offset);
        if (!result && memcmp(existing, staged, count)) outcome = STREAM_CONFLICT;
        offset += count;
    }
    if (!result && (uint64_t)before.st_size == write->expected) {
        int files[] = { file, write->file };
        for (size_t index = 0; !result && index < 2; index++) {
            ssize_t count = stream_compare_pread(files[index], existing, 1, (off_t)write->expected);
            if (count) result = count < 0 ? (int)count : -EBADMSG;
        }
    }
    if (!result) result = stream_existing_stat(write->parent, write->leaf, file, &after);
    if (!result && (before.st_dev != after.st_dev || before.st_ino != after.st_ino ||
        before.st_size != after.st_size || before.st_mtim.tv_sec != after.st_mtim.tv_sec ||
        before.st_mtim.tv_nsec != after.st_mtim.tv_nsec ||
        before.st_ctim.tv_sec != after.st_ctim.tv_sec ||
        before.st_ctim.tv_nsec != after.st_ctim.tv_nsec)) result = -EBADMSG;
    if (!result) result = stream_validation_identity(owner);
    if (!result && nanosync_server_stop_requested()) result = -ECANCELED;
    if (close(file) && !result) result = -errno;
    return result ? result : outcome;
}

static __attribute__((unused)) int stream_validation_publish(struct stream_validation *owner) {
    struct staged_write *write = &owner->write;
    if (owner->terminal) return write->result ? write->result : -EBADF;
    if (!write->result && (!owner->taken || !owner->matched || write->parent < 0)) write->result = -EPERM;
    if (!write->result && nanosync_server_stop_requested()) write->result = -ECANCELED;
    if (!write->result && fsync(write->file)) write->result = -errno;
    if (!write->result) write->result = stream_validation_identity(owner);
    if (!write->result && nanosync_server_stop_requested()) write->result = -ECANCELED;
    // Exclusive storage ownership keeps this identity-checked name bound to the verified fd.
    int outcome = STREAM_STORED;
    if (!write->result && linkat(write->disk->temporary, write->staged, write->parent, write->leaf, 0)) {
        if (errno == EEXIST) {
            int compared = stream_validation_existing(owner);
            if (compared < 0) write->result = compared;
            else outcome = compared;
        } else write->result = -errno;
    }
    // After linking, finish old cleanup even on stop. The verified fd stays owned until here.
    owner->terminal = 1;
    file_inspect_close(&owner->inspect);
    staged_write_release(write);
    int result = staged_write_abort(write);
    return result ? result : outcome;
}

int32_t nanosync_server_put(void *handle, const char *key, const unsigned char *data, uint64_t length) {
    struct staged_write owner;
    staged_write_begin(&owner, handle, key, length);
    while (!owner.result && owner.received < length) {
        size_t chunk = length - owner.received > 65536 ? 65536 : (size_t)(length - owner.received);
        staged_write_append(&owner, data + owner.received, chunk);
    }
    if (owner.result) return staged_write_abort(&owner);
    return staged_write_finish(&owner);
}

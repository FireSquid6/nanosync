#include <errno.h>
#include <fcntl.h>
#include <jni.h>
#include <linux/stat.h>
#include <stdbool.h>
#include <stdint.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/sysmacros.h>
#include <unistd.h>

#include "folder.h"

#define DIRECTORY (O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
#define HOME "folder-proof"
#define ROOT "replica-proof"
#define AUTHORITY "folder-authority-v1"
#define BINDING "folder-consumer-v1"
#define IDENTITY_MASK (STATX_TYPE | STATX_MODE | STATX_UID | STATX_INO | STATX_BTIME)
#define STAMP_MASK (IDENTITY_MASK | STATX_MTIME | STATX_CTIME)

enum { HANDLE_SIZE = 32 };
enum scan_result {
    UNSAFE_ENTRY = 1,
    FAILED = 3,
    VERIFIED = 4,
    WRONG_HANDLE = 5,
    STALE_ROOT = 6,
    TRAP_CLOSED = 7,
};

struct identity {
    uint64_t inode;
    int64_t birth_sec;
    uint32_t birth_nsec, owner, device_major, device_minor;
};

struct record {
    unsigned char handle[HANDLE_SIZE];
    struct identity root;
};

static bool private_anchor(int anchor, struct stat *status) {
    return fstat(anchor, status) == 0 && S_ISDIR(status->st_mode) &&
        status->st_uid == geteuid() && (status->st_mode & 0777) == 0700;
}

static bool read_private(int anchor, const char *name, void *bytes, size_t length) {
    int file = openat(anchor, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (file < 0) return false;
    struct stat status;
    bool valid = fstat(file, &status) == 0 && S_ISREG(status.st_mode) &&
        status.st_uid == geteuid() && (status.st_mode & 0777) == 0600 &&
        status.st_nlink == 1 && status.st_size == (off_t)length &&
        read(file, bytes, length) == (ssize_t)length;
    return close(file) == 0 && valid;
}

// shortcut: fixed-size exclusive records fail closed on interruption; no automatic recovery.
static bool write_private(int anchor, const char *name, const void *bytes, size_t length) {
    int file = openat(anchor, name, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
    if (file < 0) return false;
    bool saved = write(file, bytes, length) == (ssize_t)length && fsync(file) == 0;
    return close(file) == 0 && saved && fsync(anchor) == 0;
}

static bool same_time(struct statx_timestamp first, struct statx_timestamp second) {
    return first.tv_sec == second.tv_sec && first.tv_nsec == second.tv_nsec;
}

static struct identity identify(const struct statx *status) {
    return (struct identity){status->stx_ino, status->stx_btime.tv_sec, status->stx_btime.tv_nsec,
        status->stx_uid, status->stx_dev_major, status->stx_dev_minor};
}

static bool same_root(struct identity expected, const struct statx *status) {
    struct identity actual = identify(status);
    return expected.inode == actual.inode && expected.owner == actual.owner &&
        expected.device_major == actual.device_major && expected.device_minor == actual.device_minor &&
        expected.birth_sec == actual.birth_sec && expected.birth_nsec == actual.birth_nsec;
}

static int open_root(int anchor, const struct stat *parent, struct statx *status) {
    int root = openat(anchor, ROOT, DIRECTORY);
    if (root < 0) return -1;
    // Bionic's statx symbol is API 30; the syscall fails closed on unsupported kernels/filesystems.
    if (syscall(SYS_statx, root, "", AT_EMPTY_PATH, STAMP_MASK, status) == 0 &&
        (status->stx_mask & STAMP_MASK) == STAMP_MASK && S_ISDIR(status->stx_mode) &&
        status->stx_uid == geteuid() && (status->stx_mode & 0077) == 0 &&
        status->stx_dev_major == major(parent->st_dev) && status->stx_dev_minor == minor(parent->st_dev) &&
        status->stx_btime.tv_sec > 0 && status->stx_btime.tv_nsec < 1000000000) return root;
    close(root);
    return -1;
}

static bool from_java(JNIEnv *env, jbyteArray input, unsigned char handle[HANDLE_SIZE]) {
    if (!input || (*env)->GetArrayLength(env, input) != HANDLE_SIZE) return false;
    (*env)->GetByteArrayRegion(env, input, 0, HANDLE_SIZE, (jbyte *)handle);
    return !(*env)->ExceptionCheck(env);
}

static jbyteArray to_java(JNIEnv *env, const unsigned char handle[HANDLE_SIZE]) {
    jbyteArray result = (*env)->NewByteArray(env, HANDLE_SIZE);
    if (result) (*env)->SetByteArrayRegion(env, result, 0, HANDLE_SIZE, (const jbyte *)handle);
    return result;
}

JNIEXPORT jint JNICALL Java_dev_blood_mobile_folder_FolderCheck_openHome(
    JNIEnv *env, jobject runner, jint parent, jboolean create
) {
    (void)env;
    (void)runner;
    struct stat status;
    if (fstat(parent, &status) != 0 || !S_ISDIR(status.st_mode) || status.st_uid != geteuid()) return -1;
    if (create && mkdirat(parent, HOME, 0700) != 0) return -1;
    int anchor = openat(parent, HOME, DIRECTORY);
    if (anchor < 0 || private_anchor(anchor, &status)) return anchor;
    close(anchor);
    return -1;
}

JNIEXPORT jbyteArray JNICALL Java_dev_blood_mobile_folder_FolderCheck_issue(
    JNIEnv *env, jobject runner, jint anchor
) {
    (void)runner;
    struct stat parent, existing;
    if (!private_anchor(anchor, &parent) ||
        fstatat(anchor, AUTHORITY, &existing, AT_SYMLINK_NOFOLLOW) == 0 || errno != ENOENT) return NULL;
    struct record record = {0};
    if (getentropy(record.handle, sizeof(record.handle)) != 0) return NULL;
    if (mkdirat(anchor, ROOT, 0700) != 0) return NULL;
    struct statx status;
    int root = open_root(anchor, &parent, &status);
    if (root < 0) return NULL;
    record.root = identify(&status);
    if (close(root) != 0 || !write_private(anchor, AUTHORITY, &record, sizeof(record))) return NULL;
    return to_java(env, record.handle);
}

JNIEXPORT jboolean JNICALL Java_dev_blood_mobile_folder_FolderCheck_bind(
    JNIEnv *env, jobject runner, jint anchor, jbyteArray input
) {
    (void)runner;
    struct stat parent;
    struct record record;
    unsigned char handle[HANDLE_SIZE];
    return private_anchor(anchor, &parent) && from_java(env, input, handle) &&
        read_private(anchor, AUTHORITY, &record, sizeof(record)) &&
        memcmp(record.handle, handle, HANDLE_SIZE) == 0 &&
        write_private(anchor, BINDING, handle, HANDLE_SIZE);
}

JNIEXPORT jbyteArray JNICALL Java_dev_blood_mobile_folder_FolderCheck_binding(
    JNIEnv *env, jobject runner, jint anchor
) {
    (void)runner;
    struct stat parent;
    unsigned char handle[HANDLE_SIZE];
    if (!private_anchor(anchor, &parent)) return NULL;
    if (!read_private(anchor, BINDING, handle, sizeof(handle))) return NULL;
    return to_java(env, handle);
}

static int invoke(JNIEnv *env, jclass crypto, int invocation, bool exercise_trap) {
    if (nanosync_android_folder_blood_thread_enter() != 0) return FAILED;
    int entered = nanosync_android_folder_enter((const uint8_t *)env, (const uint8_t *)crypto);
    int enter_trap = nanosync_android_folder_blood_last_trap_code();
    int result = FAILED;
    if (entered == 1 && !enter_trap) {
        int scanned = nanosync_android_folder_scan(invocation, exercise_trap ? 1 : 0);
        int trapped = nanosync_android_folder_blood_last_trap_code();
        int orphans = nanosync_android_folder_leave();
        int leave_trap = nanosync_android_folder_blood_last_trap_code();
        if (!orphans && !leave_trap) {
            if (exercise_trap && trapped && scanned == 0) result = TRAP_CLOSED;
            if (!exercise_trap && !trapped && (scanned == UNSAFE_ENTRY || scanned == VERIFIED)) {
                result = scanned;
            }
        }
    }
    nanosync_android_folder_blood_thread_leave();
    return result;
}

JNIEXPORT jint JNICALL Java_dev_blood_mobile_folder_FolderCheck_scan(
    JNIEnv *env, jobject runner, jint anchor, jclass crypto, jbyteArray input, jboolean exercise_trap
) {
    (void)runner;
    unsigned char handle[HANDLE_SIZE];
    if (!from_java(env, input, handle)) return WRONG_HANDLE;
    struct stat parent;
    struct record record;
    if (!private_anchor(anchor, &parent) || !read_private(anchor, AUTHORITY, &record, sizeof(record)) ||
        memcmp(record.handle, handle, HANDLE_SIZE) != 0) return WRONG_HANDLE;

    struct statx before;
    int leased = open_root(anchor, &parent, &before);
    if (leased < 0) return STALE_ROOT;
    if (!same_root(record.root, &before)) {
        close(leased);
        return STALE_ROOT;
    }
    int invocation = openat(leased, ".", DIRECTORY);
    int result = FAILED;
    if (invocation >= 0) {
        result = invoke(env, crypto, invocation, exercise_trap);
        // A successful close proves the borrowed FD survived the deliberate trap.
        if (close(invocation) != 0) result = FAILED;
    }
    struct statx after;
    int attached = open_root(anchor, &parent, &after);
    bool stable = attached >= 0 && same_root(record.root, &after) &&
        same_time(before.stx_mtime, after.stx_mtime) && same_time(before.stx_ctime, after.stx_ctime);
    if (attached >= 0) close(attached);
    close(leased);
    return stable ? result : STALE_ROOT;
}

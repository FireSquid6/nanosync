#include <errno.h>
#include <fcntl.h>
#include <jni.h>
#include <limits.h>
#include <linux/stat.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <sys/sysmacros.h>
#include <unistd.h>

#include "proof_internal.h"


#define DIRECTORY (O_RDONLY | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC)
#ifdef NANOSYNC_ONBOARDING_SYNC
#ifdef NANOSYNC_BRIDGE_SYNC
#define APP "org.nanosync.blood.bridgesync.android"
#else
#define APP "org.nanosync.blood.onboardingsync.android"
#endif
#define INPUT ".onboarding-input"
#define JNI_METHOD(name) Java_dev_blood_mobile_onboardingsync_OnboardingCheck_##name
#else
#define APP "org.nanosync.blood.livesync.android"
#define INPUT ".live-sync-bootstrap"
#define JNI_METHOD(name) Java_dev_blood_mobile_livesync_LiveCheck_##name
#endif
#define FILENAME "Étage.bin"
#define HOME "/data/data/" APP
#define USER_HOME "/data/user/0/" APP

enum { FIXTURE_SIZE = 4206649, INPUT_LIMIT = 8192, REPORT_SIZE = 128, UUID_SIZE = 36, TOKEN_SIZE = 43 };

struct identity {
    uint64_t inode;
    int64_t birth_sec;
    uint32_t birth_nsec, device_major, device_minor;
};

struct binding {
    char handle[33];
    uint16_t port;
    uint8_t vault[UUID_SIZE], device[UUID_SIZE], uploader[UUID_SIZE];
    struct identity slot, root, journal;
};

static void wipe(void *bytes, size_t length) {
    volatile uint8_t *cursor = bytes;
    while (length--) *cursor++ = 0;
}

static bool exact_io(int fd, void *bytes, size_t length, bool writing) {
    uint8_t *cursor = bytes;
    while (length) {
        ssize_t count = writing ? write(fd, cursor, length) : read(fd, cursor, length);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return false;
        cursor += count;
        length -= (size_t)count;
    }
    return true;
}

static bool private_file(int fd, struct stat *info) {
    return fstat(fd, info) == 0 && S_ISREG(info->st_mode) && info->st_uid == geteuid() &&
        (info->st_mode & 07777) == 0600 && info->st_nlink == 1;
}

static bool read_binding(int anchor, const char *name, struct binding *binding) {
    int fd = openat(anchor, name, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return false;
    struct stat info;
    bool ok = private_file(fd, &info) && info.st_size == sizeof *binding &&
        exact_io(fd, binding, sizeof *binding, false);
    if (close(fd) != 0 || !ok) return false;
    return binding->handle[32] == '\0' && strspn(binding->handle, "0123456789abcdef") == 32;
}

static int new_file(int parent, const char *name) {
    return openat(parent, name, O_WRONLY | O_NOFOLLOW | O_CREAT | O_EXCL | O_CLOEXEC, 0600);
}

// shortcut: exclusive proof metadata is fail-closed after interrupted creation; no repair path.
static bool save_binding(int anchor, const char *name, struct binding *binding) {
    int fd = new_file(anchor, name);
    if (fd < 0) return false;
    bool ok = exact_io(fd, binding, sizeof *binding, true) && fsync(fd) == 0;
    return close(fd) == 0 && ok && fsync(anchor) == 0;
}

static bool identify(int parent, const char *name, int flags, struct identity *out) {
    // As in the descriptor-only Android proof, require statx birth time (no inode-only fallback).
    struct statx info;
    unsigned int mask = STATX_TYPE | STATX_MODE | STATX_UID | STATX_INO | STATX_BTIME;
    if (syscall(SYS_statx, parent, name, flags, mask, &info) != 0 ||
        (info.stx_mask & mask) != mask || !S_ISDIR(info.stx_mode) || info.stx_uid != geteuid() ||
        (info.stx_mode & 07777) != 0700 ||
        info.stx_btime.tv_sec <= 0 || info.stx_btime.tv_nsec >= 1000000000) {
        return false;
    }
    *out = (struct identity){info.stx_ino, info.stx_btime.tv_sec, info.stx_btime.tv_nsec,
        info.stx_dev_major, info.stx_dev_minor};
    return true;
}

static bool same_device(struct identity one, struct identity two) {
    return one.device_major == two.device_major && one.device_minor == two.device_minor;
}

static bool same_identity(struct identity one, struct identity two) {
    return same_device(one, two) && one.inode == two.inode &&
        one.birth_sec == two.birth_sec && one.birth_nsec == two.birth_nsec;
}

static bool verify(int parent, const char *leaf, int fd, struct identity expected) {
    struct identity opened, attached;
    return identify(fd, "", AT_EMPTY_PATH, &opened) && same_identity(opened, expected) &&
        identify(parent, leaf, AT_SYMLINK_NOFOLLOW, &attached) && same_identity(attached, expected);
}

static bool descriptor_path(int fd, char path[PATH_MAX]) {
    char proc[64];
    snprintf(proc, sizeof proc, "/proc/self/fd/%d", fd);
    ssize_t length = readlink(proc, path, PATH_MAX - 1);
    if (length <= 0 || length >= PATH_MAX - 1) return false;
    path[length] = '\0';
    return true;
}

static int walk_home(const char *path) {
    char copy[sizeof USER_HOME];
    if (strcmp(path, HOME) && strcmp(path, USER_HOME)) return -1;
    strcpy(copy, path);
    // Android permits searching app data ancestors, not opening them for listing.
    const int search = O_PATH | O_DIRECTORY | O_NOFOLLOW | O_CLOEXEC;
    int fd = open("/", search);
    char *next;
    for (char *name = strtok_r(copy, "/", &next); name && fd >= 0; name = strtok_r(NULL, "/", &next)) {
        int child = openat(fd, name, next && *next ? search : DIRECTORY);
        int failure = errno;
        close(fd);
        errno = failure;
        fd = child;
    }
    return fd;
}

static int lock_home(const char *path) {
    int fd = walk_home(path);
    if (fd < 0) return -200 - errno;
    char actual[PATH_MAX];
    struct stat info, competing;
    int result = -301;
    if (!descriptor_path(fd, actual) || strcmp(path, actual) ||
        fstat(fd, &info) != 0 || info.st_uid != geteuid() || (info.st_mode & 0022) != 0) goto refused;
    result = -302;
    if (flock(fd, LOCK_EX | LOCK_NB) != 0) goto refused;

    int second = walk_home(path);
    bool exclusive = second >= 0 && fstat(second, &competing) == 0 && info.st_dev == competing.st_dev &&
        info.st_ino == competing.st_ino && flock(second, LOCK_EX | LOCK_NB) < 0 && errno == EWOULDBLOCK;
    if (second >= 0) close(second);
    result = -303;
    if (!exclusive) goto refused;
    return fd;
refused:
    close(fd);
    return result;
}

static int lock_app_home(void) {
    int fd = lock_home(HOME);
    // On other API images /data/user/0 may be a real directory rather than an alias.
    return fd == -200 - ENOENT ? lock_home(USER_HOME) : fd;
}

JNIEXPORT jint JNICALL JNI_METHOD(lockHome)(JNIEnv *env, jobject self) {
    (void)env;
    (void)self;
    int fd = lock_app_home();
    if (fd >= 0) umask(077);
    return fd;
}

JNIEXPORT jbyteArray JNICALL JNI_METHOD(consume)(
    JNIEnv *env, jobject self, jint anchor
) {
    (void)self;
    int fd = openat(anchor, INPUT, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return NULL;
    struct stat info;
    uint8_t bytes[INPUT_LIMIT];
    jbyteArray result = NULL;
    if (private_file(fd, &info) && info.st_size > 0 && info.st_size <= INPUT_LIMIT) {
        jsize length = (jsize)info.st_size;
        if (unlinkat(anchor, INPUT, 0) == 0 && fstat(fd, &info) == 0 && info.st_nlink == 0 &&
            fsync(anchor) == 0 && exact_io(fd, bytes, (size_t)length, false)) {
            result = (*env)->NewByteArray(env, length);
            if (result) (*env)->SetByteArrayRegion(env, result, 0, length, (jbyte *)bytes);
        }
    }
    wipe(bytes, sizeof bytes);
    close(fd);
    return result;
}

static bool fixture_bytes(int fd, bool seed) {
    uint8_t block[8192];
    for (size_t offset = 0; offset < FIXTURE_SIZE;) {
        size_t length = FIXTURE_SIZE - offset;
        if (length > sizeof block) length = sizeof block;
        if (!seed && !exact_io(fd, block, length, false)) return false;
        for (size_t index = 0; index < length; index++) {
            size_t pos = offset + index;
            uint8_t expected = (uint8_t)(pos * 31 + pos / 251);
            if (seed) block[index] = expected;
            else if (block[index] != expected) return false;
        }
        if (seed && !exact_io(fd, block, length, true)) return false;
        offset += length;
    }
    return true;
}

static bool base_file(int fd) {
    struct stat info;
    return fstat(fd, &info) == 0 && S_ISREG(info.st_mode) && info.st_uid == geteuid() &&
        info.st_nlink == 1 && !(info.st_mode & 0111) && info.st_size == FIXTURE_SIZE && fixture_bytes(fd, false);
}

#ifndef NANOSYNC_ONBOARDING_SYNC
static bool edit_fixture(int root, bool writer) {
    static const uint8_t variants[][4] = {{0x00, 0xff, 0x81, 0x02}, {0x00, 0xfe, 0x80, 0x01}};
    enum { EDIT_OFFSET = 128 };
    int fd = openat(root, FILENAME, O_RDWR | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return false;
    bool ok = base_file(fd) && pwrite(fd, variants[writer], sizeof variants[writer], EDIT_OFFSET) ==
        (ssize_t)sizeof variants[writer] && fsync(fd) == 0;
    return close(fd) == 0 && ok;
}

#endif

static bool fixture(int root, bool seed) {
    int fd = seed ? new_file(root, FILENAME) :
        openat(root, FILENAME, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (fd < 0) return false;
    bool ok = seed ? fixture_bytes(fd, true) && fsync(fd) == 0 : base_file(fd);
    return close(fd) == 0 && ok && (!seed || fsync(root) == 0);
}

static bool create_slot(int anchor, struct binding *binding) {
    static const char hex[] = "0123456789abcdef";
    uint8_t entropy[16];
    if (getentropy(entropy, sizeof entropy) != 0) return false;
    for (size_t index = 0; index < sizeof entropy; index++) {
        binding->handle[index * 2] = hex[entropy[index] >> 4];
        binding->handle[index * 2 + 1] = hex[entropy[index] & 15];
    }
    if (mkdirat(anchor, binding->handle, 0700) != 0) return false;
    int slot = openat(anchor, binding->handle, DIRECTORY);
    if (slot < 0) return false;
    bool ok = mkdirat(slot, "files", 0700) == 0 && mkdirat(slot, "journal", 0700) == 0 && fsync(slot) == 0 &&
        identify(slot, "", AT_EMPTY_PATH, &binding->slot) &&
        identify(slot, "files", AT_SYMLINK_NOFOLLOW, &binding->root) &&
        identify(slot, "journal", AT_SYMLINK_NOFOLLOW, &binding->journal);
    return close(slot) == 0 && ok;
}

static bool verified_paths(int anchor, int slot, int root, int journal, const struct binding *binding,
                           char root_path[PATH_MAX], char state_path[PATH_MAX]) {
    char home[PATH_MAX], actual[PATH_MAX];
    if (!descriptor_path(anchor, home) || (strcmp(home, HOME) && strcmp(home, USER_HOME))) return false;
    int current = walk_home(home);
    struct stat old, now;
    bool attached = current >= 0 && fstat(current, &now) == 0 && fstat(anchor, &old) == 0 &&
        old.st_dev == now.st_dev && old.st_ino == now.st_ino;
    if (current >= 0) close(current);
    if (!attached || binding->slot.device_major != major(old.st_dev) ||
        binding->slot.device_minor != minor(old.st_dev)) return false;
    if (!same_device(binding->slot, binding->root) || !same_device(binding->root, binding->journal)) {
        return false;
    }
    if (!verify(anchor, binding->handle, slot, binding->slot) ||
        !verify(slot, "files", root, binding->root) ||
        !verify(slot, "journal", journal, binding->journal)) return false;

    int root_len = snprintf(root_path, PATH_MAX, "%s/%s/files", home, binding->handle);
    int state_len = snprintf(state_path, PATH_MAX, "%s/%s/journal", home, binding->handle);
    return root_len > 0 && root_len < PATH_MAX && state_len > 0 && state_len < PATH_MAX &&
        descriptor_path(root, actual) && !strcmp(root_path, actual) &&
        descriptor_path(journal, actual) && !strcmp(state_path, actual);
}

#ifdef NANOSYNC_BRIDGE_SYNC
#define LOCAL_DB "local.sqlite"
enum { STATUS_REPORT_SIZE = 3 * sizeof(uint64_t) };

static bool safe_status_sidecar(int journal, const char *leaf, bool empty) {
    struct stat entry;
    if (fstatat(journal, leaf, &entry, AT_SYMLINK_NOFOLLOW) != 0) return errno == ENOENT;
    return S_ISREG(entry.st_mode) && entry.st_uid == geteuid() && entry.st_nlink == 1 &&
        (entry.st_mode & 07777) == 0600 && (!empty || entry.st_size == 0);
}

static bool checkpointed(int journal) {
    // Immutable SQLite cannot see WAL updates and must not create or touch sidecars.
    struct stat rollback;
    return fstatat(journal, LOCAL_DB "-journal", &rollback, AT_SYMLINK_NOFOLLOW) != 0 &&
        errno == ENOENT && safe_status_sidecar(journal, LOCAL_DB "-wal", true) &&
        safe_status_sidecar(journal, LOCAL_DB "-shm", false);
}

static bool verified_status_db(int journal, int file) {
    struct stat opened, attached;
    return private_file(file, &opened) &&
        fstatat(journal, LOCAL_DB, &attached, AT_SYMLINK_NOFOLLOW) == 0 &&
        opened.st_dev == attached.st_dev && opened.st_ino == attached.st_ino && checkpointed(journal);
}

static bool read_replica_status(int anchor, uint8_t report[STATUS_REPORT_SIZE]) {
    struct binding binding;
    if (!read_binding(anchor, "onboarding", &binding) || binding.port == 0 ||
        memcmp(binding.device, binding.uploader, UUID_SIZE)) return false;
    int slot = openat(anchor, binding.handle, DIRECTORY);
    if (slot < 0) return false;
    int root = openat(slot, "files", DIRECTORY);
    int journal = openat(slot, "journal", DIRECTORY);
    int file = -1;
    bool available = false;
    char root_path[PATH_MAX], state_path[PATH_MAX], uri[PATH_MAX];
    if (root < 0 || journal < 0 ||
        !verified_paths(anchor, slot, root, journal, &binding, root_path, state_path)) goto done;
    file = openat(journal, LOCAL_DB, O_RDONLY | O_NOFOLLOW | O_NONBLOCK | O_CLOEXEC);
    if (file < 0 || !verified_status_db(journal, file)) goto done;
    // The verified home and hex slot have no URI metacharacters.
    int length = snprintf(uri, sizeof uri, "file://%s/" LOCAL_DB "?immutable=1", state_path);
    if (length <= 0 || (size_t)length >= sizeof uri) goto done;
    if (nanosync_android_transport_blood_thread_enter() != 0) goto done;
    int result = nanosync_android_read_status((const uint8_t *)uri, (size_t)length,
        binding.vault, UUID_SIZE, binding.device, UUID_SIZE, report, STATUS_REPORT_SIZE);
    available = result == 0 && !nanosync_android_transport_blood_last_trap_code();
    nanosync_android_transport_blood_thread_leave();
    available = available && verified_paths(anchor, slot, root, journal, &binding, root_path, state_path) &&
        verified_status_db(journal, file);
done:
    if (file >= 0) close(file);
    if (journal >= 0) close(journal);
    if (root >= 0) close(root);
    close(slot);
    return available;
}

JNIEXPORT jbyteArray JNICALL Java_dev_blood_mobile_BridgeActivity_readStatus(JNIEnv *env, jobject self) {
    (void)self;
    int anchor = lock_app_home();
    if (anchor < 0) return NULL;
    uint8_t report[STATUS_REPORT_SIZE];
    bool available = read_replica_status(anchor, report);
    if (close(anchor) != 0 || !available) return NULL;
    jbyteArray result = (*env)->NewByteArray(env, sizeof report);
    if (result) (*env)->SetByteArrayRegion(env, result, 0, sizeof report, (const jbyte *)report);
    return result;
}
#endif

static bool pull(JNIEnv *env, jbyteArray array, uint8_t *bytes, jsize length) {
    if (!array || (*env)->GetArrayLength(env, array) != length) return false;
    (*env)->GetByteArrayRegion(env, array, 0, length, (jbyte *)bytes);
    return !(*env)->ExceptionCheck(env);
}

JNIEXPORT jboolean JNICALL Java_dev_blood_mobile_transport_AndroidHttp_bind(JNIEnv *env, jclass type) {
    int bound = nanosync_android_http_proof_bind((const uint8_t *)env, (const uint8_t *)type);
    int trap = nanosync_android_transport_blood_last_trap_code();
    nanosync_android_transport_blood_thread_leave();
    return bound == 1 && trap == 0 ? JNI_TRUE : JNI_FALSE;
}

static bool rejects_stale_or_link(int slot, int root, struct identity recorded) {
    struct identity stale = recorded;
    stale.birth_nsec ^= 1;
    if (verify(slot, "files", root, stale)) return false;
    stale = recorded;
    stale.inode ^= 1;
    if (verify(slot, "files", root, stale)) return false;
    const char *link = ".nofollow-check";
    if (symlinkat("files", slot, link) != 0) return false;
    int followed = openat(slot, link, DIRECTORY);
    bool refused = followed < 0 && (errno == ENOTDIR || errno == ELOOP) &&
        !verify(slot, link, root, recorded);
    if (followed >= 0) close(followed);
    return unlinkat(slot, link, 0) == 0 && fsync(slot) == 0 && refused;
}

static int invoke(JNIEnv *env, jclass crypto, const struct binding *binding, int root_fd, int journal,
                  uint8_t phase, const char *root, const char *state, const uint8_t *token,
                  const uint8_t *master, uint8_t *report) {
    (void)root_fd;
    char origin[32];
    int length = snprintf(origin, sizeof origin, "http://127.0.0.1:%u", binding->port);
    if (length <= 0 || (size_t)length >= sizeof origin) return 110;
    if (nanosync_android_transport_blood_thread_enter() != 0) return 110;
    int result = 111;
    if (nanosync_android_live_crypto_enter((const uint8_t *)env, (const uint8_t *)crypto) == 1 &&
        !nanosync_android_transport_blood_last_trap_code()) {
        if (phase >= 3) {
#ifdef NANOSYNC_ONBOARDING_SYNC
            uint8_t download = phase == 5;
#ifdef NANOSYNC_HYDRATION_STOP
            bool hold = phase == 7 || phase == 8;
            if (hold) {
                download = 1;
                nanosync_android_hydration_hold(phase, root_fd, journal);
            }
            if (phase == 9) download = 2;
#endif
            if (!nanosync_android_transport_blood_last_trap_code()) {
                result = nanosync_android_onboarding_hydrate((const uint8_t *)root, strlen(root),
                    (const uint8_t *)state, strlen(state), (const uint8_t *)origin, (size_t)length, token, TOKEN_SIZE,
                    binding->vault, UUID_SIZE, binding->device, UUID_SIZE, master, 32, download);
            }
#ifdef NANOSYNC_HYDRATION_STOP
            if (hold) {
                if (nanosync_android_transport_blood_last_trap_code()) result = 112;
                nanosync_android_hydration_hold(0, -1, -1);
                if (result == 0) result = 114;
            }
#endif
#else
            nanosync_android_live_checkpoint_scope(journal);
            if (!nanosync_android_transport_blood_last_trap_code()) {
                result = nanosync_android_live_scenario((const uint8_t *)root, strlen(root), (const uint8_t *)state,
                    strlen(state), (const uint8_t *)origin, (size_t)length, token, TOKEN_SIZE,
                    binding->vault, UUID_SIZE, binding->device, UUID_SIZE, master, 32, journal, phase);
            }
            if (nanosync_android_transport_blood_last_trap_code()) result = 112;
            nanosync_android_live_checkpoint_scope(-1);
#endif
        } else {
            result = nanosync_android_live_pass((const uint8_t *)root, strlen(root), (const uint8_t *)state,
                strlen(state), (const uint8_t *)origin, (size_t)length, token, TOKEN_SIZE,
                binding->vault, UUID_SIZE, binding->device, UUID_SIZE, binding->uploader, UUID_SIZE,
                master, 32, journal, phase, report, REPORT_SIZE);
        }
        if (nanosync_android_transport_blood_last_trap_code()) result = 112;
        if (nanosync_android_live_crypto_leave() || nanosync_android_transport_blood_last_trap_code()) result = 113;
    }
    nanosync_android_transport_blood_thread_leave();
    return result;
}

static bool select_binding(int anchor, const char *name, bool create, const struct binding *supplied,
                           struct binding *binding) {
    if (!create) {
        return read_binding(anchor, name, binding) && binding->port == supplied->port &&
            !memcmp(binding->vault, supplied->vault, UUID_SIZE) &&
            !memcmp(binding->device, supplied->device, UUID_SIZE) &&
            !memcmp(binding->uploader, supplied->uploader, UUID_SIZE);
    }
    struct stat existing;
    if (fstatat(anchor, name, &existing, AT_SYMLINK_NOFOLLOW) == 0 || errno != ENOENT) return false;
    *binding = *supplied;
    return create_slot(anchor, binding) && save_binding(anchor, name, binding);
}

static bool fixture_absent(int root) {
    struct stat existing;
    return fstatat(root, FILENAME, &existing, AT_SYMLINK_NOFOLLOW) < 0 && errno == ENOENT;
}

JNIEXPORT jint JNICALL JNI_METHOD(runPass)(
    JNIEnv *env, jobject self, jint anchor, jclass crypto, jint phase, jboolean writer, jint port,
    jbyteArray vault, jbyteArray device, jbyteArray uploader, jbyteArray bearer, jbyteArray key, jbyteArray report
) {
    (void)self;
    struct binding binding = {0}, supplied = {0};
    uint8_t master[32], token[TOKEN_SIZE], ids[REPORT_SIZE] = {0};
    int slot = -1, root = -1, journal = -1, result = 101;
    supplied.port = (uint16_t)port;
#ifdef NANOSYNC_ONBOARDING_SYNC
    bool interruption_phase = false;
#ifdef NANOSYNC_HYDRATION_STOP
    interruption_phase = phase >= 7 && phase <= 9;
#endif
    if (!writer || (!interruption_phase && phase != 0 && phase != 2 && phase != 4 && phase != 5)) goto done;
#else
    if (phase < 0 || phase > 9 || ((phase == 0 || phase == 4 || phase == 6 || phase == 9) && !writer) ||
        ((phase == 1 || phase == 5) && writer)) goto done;
#endif
    if (port < 1 || port > 65535 ||
        !pull(env, vault, supplied.vault, UUID_SIZE) || !pull(env, device, supplied.device, UUID_SIZE) ||
        !pull(env, uploader, supplied.uploader, UUID_SIZE) || !pull(env, bearer, token, TOKEN_SIZE) ||
        !pull(env, key, master, sizeof master) || !report ||
        (*env)->GetArrayLength(env, report) != REPORT_SIZE) goto done;

    result = 102;
#ifdef NANOSYNC_ONBOARDING_SYNC
    if (memcmp(supplied.device, supplied.uploader, UUID_SIZE) ||
        !select_binding(anchor, "onboarding", phase == 0, &supplied, &binding)) goto done;
#else
    if (!select_binding(anchor, writer ? "writer" : "reader", phase < 2, &supplied, &binding)) goto done;
#endif

    result = 103;
    slot = openat(anchor, binding.handle, DIRECTORY);
    if (slot < 0) goto done;
    root = openat(slot, "files", DIRECTORY);
    journal = openat(slot, "journal", DIRECTORY);
    char root_path[PATH_MAX], state_path[PATH_MAX];
    if (root < 0 || journal < 0 ||
        !verified_paths(anchor, slot, root, journal, &binding, root_path, state_path)) goto done;
    if (phase == 2 && !rejects_stale_or_link(slot, root, binding.root)) goto done;
    result = 104;
    if (phase == 0 && !fixture(root, true)) goto done;
#ifdef NANOSYNC_ONBOARDING_SYNC
    if ((phase == 5 || phase == 7 || phase == 8) && !fixture_absent(root)) goto done;
    result = invoke(env, crypto, &binding, root, journal, (uint8_t)phase, root_path, state_path, token, master, ids);
    bool check_bytes = phase != 4;
    if (result == 0 && phase == 4 && !fixture_absent(root)) result = 105;
#else
    if (phase == 1 && !fixture_absent(root)) goto done;
    bool interrupt = phase == 3 || phase == 8;
    if (interrupt && !edit_fixture(root, writer)) goto done;
    result = interrupt && !writer ? 0 :
        invoke(env, crypto, &binding, root, journal, (uint8_t)phase, root_path, state_path, token, master, ids);
    bool check_bytes = phase < 3;
#endif
    if (result != 0) goto done;
    if (!verified_paths(anchor, slot, root, journal, &binding, root_path, state_path) ||
        (check_bytes && !fixture(root, false))) {
        result = 105;
        goto done;
    }
    (*env)->SetByteArrayRegion(env, report, 0, REPORT_SIZE, (const jbyte *)ids);
done:
    wipe(master, sizeof master);
    wipe(token, sizeof token);
    if (journal >= 0 && close(journal) != 0) result = 106;
    if (root >= 0) close(root);
    if (slot >= 0) close(slot);
    return result;
}

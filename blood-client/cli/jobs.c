#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <pthread.h>
#include <time.h>
#include <spawn.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;

struct job_deadline {
    pid_t pid;
    pthread_t thread;
    pthread_mutex_t mutex;
    pthread_cond_t changed;
    struct timespec until;
    int finished, expired;
    struct job_deadline *next;
};
static pthread_mutex_t deadlines_mutex = PTHREAD_MUTEX_INITIALIZER;
static struct job_deadline *deadlines;

static void *watch_deadline(void *argument) {
    struct job_deadline *deadline = argument;
    pthread_mutex_lock(&deadline->mutex);
    while (!deadline->finished) {
        int result = pthread_cond_timedwait(&deadline->changed, &deadline->mutex, &deadline->until);
        if (result) {
            deadline->expired = 1;
            kill(-deadline->pid, SIGKILL);
            break;
        }
    }
    pthread_mutex_unlock(&deadline->mutex);
    return NULL;
}

static int add_deadline(pid_t pid, uint64_t timeout_ms) {
    if (!timeout_ms) return 0;
    struct job_deadline *deadline = calloc(1, sizeof(*deadline));
    if (!deadline) return ENOMEM;
    deadline->pid = pid;
    if (clock_gettime(CLOCK_MONOTONIC, &deadline->until)) { free(deadline); return errno; }
    deadline->until.tv_sec += timeout_ms / 1000;
    deadline->until.tv_nsec += (timeout_ms % 1000) * 1000000;
    if (deadline->until.tv_nsec >= 1000000000) {
        deadline->until.tv_nsec -= 1000000000;
        deadline->until.tv_sec++;
    }
    int error = pthread_mutex_init(&deadline->mutex, NULL);
    if (error) { free(deadline); return error; }
    pthread_condattr_t attributes;
    error = pthread_condattr_init(&attributes);
    if (error) { pthread_mutex_destroy(&deadline->mutex); free(deadline); return error; }
    error = pthread_condattr_setclock(&attributes, CLOCK_MONOTONIC);
    if (!error) error = pthread_cond_init(&deadline->changed, &attributes);
    pthread_condattr_destroy(&attributes);
    if (error) { pthread_mutex_destroy(&deadline->mutex); free(deadline); return error; }
    error = pthread_create(&deadline->thread, NULL, watch_deadline, deadline);
    if (error) {
        pthread_cond_destroy(&deadline->changed);
        pthread_mutex_destroy(&deadline->mutex);
        free(deadline);
        return error;
    }
    pthread_mutex_lock(&deadlines_mutex);
    deadline->next = deadlines;
    deadlines = deadline;
    pthread_mutex_unlock(&deadlines_mutex);
    return 0;
}

static int finish_deadline(pid_t pid) {
    pthread_mutex_lock(&deadlines_mutex);
    struct job_deadline **link = &deadlines;
    while (*link && (*link)->pid != pid) link = &(*link)->next;
    struct job_deadline *deadline = *link;
    if (deadline) *link = deadline->next;
    pthread_mutex_unlock(&deadlines_mutex);
    if (!deadline) return 0;

    pthread_mutex_lock(&deadline->mutex);
    deadline->finished = 1;
    pthread_cond_signal(&deadline->changed);
    pthread_mutex_unlock(&deadline->mutex);
    pthread_join(deadline->thread, NULL);
    int expired = deadline->expired;
    pthread_cond_destroy(&deadline->changed);
    pthread_mutex_destroy(&deadline->mutex);
    free(deadline);
    return expired;
}

#ifdef NANOSYNC_TESTS
void nanosync_cli_expire_job_for_test(pid_t pid) {
    pthread_mutex_lock(&deadlines_mutex);
    for (struct job_deadline *deadline = deadlines; deadline; deadline = deadline->next) {
        if (deadline->pid != pid) continue;
        pthread_mutex_lock(&deadline->mutex);
        deadline->until = (struct timespec){0};
        pthread_cond_signal(&deadline->changed);
        pthread_mutex_unlock(&deadline->mutex);
    }
    pthread_mutex_unlock(&deadlines_mutex);
}
#endif

int32_t nanosync_cli_job_start(const char *root, const char *name, const char *event,
    const char *path, const char *arguments, uint64_t length, int32_t machine, uint64_t timeout_ms) {
    if (timeout_ms > 2147483647 || !length || length > 65536 || arguments[length - 1] != 0) return -EINVAL;
    size_t count = 0;
    for (size_t index = 0; index < length; index++) if (!arguments[index]) count++;
    char **argv = calloc(count + 1, sizeof(*argv));
    if (!argv) return -ENOMEM;
    size_t offset = 0;
    for (size_t index = 0; index < count; index++) {
        argv[index] = (char *)arguments + offset;
        offset += strlen(argv[index]) + 1;
    }
    if (!argv[0][0]) { free(argv); return -EINVAL; }
    size_t inherited = 0;
    while (environ[inherited]) inherited++;
    char **env = calloc(inherited + 4, sizeof(*env));
    if (!env) { free(argv); return -ENOMEM; }
    size_t used = 0;
    for (size_t index = 0; index < inherited; index++) {
        if (!strncmp(environ[index], "NANOSYNC_JOB=", 13) ||
            !strncmp(environ[index], "NANOSYNC_EVENT=", 15) ||
            !strncmp(environ[index], "NANOSYNC_PATH=", 14)) continue;
        env[used++] = environ[index];
    }
    size_t allocated = used;
    const char *keys[] = { "NANOSYNC_JOB=", "NANOSYNC_EVENT=", "NANOSYNC_PATH=" };
    const char *values[] = { name, event, path };
    int error = 0;
    for (size_t index = 0; index < 3; index++) {
        size_t size = strlen(keys[index]) + strlen(values[index]) + 1;
        env[used] = malloc(size);
        if (!env[used]) { error = ENOMEM; break; }
        strcpy(env[used], keys[index]);
        strcat(env[used++], values[index]);
    }
    posix_spawn_file_actions_t actions;
    posix_spawnattr_t attributes;
    int actions_ready = 0, attributes_ready = 0;
    if (!error) { error = posix_spawn_file_actions_init(&actions); actions_ready = !error; }
    if (!error) { error = posix_spawnattr_init(&attributes); attributes_ready = !error; }
    sigset_t defaults, mask;
    sigemptyset(&defaults);
    sigaddset(&defaults, SIGINT); sigaddset(&defaults, SIGTERM); sigaddset(&defaults, SIGPIPE);
    sigemptyset(&mask);
    if (!error) error = posix_spawnattr_setflags(&attributes,
        POSIX_SPAWN_SETPGROUP | POSIX_SPAWN_SETSIGDEF | POSIX_SPAWN_SETSIGMASK);
    if (!error) error = posix_spawnattr_setpgroup(&attributes, 0);
    if (!error) error = posix_spawnattr_setsigdefault(&attributes, &defaults);
    if (!error) error = posix_spawnattr_setsigmask(&attributes, &mask);
    if (!error) error = posix_spawn_file_actions_addchdir_np(&actions, root);
    if (!error) error = posix_spawn_file_actions_addopen(&actions, 0, "/dev/null", O_RDONLY, 0);
    if (!error && machine) error = posix_spawn_file_actions_adddup2(&actions, 2, 1);
    pid_t pid = 0;
    if (!error) error = posix_spawnp(&pid, argv[0], &actions, &attributes, argv, env);
    if (attributes_ready) posix_spawnattr_destroy(&attributes);
    if (actions_ready) posix_spawn_file_actions_destroy(&actions);
    for (size_t index = allocated; index < used; index++) free(env[index]);
    free(env);
    free(argv);
    if (!error) {
        error = add_deadline(pid, timeout_ms);
        if (error) {
            kill(-pid, SIGKILL);
            while (waitpid(pid, NULL, 0) < 0 && errno == EINTR) {}
        }
    }
    return error ? -error : pid;
}

int32_t nanosync_cli_job_kill(int32_t pid) {
    if (pid <= 0) return -EINVAL;
    if (kill(-pid, SIGKILL) && errno != ESRCH) return -errno;
    return 0;
}

int32_t nanosync_cli_job_reap(int32_t pid, int32_t wait) {
    if (pid <= 0) return -EINVAL;
    siginfo_t info = {0};
    int observed;
    do { observed = waitid(P_PID, pid, &info, WEXITED | WNOWAIT | (wait ? 0 : WNOHANG)); }
    while (observed < 0 && errno == EINTR);
    if (observed < 0) return -errno;
    if (!info.si_pid) return 0;
    // Join the deadline watcher before reaping, so it can never kill a reused PID.
    int expired = finish_deadline(pid);
    // Retain the leader's PID until remaining group members have been stopped.
    int killed = nanosync_cli_job_kill(pid);
    if (killed) return killed;
    int status;
    pid_t result;
    do { result = waitpid(pid, &status, 0); } while (result < 0 && errno == EINTR);
    if (result < 0) return -errno;
    if (!result) return 0;
    int encoded = WIFEXITED(status) ? WEXITSTATUS(status) + 1 : 257 + WTERMSIG(status);
    return encoded + (expired ? 512 : 0);
}

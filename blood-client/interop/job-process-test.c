#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>

int32_t nanosync_cli_job_start(const char *, const char *, const char *, const char *,
    const char *, uint64_t, int32_t, uint64_t);
int32_t nanosync_cli_job_kill(int32_t);
int32_t nanosync_cli_job_reap(int32_t, int32_t);
void nanosync_cli_expire_job_for_test(int32_t);

static void check_group(const char *executable_path, uint64_t timeout_ms, int expire) {
    int pipefd[2];
    assert(!pipe(pipefd));
    int saved = dup(1);
    assert(saved >= 0 && dup2(pipefd[1], 1) == 1);
    close(pipefd[1]);

    char arguments[4096];
    size_t executable = strlen(executable_path) + 1;
    assert(executable + sizeof("--hold-group") <= sizeof(arguments));
    memcpy(arguments, executable_path, executable);
    memcpy(arguments + executable, "--hold-group", sizeof("--hold-group"));
    int32_t pid = nanosync_cli_job_start("/tmp", "benign", "manual", "", arguments,
        executable + sizeof("--hold-group"), 0, timeout_ms);
    assert(dup2(saved, 1) == 1);
    close(saved);
    assert(pid > 0);

    char ready[14];
    size_t used = 0;
    while (used < sizeof(ready)) {
        ssize_t count = read(pipefd[0], ready + used, sizeof(ready) - used);
        assert(count > 0);
        used += count;
    }
    assert(!memcmp(ready, "fixture-ready\n", sizeof(ready)));
    assert(nanosync_cli_job_reap(pid, 0) == 0);
    if (expire) nanosync_cli_expire_job_for_test(pid);
    else assert(!nanosync_cli_job_kill(pid));
    assert(nanosync_cli_job_reap(pid, 1) == 257 + 9 + (expire ? 512 : 0));
    char extra;
    assert(read(pipefd[0], &extra, 1) == 0);
    close(pipefd[0]);
}

int main(int argc, char **argv) {
    assert(argc == 2);
    check_group(argv[1], 0, 0);
    check_group(argv[1], 2147483647, 0);
    check_group(argv[1], 2147483647, 1);
    return 0;
}

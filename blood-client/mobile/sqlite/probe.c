#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/file.h>
#include <sys/stat.h>
#include <unistd.h>

#include "proof.h"

#ifdef __APPLE__
#include <errno.h>
#include <netinet/in.h>
#include <sys/socket.h>

static int network_denied(void) {
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return errno == EPERM || errno == EACCES;
    // Verify sandbox inheritance without listening or connecting anywhere.
    struct sockaddr_in loopback = { .sin_family = AF_INET, .sin_addr = { htonl(INADDR_LOOPBACK) } };
    int blocked = bind(fd, (const struct sockaddr *)&loopback, sizeof(loopback)) < 0 &&
                  (errno == EPERM || errno == EACCES);
    close(fd);
    return blocked;
}
#endif

int main(int argc, char **argv) {
    if (argc != 3 || (strcmp(argv[1], "write") && strcmp(argv[1], "reopen"))) return 2;
    int writing = !strcmp(argv[1], "write");
#ifdef __APPLE__
    if (!network_denied()) {
        fputs("simulator probe did not inherit the network sandbox\n", stderr);
        return 1;
    }
#endif
    umask(077);
    if (chdir(argv[2]) != 0) {
        perror("private probe directory");
        return 1;
    }
#ifdef JOURNAL
    int lock = open("replica.lock", O_NOFOLLOW | O_CREAT | O_RDWR, 0600);
    if (lock < 0 || flock(lock, LOCK_EX | LOCK_NB) != 0) {
        perror("private replica lock");
        return 1;
    }
#else
    if (writing) {
        int created = open("typed.sqlite", O_CREAT | O_EXCL | O_RDWR, 0600);
        if (created < 0 || close(created) != 0 || symlink("typed.sqlite", "linked.sqlite") != 0) {
            perror("create typed SQLite fixtures");
            return 1;
        }
    }
#endif
    nanosync_sqlite_blood_thread_enter();
#ifdef JOURNAL
    unsigned result = journal_proof(writing ? 1 : 2);
    const char *scope = "replica";
#else
    unsigned result = sqlite_proof(writing ? 1 : 2);
    const char *scope = "typed";
#endif
    unsigned trap = nanosync_sqlite_blood_last_trap_code();
    int version = sqlite_proof_version();
    nanosync_sqlite_blood_thread_leave();
    if (result || trap) {
        fprintf(stderr, "%s %s failed: check=%u trap=%u\n", scope, argv[1], result, trap);
        return 1;
    }
    printf("Shared SQLite %s %s passed (sqlite %d.%d.%d, pid %ld)\n", scope, argv[1],
           version / 1000000, version / 1000 % 1000, version % 1000, (long)getpid());
    return 0;
}

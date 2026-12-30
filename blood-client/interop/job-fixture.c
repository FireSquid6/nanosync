#define _POSIX_C_SOURCE 200809L
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>

int main(int argc, char **argv) {
    if (argc == 3 && !strcmp(argv[1], "--client-dir")) {
        const char *socket_path = getenv("NANOSYNC_TEST_LAUNCH_SOCKET");
        const char *cli = getenv("NANOSYNC_CLI_PATH");
        const char *directory = getenv("NANOSYNC_CLIENT_DIRECTORY");
        struct sockaddr_un address = { .sun_family = AF_UNIX };
        if (!socket_path || !cli || !directory || strlen(socket_path) >= sizeof(address.sun_path)) return 2;
        strcpy(address.sun_path, socket_path);
        int fd = socket(AF_UNIX, SOCK_STREAM, 0);
        if (fd < 0 || connect(fd, (struct sockaddr *)&address, sizeof(address))) return 2;
        if (dprintf(fd, "%s\n%s\n%s\n", cli, directory, argv[2]) < 0) return 2;
        close(fd);
        return 0;
    }
    if (argc == 3 && !strcmp(argv[1], "--hold-pipe")) {
        if (mkfifo(argv[2], 0600)) return 2;
        int fd = open(argv[2], O_RDWR | O_NOFOLLOW);
        if (fd < 0) return 2;
        if (write(1, "fixture-pipe-ready\n", 19) != 19) return 2;
        char value;
        int released = read(fd, &value, 1) == 1 && value == 'x';
        if (close(fd)) return 2;
        return released ? 0 : 2;
    }
    if (argc != 2) return 2;
    if (!strcmp(argv[1], "--hold-group")) {
        int ready[2];
        if (pipe(ready)) return 2;
        pid_t child = fork();
        if (child < 0) return 2;
        if (!child) {
            close(ready[0]);
            if (write(ready[1], "x", 1) != 1) return 2;
            close(ready[1]);
            for (;;) pause();
        }
        close(ready[1]);
        char value;
        if (read(ready[0], &value, 1) != 1) return 2;
        close(ready[0]);
        if (write(1, "fixture-ready\n", 14) != 14) return 2;
        for (;;) pause();
    }
    int fd = open(argv[1], O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW, 0600);
    if (fd < 0) return 2;
    const char *name = getenv("NANOSYNC_JOB");
    const char *event = getenv("NANOSYNC_EVENT");
    const char *path = getenv("NANOSYNC_PATH");
    if (!name || !event || !path) return 2;
    if (dprintf(fd, "%s:%s:%s", name, event, path) < 0 || fsync(fd) || close(fd)) return 2;
    return 0;
}

#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <unistd.h>

int nanosync_control_private(int directory) {
    return fchmodat(directory, "control.sock", 0600, AT_SYMLINK_NOFOLLOW) == 0 ? 0 : errno;
}

int nanosync_control_peer(int fd) {
    struct ucred peer;
    socklen_t length = sizeof(peer);
    if (getsockopt(fd, SOL_SOCKET, SO_PEERCRED, &peer, &length) < 0) return errno;
    return length == sizeof(peer) && peer.uid == geteuid() ? 0 : EACCES;
}

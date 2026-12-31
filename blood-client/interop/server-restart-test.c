#include "../server-storage/transport.c"
#include "../server-storage/assets.c"
#include <assert.h>

static int time_wait(uint16_t server_port, uint16_t client_port) {
    FILE *table = fopen("/proc/net/tcp", "r");
    assert(table);
    char line[512];
    int found = 0;
    while (fgets(line, sizeof(line), table)) {
        unsigned local_address, local_port, remote_address, remote_port, state;
        if (sscanf(line, "%*d: %X:%X %X:%X %X", &local_address, &local_port,
                   &remote_address, &remote_port, &state) != 5) continue;
        if (local_address == inet_addr("127.0.0.1") && local_port == server_port &&
            remote_address == local_address && remote_port == client_port && state == 6) found++;
    }
    assert(!ferror(table) && !fclose(table));
    return found;
}

int main(int argc, char **argv) {
    if (argc == 3 && !strcmp(argv[1], "--probe")) {
        char *end;
        long port = strtol(argv[2], &end, 10);
        assert(!*end && port > 0 && port <= UINT16_MAX);
        int64_t packed = nanosync_server_listen((uint16_t)port);
        if (packed == -EADDRINUSE) { puts("BIND_ERRNO_EADDRINUSE"); return 0; }
        assert(packed >= 0);
        assert(!close((int)(packed >> 16)));
        puts("BIND_OK");
        return 0;
    }
    int blocked = argc == 2 && !strcmp(argv[1], "--expect-blocked");
    assert(argc == 1 || blocked);
    // Fixed ports belong exclusively to the enclosing network namespace.
    const uint16_t port = 7341;
    int64_t packed = nanosync_server_listen(port);
    assert(packed >= 0);
    int listener = (int)(packed >> 16);
    int reuse = -1;
    socklen_t size = sizeof(reuse);
    assert(!getsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &reuse, &size));
    assert(reuse == !blocked);
    assert(nanosync_server_listen(port) == -EADDRINUSE);
    puts("ACTIVE_LISTENER_EADDRINUSE_PASS");

    int client = socket(AF_INET, SOCK_STREAM | SOCK_CLOEXEC, 0);
    assert(client >= 0);
    struct sockaddr_in address = { .sin_family = AF_INET, .sin_port = htons(port),
                                   .sin_addr.s_addr = inet_addr("127.0.0.1") };
    assert(!connect(client, (struct sockaddr *)&address, sizeof(address)));
    socklen_t length = sizeof(address);
    assert(!getsockname(client, (struct sockaddr *)&address, &length));
    uint16_t client_port = ntohs(address.sin_port);
    int server = nanosync_server_accept(listener);
    assert(server >= 0);

    const unsigned char response[] =
        "HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nOK";
    assert(!nanosync_server_reply(server, response, sizeof(response) - 1));
    assert(!shutdown(server, SHUT_WR));

    unsigned char received[sizeof(response)];
    size_t total = 0;
    ssize_t count;
    while ((count = recv(client, received + total, sizeof(received) - total, 0)) > 0)
        total += (size_t)count;
    assert(count == 0 && total == sizeof(response) - 1);
    assert(!memcmp(response, received, total));

    assert(!shutdown(client, SHUT_WR));
    assert(recv(server, received, sizeof(received), 0) == 0);
    assert(!close(server) && !close(client) && !close(listener));

    assert(time_wait(port, client_port) == 1);
    puts("OWNED_SERVER_TUPLE_TIME_WAIT_PASS");

    packed = nanosync_server_listen(port);
    if (blocked) {
        assert(packed == -EADDRINUSE);
        puts("RESTART_ERRNO_EADDRINUSE_PASS");
    } else {
        assert(packed >= 0);
        assert(!close((int)(packed >> 16)));
        puts("SAME_PORT_RESTART_PASS");
    }
    return 0;
}

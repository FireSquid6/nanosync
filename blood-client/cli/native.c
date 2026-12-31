#define _POSIX_C_SOURCE 200809L
#include <errno.h>
#include <fcntl.h>
#include <llhttp.h>
#include <poll.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

static volatile sig_atomic_t interrupted;
static struct sigaction previous_int, previous_term;
// Only the standalone entry opts in; helpers and lifecycle handlers keep their policy.
static int standalone_prompts, prompt_terminated;
void nanosync_cli_standalone_prompts(void) { standalone_prompts = 1; }
int32_t nanosync_cli_prompt_terminated(void) { return prompt_terminated; }
void nanosync_cli_terminate_prompt(void) {
    struct sigaction action = { .sa_handler = SIG_DFL };
    sigset_t signal;
    if (sigemptyset(&action.sa_mask) || sigaction(SIGTERM, &action, NULL) ||
        sigemptyset(&signal) || sigaddset(&signal, SIGTERM) ||
        sigprocmask(SIG_UNBLOCK, &signal, NULL)) _exit(2);
    raise(SIGTERM);
    _exit(2); // Never masquerade as a signal death if delivery fails.
}

static void interrupt_command(int signal) { interrupted = signal; }
int32_t nanosync_cli_interrupted(void) { return interrupted; }
int32_t nanosync_cli_signals(void) {
    struct sigaction action = { .sa_handler = interrupt_command };
    interrupted = 0;
    standalone_prompts = prompt_terminated = 0;
    if (sigemptyset(&action.sa_mask) || sigaction(SIGINT, &action, &previous_int)) return errno;
    if (sigaction(SIGTERM, &action, &previous_term)) {
        int error = errno;
        sigaction(SIGINT, &previous_int, NULL);
        return error;
    }
    return 0;
}
void nanosync_cli_finish(void) {
    standalone_prompts = prompt_terminated = 0;
    sigaction(SIGINT, &previous_int, NULL);
    sigaction(SIGTERM, &previous_term, NULL);
}
int32_t nanosync_cli_interactive(int32_t output) { return isatty(0) && isatty(output); }
int32_t nanosync_cli_executable(const char *path) { return access(path, X_OK) == 0; }
int32_t nanosync_cli_hostname(char *output, uint64_t capacity) {
    if (gethostname(output, capacity)) return -errno;
    size_t length = strnlen(output, capacity);
    return length == capacity ? -ENAMETOOLONG : (int32_t)length;
}

static int64_t monotonic_ms(void) {
    struct timespec now;
    if (clock_gettime(CLOCK_MONOTONIC, &now)) return -1;
    return (int64_t)now.tv_sec * 1000 + now.tv_nsec / 1000000;
}
static int wait_fd(int fd, short events, int64_t deadline) {
    for (;;) {
        if (interrupted) return EINTR;
        int64_t now = monotonic_ms();
        if (now < 0) return errno;
        if (now >= deadline) return ETIMEDOUT;
        int64_t remaining = deadline - now;
        int timeout = remaining > INT32_MAX ? INT32_MAX : (int)remaining;
        struct pollfd event = { .fd = fd, .events = events };
        int ready = poll(&event, 1, timeout);
        if (ready < 0 && errno == EINTR) continue;
        if (ready < 0) return errno;
        if (ready > 0) return 0;
    }
}

#define REPLY_LIMIT 1000000
struct rpc {
    int fd;
    int complete;
    int invalid;
    int64_t deadline;
    size_t written, consumed, total;
    llhttp_t parser;
    llhttp_settings_t settings;
    char body[REPLY_LIMIT];
};
static int response_headers(llhttp_t *parser) {
    return llhttp_get_status_code(parser) == 200 && !llhttp_get_upgrade(parser) ? 0 : HPE_USER;
}
static int response_body(llhttp_t *parser, const char *bytes, size_t length) {
    struct rpc *rpc = parser->data;
    if (length > REPLY_LIMIT - rpc->total || length > REPLY_LIMIT - rpc->written) return HPE_USER;
    memcpy(rpc->body + rpc->written, bytes, length);
    rpc->written += length;
    rpc->total += length;
    return 0;
}
static int response_end(llhttp_t *parser) {
    struct rpc *rpc = parser->data;
    rpc->complete = 1;
    return HPE_PAUSED;
}
void nanosync_cli_rpc_close(int64_t handle) {
    struct rpc *rpc = (struct rpc *)(intptr_t)handle;
    if (!rpc) return;
    close(rpc->fd);
    // RPC replies are redacted, but clear the buffer before releasing it anyway.
    volatile unsigned char *bytes = (volatile unsigned char *)rpc;
    for (size_t index = 0; index < sizeof(*rpc); index++) bytes[index] = 0;
    free(rpc);
}
int64_t nanosync_cli_rpc_open(const char *path, const char *body, uint64_t length, uint64_t timeout) {
    if (strlen(path) >= sizeof(((struct sockaddr_un *)0)->sun_path) || length > 32768) return -EINVAL;
    struct rpc *rpc = calloc(1, sizeof(*rpc));
    if (!rpc) return -ENOMEM;
    rpc->fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
    int error = rpc->fd < 0 ? errno : 0;
    int64_t now = monotonic_ms();
    if (now < 0) error = errno;
    rpc->deadline = now + (int64_t)timeout;
    struct sockaddr_un address = { .sun_family = AF_UNIX };
    memcpy(address.sun_path, path, strlen(path) + 1);
    if (!error && connect(rpc->fd, (struct sockaddr *)&address, sizeof(address))) error = errno;
    char header[256];
    int count = snprintf(header, sizeof(header),
        "POST /rpc HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\n"
        "Content-Length: %llu\r\nConnection: close\r\n\r\n", (unsigned long long)length);
    const char *parts[] = { header, body };
    size_t sizes[] = { (size_t)count, length };
    for (size_t part = 0; !error && part < 2; part++) {
        size_t sent = 0;
        while (!error && sent < sizes[part]) {
            error = wait_fd(rpc->fd, POLLOUT, rpc->deadline);
            if (error) break;
            ssize_t size = send(rpc->fd, parts[part] + sent, sizes[part] - sent, MSG_NOSIGNAL);
            if (size < 0 && (errno == EINTR || errno == EAGAIN)) continue;
            if (size <= 0) { error = size < 0 ? errno : EPIPE; break; }
            sent += size;
        }
    }
    if (error) { nanosync_cli_rpc_close((int64_t)(intptr_t)rpc); return -error; }
    llhttp_settings_init(&rpc->settings);
    rpc->settings.on_headers_complete = response_headers;
    rpc->settings.on_body = response_body;
    rpc->settings.on_message_complete = response_end;
    llhttp_init(&rpc->parser, HTTP_RESPONSE, &rpc->settings);
    rpc->parser.data = rpc;
    return (int64_t)(intptr_t)rpc;
}
int32_t nanosync_cli_rpc_line(int64_t handle, char *output, uint64_t capacity) {
    struct rpc *rpc = (struct rpc *)(intptr_t)handle;
    for (;;) {
        if (interrupted) return -EINTR;
        if (rpc->invalid) return -EPROTO;
        for (size_t index = rpc->consumed; index < rpc->written; index++) {
            if (rpc->body[index] != '\n') continue;
            size_t size = index - rpc->consumed;
            if (!size || size > capacity) return -EMSGSIZE;
            memcpy(output, rpc->body + rpc->consumed, size);
            rpc->consumed = index + 1;
            return (int32_t)size;
        }
        if (rpc->complete) return rpc->consumed == rpc->written ? 0 : -EPROTO;
        if (rpc->consumed) {
            memmove(rpc->body, rpc->body + rpc->consumed, rpc->written - rpc->consumed);
            rpc->written -= rpc->consumed;
            rpc->consumed = 0;
        }
        int error = wait_fd(rpc->fd, POLLIN, rpc->deadline);
        if (error) return -error;
        char input[4096];
        ssize_t size = recv(rpc->fd, input, sizeof(input), 0);
        if (size < 0 && (errno == EINTR || errno == EAGAIN)) continue;
        if (size < 0) return -errno;
        llhttp_errno_t parsed = size ? llhttp_execute(&rpc->parser, input, size)
                                     : llhttp_finish(&rpc->parser);
        if (parsed != HPE_OK && parsed != HPE_PAUSED) rpc->invalid = 1;
        if (size && parsed == HPE_PAUSED && llhttp_get_error_pos(&rpc->parser) != input + size) {
            rpc->invalid = 1;
        }
        if (!size && !rpc->complete) return -EPROTO;
    }
}

int32_t nanosync_cli_prompt(int32_t output, int32_t secret, const char *title, uint64_t title_size,
                            char *buffer, uint64_t capacity) {
    if (standalone_prompts) prompt_terminated = 0;
    if (!isatty(0) || !isatty(output)) return -ENOTTY;
    struct termios saved, hidden;
    int status;
    do {
        status = tcgetattr(0, &saved);
    } while (standalone_prompts && interrupted == SIGTERM && status && errno == EINTR);
    if (status) return -errno;
    hidden = saved;
    if (secret) hidden.c_lflag &= ~(ECHO | ECHONL);
    if (secret) {
        do {
            status = tcsetattr(0, TCSAFLUSH, &hidden);
        } while (standalone_prompts && interrupted == SIGTERM && status && errno == EINTR);
        if (status) return -errno;
    }
    size_t size = 0;
    int error = 0;
    int terminated = 0;
    while (title_size) {
        if (standalone_prompts && interrupted == SIGTERM) {
            terminated = 1;
            error = EINTR;
            break;
        }
        ssize_t count = write(output, title, title_size);
        if (count < 0 && errno == EINTR && !interrupted) continue;
        if (count <= 0) {
            error = count < 0 ? errno : EIO;
            terminated = standalone_prompts && error == EINTR && interrupted == SIGTERM;
            break;
        }
        title += count;
        title_size -= count;
    }
    while (!error) {
        if (interrupted) {
            terminated = standalone_prompts && interrupted == SIGTERM;
            error = EINTR;
            break;
        }
        char byte;
        ssize_t count = read(0, &byte, 1);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) { error = count < 0 ? errno : EINTR; break; }
        if (byte == '\n') break;
        if (size == capacity) { error = EMSGSIZE; break; }
        buffer[size++] = byte;
    }
    if (secret) {
        int restored;
        do {
            restored = tcsetattr(0, TCSAFLUSH, &saved);
        } while (terminated && restored && errno == EINTR);
        if (restored) {
            terminated = 0;
            if (!error) error = errno;
        }
        if (!terminated) (void)write(output, "\n", 1);
    }
    // Latch the prompt's captured source only after restoration, never a later signal.
    if (terminated) prompt_terminated = 1;
    return error ? -error : (int32_t)size;
}

static int selection_write(int output, const char *text, size_t size) {
    while (size) {
        if (interrupted) return EINTR;
        ssize_t count = write(output, text, size);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) return count < 0 ? errno : EIO;
        text += count;
        size -= count;
    }
    return 0;
}

static int selection_draw(int output, const char *labels, size_t size, int selected,
                          const char *number, size_t digits, int invalid) {
    size_t start = 0;
    for (int index = 0; index < selected; index++) {
        while (start < size && labels[start++] != '\n') {}
    }
    size_t end = start;
    while (end < size && labels[end] != '\n') end++;
    char prefix[64];
    int length = snprintf(prefix, sizeof(prefix), "\r\033[2K> %d) ", selected + 1);
    int error = selection_write(output, prefix, (size_t)length);
    if (!error) error = selection_write(output, labels + start, end - start);
    if (!error && (digits || invalid)) {
        error = selection_write(output, " | number: ", 11);
        if (!error) error = selection_write(output, number, digits);
        if (!error && invalid) error = selection_write(output, " (invalid)", 10);
    }
    return error;
}

int32_t nanosync_cli_choose(int32_t output, const char *title, uint64_t title_size,
                            const char *labels, uint64_t labels_size) {
    if (standalone_prompts) prompt_terminated = 0;
    if (!isatty(0) || !isatty(output)) return -ENOTTY;
    int choices = 0;
    for (uint64_t index = 0; index < labels_size; index++) {
        if (labels[index] == '\n') {
            if (choices == INT32_MAX) return -EOVERFLOW;
            choices++;
        }
    }
    if (!choices || labels[labels_size - 1] != '\n') return -EINVAL;
    struct termios saved, selection;
    int status;
    do { status = tcgetattr(0, &saved); } while (status && errno == EINTR);
    if (status) return -errno;
    selection = saved;
    selection.c_lflag &= ~(ICANON | ECHO | ECHONL);
    // Keep ISIG: Ctrl-C uses the existing handler, not a synthetic key event.
    selection.c_cc[VMIN] = 1;
    selection.c_cc[VTIME] = 0;
    do { status = tcsetattr(0, TCSANOW, &selection); } while (status && errno == EINTR);
    if (status) return -errno;
    int selected = 0, escape = 0, invalid = 0, terminated = 0;
    char number[32] = {0};
    size_t digits = 0;
    int error = selection_write(output, title, title_size);
    if (!error) error = selection_draw(output, labels, labels_size, selected, number, digits, invalid);
    if (error == EINTR) terminated = standalone_prompts && interrupted == SIGTERM;
    while (!error) {
        if (interrupted) {
            terminated = standalone_prompts && interrupted == SIGTERM;
            error = EINTR;
            break;
        }
        unsigned char byte;
        ssize_t count = read(0, &byte, 1);
        if (count < 0 && errno == EINTR) continue;
        if (count <= 0) { error = count < 0 ? errno : EINTR; break; }
        // shortcut: ordinary CSI/SS3 Up/Down only; no filtering or full terminal key grammar.
        if (escape) {
            if (escape == 1 && (byte == '[' || byte == 'O')) { escape = 2; continue; }
            if (escape == 2 && (byte == 'A' || byte == 'B')) {
                selected = byte == 'A' ? (selected ? selected - 1 : choices - 1)
                                       : (selected + 1 == choices ? 0 : selected + 1);
                digits = 0;
                invalid = 0;
            } else { invalid = 1; }
            escape = 0;
        } else if (byte == 27) { escape = 1; continue;
        } else if (byte == 4) { error = EINTR; break;
        } else if (byte == '\n' || byte == '\r') {
            if (!digits && !invalid) break;
            number[digits] = 0;
            char *end;
            errno = 0;
            unsigned long value = strtoul(number, &end, 10);
            while (*end == ' ' || *end == '\t') end++;
            if (!invalid && !errno && end != number && !*end && value && value <= (unsigned)choices) {
                selected = (int)value - 1;
                break;
            }
            digits = 0;
            invalid = 0;
            error = selection_write(output, "\nChoose one of the listed numbers.\n", 35);
            if (error) {
                if (error == EINTR) terminated = standalone_prompts && interrupted == SIGTERM;
                break;
            }
        } else if (byte == 127 || byte == 8) {
            if (digits) digits--;
            if (!digits) invalid = 0;
        } else if ((byte >= '0' && byte <= '9') || byte == ' ' || byte == '\t') {
            if (digits < sizeof(number) - 1) number[digits++] = (char)byte;
            else invalid = 1;
        } else { invalid = 1; }
        error = selection_draw(output, labels, labels_size, selected, number, digits, invalid);
        if (error == EINTR) terminated = standalone_prompts && interrupted == SIGTERM;
    }
    if (!error) {
        error = selection_write(output, "\n", 1);
        if (error == EINTR) terminated = standalone_prompts && interrupted == SIGTERM;
    }
    // Always retry interrupted restoration, including Ctrl-C and non-standalone callers.
    do { status = tcsetattr(0, TCSAFLUSH, &saved); } while (status && errno == EINTR);
    if (status) { terminated = 0; error = errno; }
    if (terminated) prompt_terminated = 1;
    return error ? -error : selected;
}

static int32_t read_secret(const char *path, char *buffer, uint64_t capacity, int durable) {
    int fd = open(path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK);
    if (fd < 0) return -errno;
    struct stat before, after, named;
    int error = 0;
    if (fstat(fd, &before)) error = errno;
    if (!error && (!S_ISREG(before.st_mode) || (before.st_mode & 0777) != 0600 ||
        before.st_uid != geteuid() || before.st_nlink != 1 || before.st_size < 0 ||
        (uint64_t)before.st_size > capacity)) error = EACCES;
    size_t size = 0;
    while (!error && size < capacity) {
        ssize_t count = read(fd, buffer + size, capacity - size);
        if (count < 0 && errno == EINTR) continue;
        if (count < 0) { error = errno; break; }
        if (!count) break;
        size += count;
    }
    if (!error && durable) {
        if (fsync(fd)) error = errno;
        char *parent = strdup(path);
        if (!parent) error = ENOMEM;
        if (parent) {
            char *slash = strrchr(parent, '/');
            if (!slash) error = EINVAL;
            else {
                if (slash == parent) slash[1] = 0; else *slash = 0;
                int directory = open(parent, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_DIRECTORY);
                if (directory < 0) error = errno;
                else { if (fsync(directory)) error = errno; close(directory); }
            }
            free(parent);
        }
    }
    if (!error && (fstat(fd, &after) || lstat(path, &named))) error = errno;
    if (!error && (before.st_dev != after.st_dev || before.st_ino != after.st_ino ||
        before.st_mode != after.st_mode || before.st_uid != after.st_uid || after.st_nlink != 1 ||
        before.st_size != after.st_size || (uint64_t)after.st_size != size ||
        before.st_mtim.tv_sec != after.st_mtim.tv_sec || before.st_mtim.tv_nsec != after.st_mtim.tv_nsec ||
        after.st_dev != named.st_dev || after.st_ino != named.st_ino)) error = EACCES;
    close(fd);
    return error ? -error : (int32_t)size;
}
int32_t nanosync_cli_secret(const char *path, char *buffer, uint64_t capacity) {
    return read_secret(path, buffer, capacity, 0);
}
int32_t nanosync_cli_secret_sync(const char *path, char *buffer, uint64_t capacity) {
    return read_secret(path, buffer, capacity, 1);
}

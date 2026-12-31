// Deterministic prompt-source checks; no terminal, secrets, sleeps or child processes.
#define _POSIX_C_SOURCE 200809L
#include <unistd.h>
#include <termios.h>

static int fixture_isatty(int fd);
static int fixture_tcgetattr(int fd, struct termios *value);
static int fixture_tcsetattr(int fd, int action, const struct termios *value);
static ssize_t fixture_read(int fd, void *bytes, size_t size);
static ssize_t fixture_write(int fd, const void *bytes, size_t size);

#define isatty fixture_isatty
#define tcgetattr fixture_tcgetattr
#define tcsetattr fixture_tcsetattr
#define read fixture_read
#define write fixture_write
#include "../cli/native.c"
#include <assert.h>

static enum { PENDING, LABEL, INPUT, END, BAD_INPUT, KEYS } phase;
static const char *keys;
static char rendered[4096];
static size_t rendered_size;
static int restore_signal, restore_error, retry_restore, newline_count, restore_count, label_count;
static int pending_signal = SIGTERM;
static tcflag_t terminal_flags;

int fixture_isatty(int fd) { (void)fd; return 1; }
int fixture_tcgetattr(int fd, struct termios *value) {
    (void)fd;
    memset(value, 0, sizeof(*value));
    value->c_lflag = terminal_flags;
    return 0;
}
int fixture_tcsetattr(int fd, int action, const struct termios *value) {
    (void)fd;
    assert(action == TCSAFLUSH || action == TCSANOW);
    if (value->c_lflag & ECHO) {
        restore_count++;
        if (restore_signal) interrupt_command(restore_signal);
        if (restore_error || (retry_restore && restore_count == 1)) {
            errno = restore_error ? restore_error : EINTR;
            return -1;
        }
    }
    terminal_flags = value->c_lflag;
    return 0;
}
ssize_t fixture_write(int fd, const void *bytes, size_t size) {
    (void)fd;
    assert(rendered_size + size < sizeof(rendered));
    memcpy(rendered + rendered_size, bytes, size);
    rendered_size += size;
    rendered[rendered_size] = 0;
    if (size == 1 && *(const char *)bytes == '\n') newline_count++;
    else {
        label_count++;
        if (phase == LABEL) { interrupt_command(SIGTERM); errno = EINTR; return -1; }
    }
    return (ssize_t)size;
}
ssize_t fixture_read(int fd, void *bytes, size_t size) {
    (void)fd;
    assert(size == 1);
    if (phase == KEYS) {
        assert(!(terminal_flags & (ICANON | ECHO | ECHONL)));
        assert(*keys);
        *(char *)bytes = *keys++;
        return 1;
    }
    if (phase == END) return 0;
    if (phase == BAD_INPUT) { errno = EIO; return -1; }
    assert(phase == INPUT);
    interrupt_command(SIGTERM);
    errno = EINTR;
    return -1;
}

static void check(int standalone, int secret, int expected_source) {
    standalone_prompts = prompt_terminated = interrupted = 0;
    newline_count = restore_count = label_count = 0;
    rendered_size = 0;
    terminal_flags = ECHO | ECHONL | ICANON;
    if (standalone) {
        nanosync_cli_standalone_prompts();
        prompt_terminated = 1; // Each call must replace, not inherit, an earlier source.
    }
    if (phase == PENDING) interrupt_command(pending_signal);
    char buffer[8] = {0};
    int status = nanosync_cli_prompt(1, secret, "Label: ", 7, buffer, sizeof(buffer));
    assert(status == (phase == BAD_INPUT ? -EIO : -EINTR));
    if (nanosync_cli_prompt_terminated() != expected_source) {
        fprintf(stderr, "source mismatch: phase=%d standalone=%d secret=%d "
                        "restore_signal=%d restore_error=%d\n",
                phase, standalone, secret, restore_signal, restore_error);
        assert(0);
    }
    assert(newline_count == (secret && !expected_source));
    if (!restore_error) assert(terminal_flags == (ECHO | ECHONL | ICANON));
}

static void check_selection(int expected, int expected_source) {
    interrupted = prompt_terminated = 0;
    standalone_prompts = 1;
    rendered_size = 0;
    restore_count = 0;
    terminal_flags = ECHO | ECHONL | ICANON | ISIG;
    if (phase == PENDING) interrupt_command(pending_signal);
    int result = nanosync_cli_choose(2, "Select\n", 7, "alpha\nbeta\n", 11);
    assert(result == expected);
    assert(prompt_terminated == expected_source);
    if (!restore_error) assert(terminal_flags == (ECHO | ECHONL | ICANON | ISIG));
    assert(restore_count >= 1);
}

int main(void) {
    for (int secret = 0; secret <= 1; secret++) {
        for (phase = PENDING; phase <= INPUT; phase++) {
            check(0, secret, 0); // Generic helper remains exit-130/error policy.
            check(1, secret, 1);
        }
        phase = PENDING;
        pending_signal = SIGINT;
        check(1, secret, 0);
        assert(label_count == 1); // Pending Ctrl-C must keep its existing label path.
        pending_signal = SIGTERM;
        phase = END;
        check(1, secret, 0);
        phase = BAD_INPUT;
        check(1, secret, 0);
    }
    phase = INPUT;
    restore_signal = SIGINT; // A later signal must not replace the captured source.
    retry_restore = 1;
    check(1, 1, 1);
    assert(restore_count == 2);
    retry_restore = 0;
    restore_signal = SIGTERM; // EOF/error must not become SIGTERM during restoration.
    phase = END;
    check(1, 1, 0);
    phase = BAD_INPUT;
    check(1, 1, 0);
    phase = INPUT;
    restore_error = EIO; // Failed restoration cannot authorize re-raise.
    check(1, 1, 0);
    restore_error = restore_signal = 0;
    for (phase = PENDING; phase <= BAD_INPUT; phase++) {
        check_selection(phase == BAD_INPUT ? -EIO : -EINTR, phase <= INPUT);
    }
    phase = PENDING;
    pending_signal = SIGINT;
    check_selection(-EINTR, 0);
    retry_restore = 1;
    phase = INPUT;
    check_selection(-EINTR, 1);
    assert(restore_count == 2);
    retry_restore = 0;
    restore_signal = SIGINT;
    check_selection(-EINTR, 1); // Captured SIGTERM survives a later Ctrl-C during restoration.
    restore_signal = SIGTERM;
    phase = END;
    check_selection(-EINTR, 0);
    phase = INPUT;
    restore_error = EIO;
    check_selection(-EIO, 0);
    restore_signal = restore_error = 0;
    phase = KEYS;
    keys = "\033[B\033[A\033[B\n";
    check_selection(1, 0);
    assert(strstr(rendered, "> 2) beta"));
    keys = "\033OA\n"; // SS3 Up wraps from the first item.
    check_selection(1, 0);
    keys = "\n";
    check_selection(0, 0);
    keys = "0\n2\1771\n";
    check_selection(0, 0);
    assert(strstr(rendered, "Choose one of the listed numbers."));
    keys = "9999999999999999999999999999999999999\n2\n";
    check_selection(1, 0);
    keys = "\004";
    check_selection(-EINTR, 0);
    assert(nanosync_cli_signals() == 0);
    assert(!standalone_prompts && !nanosync_cli_prompt_terminated());
    interrupt_command(SIGTERM);
    assert(nanosync_cli_interrupted() == SIGTERM && !nanosync_cli_prompt_terminated());
    nanosync_cli_finish();
    puts("PASS: text/secret source guards and live selector keys, bounds, EOF/error, signal/restoration guards");
    return 0;
}

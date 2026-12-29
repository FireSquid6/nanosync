#include "mobile.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static const char ios_event[] = "{\"app\":\"nanosync\",\"action\":\"ios\",\"value\":\"synthetic-value\"}";
static const char status_event[] = "{\"app\":\"nanosync\",\"action\":\"sync-status\"}";
static const char back_event[] = "{\"app\":\"nanosync\",\"action\":\"back\"}";
static const char demo_event[] = "{\"app\":\"sync\"}";

enum { packet_prefix = 4, ios_length = 3, capacity = 4096 };

static uint64_t dispatch(const char *event, const char *state, uint8_t *out, size_t cap) {
    uint64_t size = mobile_dispatch((const uint8_t *)event, strlen(event),
                                    (const uint8_t *)state, strlen(state), out, cap);
    assert(blood_last_trap_code() == 0);
    return size;
}

int main(void) {
    uint8_t out[capacity] = {0};
    const uint8_t ios_prefix[] = {ios_length, 0, 0, 0, 'i', 'o', 's'};
    const uint8_t overview_prefix[packet_prefix] = {0};
    const char *title = "iOS adapter not connected";

    uint8_t short_buffer[] = {'*'};
    uint64_t required = dispatch(ios_event, "", short_buffer, sizeof short_buffer);
    assert(required > sizeof ios_prefix && required < sizeof out && short_buffer[0] == '*');
    assert(dispatch(ios_event, "", out, required) == required);
    assert(memcmp(out, ios_prefix, sizeof ios_prefix) == 0);
    const char *frame = (const char *)out + sizeof ios_prefix;
    assert(strstr(frame, title) && strstr(frame, "\"persist\":false"));
    assert(strstr(frame, "\"effects\":[]") && !strstr(frame, "synthetic-value"));

    memset(out, 0, sizeof out);
    uint64_t size = dispatch(back_event, "ios", out, sizeof out - 1);
    assert(size > packet_prefix && memcmp(out, overview_prefix, packet_prefix) == 0);
    assert(strstr((const char *)out + packet_prefix, "Nanosync mobile platform preview"));
    assert(dispatch(demo_event, "", short_buffer, sizeof short_buffer) == 0);
    assert(short_buffer[0] == '*');

    memset(out, 0, sizeof out);
    const char status_prefix[] = "\x0b\0\0\0sync-status";
    size = dispatch(status_event, "", out, sizeof out - 1);
    assert(size >= sizeof status_prefix && memcmp(out, status_prefix, sizeof status_prefix - 1) == 0);
    const char *status = (const char *)out + sizeof status_prefix - 1;
    assert(strstr(status, "No local sync result available."));
    assert(strstr(status, "Last successful sync: Not recorded."));
    assert(strstr(status, "\"effects\":[]") && strstr(status, "\"persist\":false"));

    memset(out, 0, sizeof out);
    size = mobile_step((const uint8_t *)ios_event, strlen(ios_event), out, sizeof out - 1);
    assert(blood_last_trap_code() == 0 && size > 0 && size < sizeof out);
    assert(strstr((const char *)out, title) && strstr((const char *)out, "\"state\":\"ios\""));
    blood_thread_leave();
    puts("PASS: Nanosync C ABI retry, iOS and sync status routes, Back, demo rejection and mobile_step");
}

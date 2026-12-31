#include <stdio.h>

#include "proof.h"

int main(void) {
    nanosync_unicode_blood_thread_enter();
    unsigned result = nanosync_unicode_proof();
    unsigned trap = nanosync_unicode_blood_last_trap_code();
    nanosync_unicode_blood_thread_leave();
    if (result || trap) {
        fprintf(stderr, "Unicode proof failed: check=%u trap=%u\n", result, trap);
        return 1;
    }
    puts("Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)");
    return 0;
}

#include "recovery.h"
#include "recovery_internal.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

#define BYTES(literal) (literal), sizeof(literal) - 1

// Existing synthetic TypeScript fixture from sync/recovery_tests.blood.
static const uint8_t display[] =
    "777p3-7h37l-47r57-w6x2p-h4xr6-dx653-pm5pv-ot2hh-43s6j-y7c4h-qawzq-rbtq";
static const uint8_t wrong_key[] =
    "aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq";
static const uint8_t vault[] = "123e4567-e89b-42d3-a456-426614174000";
static const uint8_t wrong_vault[] = "123e4567-e89b-42d3-a456-426614174001";
static const uint8_t wrap[] =
    "{\"version\":1,\"algorithm\":\"A256GCM\",\"nonce\":\"yRnEDNy-l9nACQKd\","
    "\"ciphertext\":\"dLPafARM9I_CJS4MS0cWofcl07YC_5xHREyOHs8o2cLLFrvGmYRCbgtvkXc20M6q\"}";

enum { CANARY = 0xA5, KEY_SIZE = NANOSYNC_RECOVERY_MASTER_SIZE };

// Model a late trap with authenticated plaintext already in the shim's scratch.
int32_t recovery_stage_with_trap(const uint8_t *key, size_t key_len,
                                 const uint8_t *wire, size_t wire_len,
                                 const uint8_t *uuid, size_t uuid_len,
                                 uint8_t *scratch, size_t scratch_len) {
    int32_t result = nanosync_mobile_recovery_stage(key, key_len, wire, wire_len,
                                                  uuid, uuid_len, scratch, scratch_len);
    assert(nanosync_recovery_blood_last_trap_code() == 0);
    assert(result == NANOSYNC_RECOVERY_UNLOCKED);
    assert(nanosync_mobile_recovery_stage(NULL, key_len, wire, wire_len,
                                       uuid, uuid_len, scratch, scratch_len) == 0);
    return result;
}

int32_t recovery_unlock_trap_check(const uint8_t *, size_t, const uint8_t *, size_t,
                                  const uint8_t *, size_t, uint8_t *, size_t);

static void unchanged(const uint8_t *bytes, size_t len) {
    for (size_t index = 0; index < len; ++index) {
        assert(bytes[index] == CANARY);
    }
}

static void rejected(const uint8_t *key, size_t key_len, const uint8_t *wire, size_t wire_len,
                     const uint8_t *uuid, size_t uuid_len, size_t output_len) {
    uint8_t output[KEY_SIZE + 2];
    memset(output, CANARY, sizeof output);
    assert(nanosync_ios_recovery_unlock(key, key_len, wire, wire_len, uuid, uuid_len,
                                        output + 1, output_len) == NANOSYNC_RECOVERY_REJECTED);
    unchanged(output, sizeof output);
}

static void overlap_checks(void) {
    uint8_t key[sizeof display];
    uint8_t wire[sizeof wrap];
    uint8_t uuid[sizeof vault];
    memcpy(key, display, sizeof key);
    memcpy(wire, wrap, sizeof wire);
    memcpy(uuid, vault, sizeof uuid);
    assert(nanosync_ios_recovery_unlock(BYTES(key), BYTES(wrap), BYTES(vault), key + 1, KEY_SIZE) == 0);
    assert(nanosync_ios_recovery_unlock(BYTES(display), BYTES(wire), BYTES(vault), wire + 1, KEY_SIZE) == 0);
    assert(nanosync_ios_recovery_unlock(BYTES(display), BYTES(wrap), BYTES(uuid), uuid + 1, KEY_SIZE) == 0);
    assert(memcmp(key, display, sizeof key) == 0);
    assert(memcmp(wire, wrap, sizeof wire) == 0);
    assert(memcmp(uuid, vault, sizeof uuid) == 0);
}

int main(void) {
    uint8_t output[KEY_SIZE + 2];
    memset(output, CANARY, sizeof output);
    assert(recovery_unlock_trap_check(BYTES(display), BYTES(wrap), BYTES(vault), output + 1,
                                       KEY_SIZE) == NANOSYNC_RECOVERY_TRAPPED);
    unchanged(output, sizeof output);

    assert(nanosync_ios_recovery_unlock(BYTES(display), BYTES(wrap), BYTES(vault), output + 1,
                                        KEY_SIZE) == NANOSYNC_RECOVERY_UNLOCKED);
    for (size_t index = 0; index < KEY_SIZE; ++index) {
        assert(output[index + 1] == index);
    }
    unchanged(output, 1);
    unchanged(output + 1 + KEY_SIZE, 1);
    memset_s(output, sizeof output, 0, sizeof output);

    rejected(BYTES(wrong_key), BYTES(wrap), BYTES(vault), KEY_SIZE);
    rejected(BYTES(display), BYTES(wrap), BYTES(wrong_vault), KEY_SIZE);
    rejected(BYTES(display), BYTES(wrap), (const uint8_t *)"123E4567-e89b-42d3-a456-426614174000",
             NANOSYNC_RECOVERY_VAULT_SIZE, KEY_SIZE);
    rejected(BYTES(display), BYTES(wrap), vault, sizeof vault, KEY_SIZE);
    rejected(BYTES(display), (const uint8_t *)"{broken", sizeof "{broken" - 1, BYTES(vault), KEY_SIZE);
    rejected(BYTES(display), wrap, sizeof wrap, BYTES(vault), KEY_SIZE);
    rejected(BYTES(display), wrap, NANOSYNC_RECOVERY_WRAP_LIMIT + 1, BYTES(vault), KEY_SIZE);
    rejected(NULL, NANOSYNC_RECOVERY_DISPLAY_SIZE, BYTES(wrap), BYTES(vault), KEY_SIZE);
    rejected(display, sizeof display, BYTES(wrap), BYTES(vault), KEY_SIZE);
    rejected(BYTES(display), BYTES(wrap), BYTES(vault), KEY_SIZE - 1);
    rejected(BYTES(display), BYTES(wrap), BYTES(vault), KEY_SIZE + 1);
    assert(nanosync_ios_recovery_unlock(BYTES(display), BYTES(wrap), BYTES(vault), NULL, KEY_SIZE) == 0);

    uint8_t invalid_display[sizeof display];
    memcpy(invalid_display, display, sizeof invalid_display);
    invalid_display[0] = 'a';
    rejected(BYTES(invalid_display), BYTES(wrap), BYTES(vault), KEY_SIZE);
    invalid_display[0] = 0xFF;
    rejected(BYTES(invalid_display), BYTES(wrap), BYTES(vault), KEY_SIZE);

    uint8_t bad_wrap[sizeof wrap];
    memcpy(bad_wrap, wrap, sizeof bad_wrap);
    char *ciphertext_end = strrchr((char *)bad_wrap, '"');
    ciphertext_end[-1] = 'r';
    rejected(BYTES(display), BYTES(bad_wrap), BYTES(vault), KEY_SIZE);
    memcpy(bad_wrap, wrap, sizeof bad_wrap);
    bad_wrap[sizeof "{\"version\":" - 1] = '2';
    rejected(BYTES(display), BYTES(bad_wrap), BYTES(vault), KEY_SIZE);
    bad_wrap[0] = 0xFF;
    rejected(BYTES(display), BYTES(bad_wrap), BYTES(vault), KEY_SIZE);

    overlap_checks();
    puts("PASS: legacy CryptoKit + Blood recovery, wrong key/vault, bad checksum/tag, "
         "malformed ABI and trap isolation");
    return 0;
}

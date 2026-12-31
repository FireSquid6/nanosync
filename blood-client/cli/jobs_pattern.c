#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <libregexp.h>

#define PATTERN_BYTES 4096
#define BYTECODE_BYTES 65536
#define INPUT_UNITS 65536
#define HEAP_BYTES (1024 * 1024)
#define ALLOC_BYTES (4 * HEAP_BYTES)
#define STACK_BYTES 65536
#define COMPILE_CHECKS 4096
#define MATCH_POLLS 1

struct regexp_budget {
    size_t live;
    size_t allocated;
    uintptr_t stack;
    unsigned checks;
    unsigned polls;
};

union allocation {
    max_align_t alignment;
    size_t size;
};

void *lre_realloc(void *opaque, void *pointer, size_t size) {
    struct regexp_budget *budget = opaque;
    union allocation *block = pointer ? (union allocation *)pointer - 1 : NULL;
    size_t previous = block ? block->size : 0;
    if (!size) {
        budget->live -= previous;
        free(block);
        return NULL;
    }
    if (size > HEAP_BYTES - (budget->live - previous) ||
        size > ALLOC_BYTES - budget->allocated) return NULL;
    block = realloc(block, sizeof(*block) + size);
    if (!block) return NULL;
    block->size = size;
    budget->live = budget->live - previous + size;
    budget->allocated += size;
    return block + 1;
}

bool lre_check_stack_overflow(void *opaque, size_t alloca_size) {
    struct regexp_budget *budget = opaque;
    char marker;
    uintptr_t current = (uintptr_t)&marker;
    size_t distance = current > budget->stack ? current - budget->stack : budget->stack - current;
    if (++budget->checks > COMPILE_CHECKS || distance > STACK_BYTES) return true;
    return alloca_size > STACK_BYTES - distance;
}

int lre_check_timeout(void *opaque) {
    struct regexp_budget *budget = opaque;
    if (!budget->polls) return 1;
    --budget->polls;
    return 0;
}

const uint64_t *lre_hash_key(void *opaque) {
    /* Unicode-set string classes are unreachable: compilation always uses flags=0. */
    (void)opaque;
    abort();
}

int nanosync_cli_pattern_compile(const uint16_t *source, size_t length,
                                 uint8_t *output, size_t capacity) {
    if (length > PATTERN_BYTES || capacity < BYTECODE_BYTES) return -1;
    struct regexp_budget budget = {0};
    budget.stack = (uintptr_t)&budget;
    /* libregexp expects CESU-8 source in non-Unicode mode, not scalar UTF-8. */
    char terminated[3 * PATTERN_BYTES + 1];
    size_t bytes = 0;
    for (size_t index = 0; index < length; ++index) {
        uint16_t unit = source[index];
        if (unit < 0x80) {
            terminated[bytes++] = (char)unit;
        } else if (unit < 0x800) {
            terminated[bytes++] = (char)(0xc0 | (unit >> 6));
            terminated[bytes++] = (char)(0x80 | (unit & 0x3f));
        } else {
            terminated[bytes++] = (char)(0xe0 | (unit >> 12));
            terminated[bytes++] = (char)(0x80 | ((unit >> 6) & 0x3f));
            terminated[bytes++] = (char)(0x80 | (unit & 0x3f));
        }
    }
    terminated[bytes] = 0;
    char error[128];
    int count = 0;
    uint8_t *bytecode = lre_compile(&count, error, sizeof(error), terminated, bytes, 0, &budget);
    if (!bytecode) return -1;
    int result = -1;
    if (count > 0 && count <= BYTECODE_BYTES && lre_check_bytecode(bytecode, count) == 0) {
        memcpy(output, bytecode, (size_t)count);
        result = count;
    }
    lre_realloc(&budget, bytecode, 0);
    return result;
}

int nanosync_cli_pattern_match(const uint8_t *bytecode, size_t length,
                               const uint16_t *input, size_t units, uint32_t polls) {
    if (!length || length > BYTECODE_BYTES || units > INPUT_UNITS || polls > MATCH_POLLS) return -1;
    if (lre_check_bytecode(bytecode, (int)length) != 0) return -1;
    struct regexp_budget budget = {0};
    budget.stack = (uintptr_t)&budget;
    budget.polls = polls;
    int count = lre_get_alloc_count(bytecode);
    if (count <= 0 || count > BYTECODE_BYTES) return -1;
    uint8_t **captures = lre_realloc(&budget, NULL, (size_t)count * sizeof(*captures));
    if (!captures) return -1;
    /* A non-null empty buffer keeps the engine's pointer arithmetic defined. */
    uint16_t empty = 0;
    int result = lre_exec(captures, bytecode, (const uint8_t *)(units ? input : &empty),
                          0, (int)units, 1, &budget);
    lre_realloc(&budget, captures, 0);
    return result;
}

#include <assert.h>
#include "../cli/jobs_pattern.c"

static void allocation_budgets(void) {
    struct regexp_budget budget = {0};
    uint8_t *memory = lre_realloc(&budget, NULL, 16);
    assert(memory && budget.live == 16);
    memory[0] = 42;
    assert(lre_realloc(&budget, memory, HEAP_BYTES + 1) == NULL);
    assert(memory[0] == 42 && budget.live == 16);
    budget.allocated = ALLOC_BYTES;
    assert(lre_realloc(&budget, memory, 32) == NULL);
    assert(memory[0] == 42 && budget.live == 16);
    lre_realloc(&budget, memory, 0);
    assert(budget.live == 0);
}

static void stack_and_work_budgets(void) {
    struct regexp_budget budget = {0};
    budget.stack = (uintptr_t)&budget;
    assert(!lre_check_stack_overflow(&budget, 0));
    assert(lre_check_stack_overflow(&budget, STACK_BYTES + 1));
    budget.checks = COMPILE_CHECKS;
    assert(lre_check_stack_overflow(&budget, 0));
    budget.polls = 1;
    assert(!lre_check_timeout(&budget));
    assert(lre_check_timeout(&budget));
}

static void boundary_validation(void) {
    uint8_t output[BYTECODE_BYTES];
    uint16_t source[] = {'^', 'a', '$'};
    int length = nanosync_cli_pattern_compile(source, 3, output, sizeof(output));
    assert(length > 0);
    uint16_t path[] = {'a'};
    assert(nanosync_cli_pattern_match(output, (size_t)length, path, 1, MATCH_POLLS) == 1);
    assert(nanosync_cli_pattern_match(output, (size_t)length, path, 1, MATCH_POLLS + 1) < 0);
    assert(nanosync_cli_pattern_match(output, (size_t)length, path, INPUT_UNITS + 1, MATCH_POLLS) < 0);
    assert(nanosync_cli_pattern_match(output, 0, path, 1, MATCH_POLLS) < 0);
    assert(nanosync_cli_pattern_compile(source, PATTERN_BYTES + 1, output, sizeof(output)) < 0);
    assert(nanosync_cli_pattern_compile(source, 3, output, 0) < 0);
    memset(output, 0xff, sizeof(output));
    assert(nanosync_cli_pattern_match(output, sizeof(output), path, 1, MATCH_POLLS) < 0);
}

int main(void) {
    allocation_budgets();
    stack_and_work_budgets();
    boundary_validation();
    return 0;
}

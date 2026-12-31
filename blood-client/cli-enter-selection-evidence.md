# CLI Enter-to-select-first handoff

Base: clean `e0fbc63`; no commits, dependency changes or checklist gate closures.

- Shared `cli/prompts.blood::choose` returns the first value only for an exactly empty response after displaying the list and reading the prompt. Whitespace/nonempty numeric parsing, bounds, empty-list/noninteractive guards, confirmations and native EOF handling are unchanged.
- Reviewed callers: client server/vault selection, job server selection, server owner item selection and public prompt fixture; legacy Inquirer `select` defaults to the first item. No caller bypass or implicit one-item selection added.
- Updated `interop/cli-tty.py`'s explicit Enter-reprompt expectation. Extended existing `cli-offline.py --server-selection` fixture with first-item Enter cases, retaining all explicit second-choice and exact-name refusal cases. Failure output is discarded to avoid printing captured secret-bearing streams.

## Focused evidence

The coordinator verified the ELF digest and independently reran only the focused paired PTY fixture with pinned Python/Bun, network/PID namespaces and private `/tmp`; all 12 refusals matched with empty stderr. Removed the owned build and verification scratch.

One optimized offline generic `nanosync_cli.main` build passed using pinned Blood **0.0.23**, locked `nix develop --offline path:.`, separate compiler DB and copied package cache. Build sandbox: read-only host, isolated network/PID, private `/tmp`, writable private output only. Runtime: locked shell, `bwrap --unshare-all --die-with-parent --new-session --ro-bind / / --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev`, HOME/CWD `/tmp`; ordinary installed CLI versus pinned Bun **1.4.2** through `interop/cli-offline.py "$OUT/nanosync" "$BUN" --server-selection`.

ELF SHA-256: `94b733738905d8381ca495731e5b3c0a972229a97eaa9c785f7724e271cec3cb`.

Single paired PTY run passed **12 deletion refusals**: each implementation selects first via Enter in human/JSON modes; explicit second remains arrow-down/Enter (Bun) or `2` (native), with empty/`No` exact-name refusals in both modes. Every refusal exits 2, identifies the intended vault and preserves all server file bytes. Fixture checks password/recovery absence from transcripts; no secrets emitted. Temporary server/HOME/XDG/prefix removed and children reaped; no listener or actual deletion. Runtime sandbox exposes host paths read-only, not a minimal closure-only filesystem.

Python AST and `git diff --check` passed. Offline codehygiene 0.5.0 inspected touched Python files; existing matrix findings are not a clean repository hygiene claim (0.8.0 available; not installed).

## Remaining gaps (not closed)

- [ ] Numbered/canonical input presentation remains unlike Inquirer's cursor UI; no arrow/decorations parity claim.
- [ ] Updated `cli-tty.py` not executed; no daemon-backed client/job selection rerun.
- [ ] Nonempty invalid/whitespace, empty-list, noninteractive, EOF, confirmation and interruption behavior retained by unchanged paths, not rerun in this focused slice.
- [ ] No broad suites, standalone Blood check/lint/test, repeated verification, cross-platform, portable ABI or release qualification.

Coordinator owns integration. No commits, pushes, goals or agents created.

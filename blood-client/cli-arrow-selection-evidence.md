# Bounded real CLI arrow selection — t41 handoff

Base: clean `3ed68e5`. No agents, goals, commits, pushes, dependencies or pins changed. CLI-only slice; checklist order and pre-mobile integration order retained. No parity gate closes.

## Design / scope

Shared `cli/prompts.blood::choose` retains its noninteractive/empty-list guards, sanitized numbered list and first-item default. One native operation owns the entire live selection: ICANON/ECHO/ECHONL off, ISIG retained, VMIN=1/VTIME=0. Ordinary CSI/SS3 Up/Down wrap and immediately redraw `> N) selected name` on the presentation stream; Enter accepts. This is actual noncanonical input, not canonical-buffer interpretation after Enter. Numeric entry remains (bounded 31-byte buffer, backspace, bounds/overflow refusal and retry); arrows clear numeric entry. Ctrl-D refuses with the existing interruption policy. Unsupported keys are not filtering/search.

Native cleanup restores the saved termios with interrupted-restoration retries on success, EOF, input/output errors and cancellation. Standalone prompt SIGTERM is latched only from the captured prompt operation and only after successful restoration, preserving existing re-raise safeguards; Ctrl-C retains exit 130. Text/hidden prompt implementation and exact-name confirmation are untouched. Labels are sanitized in Blood; FFI declaration and symbol allowlist are the only interface additions. Callers reviewed: client server/vault, job server and server-owner item selection plus public prompt fixture; no caller bypass added.

Presentation remains a numbered list plus a live status row, **not full Inquirer styling, filtering, pagination or key grammar**. Long labels can wrap; no resize/full-screen rendering claim. No new terminal/UI dependency.

## Focused verification

Owned OUT: `/tmp/ns-cli-arrows.zaTtXA` (inactive ELF, scripts, safe logs/digests retained for t41). Pinned Blood **0.0.23**, Bun **1.4.2**, locked `blood-client` Nix shell. Fresh private compiler DB and copied package cache; private HOME/XDG/TMPDIR. Build and runtime both network/PID isolated, read-only host root, private `/tmp`; build only OUT writable, runtime OUT read-only. Host paths remain visible read-only, not a minimal closure-only filesystem.

One optimized generic ordinary CLI build passed. ELF SHA-256:

`ac2ee3b1f8ce1b043f4593daaedabad555eb08515185a785a863696420ca2462`

- Deterministic existing `interop/cli-prompt-native.c` extended: text/secret source checks retained; live selector default, CSI/SS3 arrows/wrap, numeric retry/backspace/overflow, EOF/read error, pending/label/read SIGTERM, SIGINT, interrupted restoration, late signal and failed-restoration source guards passed with `clang -Wall -Wextra -Werror -O2 ... -lllhttp`.
- Existing `cli/server_tests.blood`: **4 executed, 4 passed**, no cached/skipped/refused. `blood check cli` passed. Scoped lint passed with one advice: retained public `choose` failure row includes now-unused `std.Malformed`; no clean-lint claim.
- One existing paired `cli-offline.py --server-selection` run: **12 exact-name deletion refusals**. Both Bun and native select first with Enter, and select second via Down/Up/Down/Enter in human/JSON modes. Every arrow step requires the **selected-row pointer plus name** before sending the next key, especially before Enter; an unselected list name cannot satisfy the barrier. All exit 2, target the intended vault and preserve server file bytes.
- Same run: **six native cancellation/EOF cases** (real Ctrl-C, SIGTERM, Ctrl-D × human/JSON), after a positively observed live Down selection; full saved termios equality, expected 130/signal-death status, empty redirected streams and no exact-name prompt. **Two native numeric invalid/retry/second-item exact-name refusals** passed. Full termios equality is also checked after every paired selection/refusal. Final vault list/file hashes unchanged.
- Password/recovery absence checked before reporting transcripts; fixture failure output discarded. Runtime stderr **0 bytes**; no listener or actual deletion. Owned fixture server/recovery/HOME/XDG/prefix removed, children reaped.
- Python AST and `git diff --check` passed. Offline codehygiene reviewed touched C/Python ranges; compact parser/layout/test-matrix findings retained rather than restructuring the bounded verified change. No repository-wide hygiene claim. Installed codehygiene 0.5.0 reported 0.8.0 available; not upgraded.

Exact outer commands (from checkout root; `build.sh` retained in OUT):

```sh
NIX=/nix/var/nix/profiles/default/bin/nix
OUT=/tmp/ns-cli-arrows.zaTtXA
# Initial setup: mode-0700 OUT/home and OUT/tmp; copied ~/.cache/blood/v1/pkgs to OUT/pkg-cache.
"$NIX" develop --offline --no-write-lock-file path:./blood-client --command \
  /usr/bin/bwrap --unshare-all --die-with-parent --new-session --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" --setenv OUT "$OUT" \
  bash "$OUT/build.sh"
"$NIX" develop --offline --no-write-lock-file path:./blood-client --command \
  /usr/bin/bwrap --unshare-all --die-with-parent --new-session --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --ro-bind "$OUT" "$OUT" --chdir /tmp \
  --setenv HOME /tmp --setenv TMPDIR /tmp python3 \
  "$PWD/blood-client/interop/cli-offline.py" "$OUT/nanosync" \
  /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --server-selection
```

## Deliberately not checked / remaining risks

No broad repeated suites, daemon-backed client/job run, standalone prompt-probe build, cross-platform/release qualification, arbitrary escape sequences, suspend/resume, resize/long-label visual layout or full Inquirer parity. `cli-tty.py` markers updated but that daemon-backed fixture was not executed. Noninteractive/empty-list guards and hidden input remain unchanged; no new claim that every secret workflow was rerun. Existing prompt EOF parity gap stays open. Terminal restoration syscall failure remains an operational error, never authorizes SIGTERM re-raise.

Removed owned compiler DB, copied cache, private build HOME/TMPDIR and raw runtime transcript after extracting safe summary. The coordinator independently verified the ELF digest and ran the paired selection fixture once on the retained binary under private bwrap net/PID/tmp with pinned Python and Bun. The invocation passed with empty stderr and all 12 paired refusals. No independent rebuild or broader rerun; owned OUT and wrapper scratch removed.

# Bounded server-admin report progress slice

## Base and scope

Started clean at `c090f664c2ee8ae6f7299369bf12a68764f8fcef`, already equal to
local `origin/blood-rewrite`; no merge/rebase/fetch was needed or performed.
Read the actual `fe20891:packages/cli/src/main.ts` admin loop (lines 185–191),
`server.ts:localAdminReport`, `output.ts:CliOutput.progress`, and current
`cli/server.blood`, `cli/output.blood` and report dispatch/storage code.
The protected `packages` oracle and `bun.lock` remain byte-identical to `fe20891`.

Only production change: `progress("Preparing server report…", input.machine)?`
immediately before `owner_call(directory, action)` in the shared server-admin
branch. Uses the existing helper, including its I/O error propagation, JSON
suppression and capable-TTY suppression. No spinner, helper, validation, report
body, local operation, runtime/storage/API, server milestone, native code,
default, dependency, pin or installer change. All five validated admin report
names reach that branch; runtime verification deliberately exercises only
`storage` and `diagnostics`, not scan or extra report commands.

Added only opt-in `interop/cli-offline.py --server-reports`, reusing its installed
prefix, private HOME/XDG, ordinary-command runner, PTY helper and scratch cleanup.
No default harness branch was changed. No agents, goals, staging, commit or push.
Independent verification by t41 remains outstanding.

## Offline verification

Private OUT: `/tmp/ns-cli-admin-report.Lf7JUS` (0700). Retained inactive ELF,
`build.sh`, `verify.sh`, sanitized `reports.log`, gate/hygiene/ABI/cleanup logs.
Pinned Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**; Bun **1.4.2**;
locked `blood-client` Nix shell. Private copied package cache/store/HOME/XDG,
`BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0`. No fetch or install.

Exact outer invocations from checkout root (OUT exported):

```sh
OUT=/tmp/ns-cli-admin-report.Lf7JUS
export OUT
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --tmpfs /tmp \
  --bind "$OUT" "$OUT" --setenv OUT "$OUT" bash "$OUT/build.sh"
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" \
  bash "$OUT/verify.sh"
```

Build script exports private HOME/all XDG/TMPDIR and copied package cache, then
runs from `blood-client` (each output retained in its named log):

```sh
BLOOD=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
"$BLOOD" --db "$OUT/store" test cli/server_tests.blood
"$BLOOD" --db "$OUT/store" check cli
"$BLOOD" --db "$OUT/store" lint cli
"$BLOOD" --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Results: **4 passed**, 0 failed/skipped/refused; check passed; **0 lint findings**;
ordinary build passed. Final runtime command in `verify.sh`:

```sh
/usr/bin/env -i TMPDIR="$OUT/tmp" HOME=/absent PATH=/absent TERM=dumb TZ=UTC \
  /usr/bin/python3 blood-client/interop/cli-offline.py "$OUT/nanosync" \
  /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun --server-reports
```

Each implementation runs ordinary `server init --server-dir <owned-directory>
--non-interactive --password-file <synthetic-input> --json` for fixture setup.
Directories/input are 0700/0600. Empty `objects` is created during fixture setup.
No recovery material or stored credentials were read/printed; only a known
synthetic input was written. The test then runs, separately for Bun and native:

```text
server admin storage --server-dir <owned-directory> --non-interactive
server admin storage --server-dir <owned-directory> --non-interactive --json
server admin diagnostics --server-dir <owned-directory> --non-interactive
server admin diagnostics --server-dir <owned-directory> --non-interactive --json
```

**8 ordinary report invocations passed**, all exit 0 and empty stderr:
- Human stdout: exactly one `Preparing server report…\n` prefix, followed by the
  exact principal body; no other progress/ANSI output.
- JSON stdout: exactly the compact success envelope and final newline, no progress.
- Principal bodies **match exactly**, without normalization: storage has all six
  counters zero; diagnostics has those same storage counters, four zero retention
  counters, and GC potential/eligible/pending zero with `graceMs:86400000`.
  No out-of-scope report-body difference was found or changed on these fixtures.
- **2 additional native capable-TTY** human runs (`TERM=xterm-256color`) produce
  only the same principal bodies with PTY CRLF, no progress; stderr empty.

App runtime was network-disabled with private PID namespace, read-only host
filesystem and only OUT writable. No listener/server-run, enrollment, scan,
services or real user state. Subprocess timeouts are hang guards, not timing
assertions; no sleeps/retries. In-memory Python syntax compilation passed.
Offline codehygiene JSON passed with **no touched-line findings** after wrapping
two long lines; unrelated existing harness findings were not refactored.

## ABI and teardown

ELF SHA-256: `f146e187be9e9ed1a3c86cf1ad4d162baa13d5bdb5ba14bba99c7c6d64b3e1c6`.
Bun SHA-256: `ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
Linux x86_64, Clang **21.1.8**, dynamically linked ELF64 PIE, stripped,
GNU/Linux **3.10.0**. Interpreter:
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
`file`, `readelf -h -l`, `ldd`, `clang --version`, and `sha256sum` evidence retained;
no missing libraries. **Nix-host verification only, not portable ABI certification.**

All children waited; owned server/input/prefix/HOME/XDG scratch removed by the
harness. Final runtime check found no fixture scratch or other direct shell
children; private namespaces exited. Host `/proc/*/exe` inspection found no
executable under this OUT live. Removed only this run's copied package cache,
store, HOME/XDG and tmp; retained inactive ELF, inert scripts and sanitized logs.
`cleanup-runtime.log` and `cleanup.log` record teardown. Historical OUTs untouched.

`git diff --check`, empty index, protected-oracle equality and unchanged runtime,
progress helper, native code, manifest/lock/flake paths all passed. Broader suites,
other reports, nonempty state, legacy spinner animation and other platforms were
not exercised; no claims beyond this bounded presentation slice.

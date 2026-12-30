# CLI populated reports — bounded catalog-only comparison

## Base and scope

Started clean at `e6d00bc9739101f0eed7825499d23a741ab66821`. `git fetch origin`
succeeded; `git merge --ff-only origin/blood-rewrite` reported **Already up to
date**, with HEAD and refreshed origin/blood-rewrite both at that revision.
The checkout's local branch is parity-cli, which has no origin/parity-cli ref;
the initial branch-name-based merge attempt failed without changing HEAD.

Read `interop/cli-offline.py --server-reports`,
`cli-server-report-progress-evidence.md`, and `interop/server-admin.ts`'s
maintenance fixture. Also inspected legacy initialization/local admin handling,
metadata schema/owner initialization, storage directory initialization and
maintenance summaries. The existing browser maintenance fixture uses encrypted
objects and scan; none of those operations were reused here.

Added only `interop/cli-populated-reports.py` and this evidence. A standalone
probe avoids changing shared runner behavior or rerunning its scan/GC matrix.
It follows the existing runner's private installed-prefix, sanitized HOME/XDG,
outside-checkout cwd, DEVNULL stdin, captured streams and timeout pattern.
No runtime/default/dependency/host/server changes.

## Fixture and independent expectations

One mode-0700 fresh temporary root, one legacy-initialized server directory,
one mode-0600 synthetic password input, removed immediately after setup. Only
ordinary legacy `server init --server-dir <owned> --non-interactive
--password-file <input> --json` initializes the owner. Setup output is checked
but not logged; the password is never in argv/environment/logs. No stored
credential, verifier, pepper or recovery contents are inspected by the probe.

Before accessing metadata, guards require at most **32 entries / 4 MiB**, owned
private regular single-link files or directories, no symlinks, and no object
files. `objects/.nanosync-tmp` is precreated empty to match the legacy storage
layout, avoiding a preparatory report and allowing an unchanged-directory check.
Selected baseline counts are checked with SQLite `mode=ro` and `query_only=ON`.

Initialization creates an owner but no vault. Inside one explicit transaction,
a second empty-count check precedes exactly **two fixture-only inserts**, with
foreign keys enabled and `total_changes == 2` required:

- Supporting public vault identity `11111111-1111-4111-8111-111111111111`,
  singleton 1, NULL head, sequence 0.
- One chunk catalog row: object ID `a` repeated 64 times, synthetic checksum
  `b` repeated 64 times, ciphertext_length **4096**, format 1, created_at 0,
  default integrity status **unchecked**.

**Catalog-only. No ciphertext exists, and 4096 is catalog-declared bytes, not
stored/transferred/verified bytes. No transfer, synchronization or scan claim.**
This is a bounded SQL fixture, not a real upload or vault-enrollment workflow.

Independent literal expectations are total=1, unchecked=1, verified/missing/
corrupt=0, ciphertextBytes=4096. Diagnostics contains the identical storage
summary; retention's four counters are zero; GC potential/eligible/pending are
zero and graceMs=86400000. The unchecked row cannot become a verified GC
candidate, independent of wall-clock time. No real-time sleeps or timing assertions.

Selected counts, checked before/after every individual report:

| Table | Empty initialized baseline | Populated before / every after |
| --- | ---: | ---: |
| accounts | 1 | 1 |
| bootstrap_state | 0 | 0 |
| server_state | 0 | 1 |
| object_catalog | 0 | 1 |
| revisions | 0 | 0 |
| revision_objects | 0 | 0 |
| upload_sessions | 0 | 0 |
| gc_candidates | 0 | 0 |
| audit_events | 0 | 0 |

The catalog aggregate `(count, sum(ciphertext_length), unchecked count)` stays
`(1,4096,1)`. Object-directory entries, inode, mode, owner and mtime_ns remain
identical to the pre-insert snapshot; only `objects` and `objects/.nanosync-tmp`
exist, both directories. No object content or private-data read/dump/hash check.
These are selected-state checks, **not a whole-database immutability claim**.

## Exact ordinary-command result

On that **same** populated server, run Bun first, then installed native ELF;
for each, storage human/JSON then diagnostics human/JSON:

```text
server admin storage --server-dir <same-owned-server> --non-interactive
server admin storage --server-dir <same-owned-server> --non-interactive --json
server admin diagnostics --server-dir <same-owned-server> --non-interactive
server admin diagnostics --server-dir <same-owned-server> --non-interactive --json
```

**8/8 passed**, all exit **0**, stderr exactly empty. No runtime difference or
guard failure occurred; neither product nor expectations were adjusted after
execution. Each result is compared against literal expected bytes, not merely
against the other implementation. First mismatch would stop the probe.

Human storage stdout, exactly (including final newline):

```text
Preparing server report…
Storage report
Total: 1
Unchecked: 1
Verified: 0
Missing: 0
Corrupt: 0
Ciphertext bytes: 4096
```

Human diagnostics stdout, exactly (including final newline):

```text
Preparing server report…
Server diagnostics
Storage:
  Total: 1
  Unchecked: 1
  Verified: 0
  Missing: 0
  Corrupt: 0
  Ciphertext bytes: 4096
Retention:
  Selected: 0
  Protected: 0
  Not selected: 0
  Deletable revisions: 0
GC:
  Potential: 0
  Eligible: 0
  Pending: 0
  Grace ms: 86400000
```

JSON stdout is exactly each compact line plus one LF, no progress/ANSI:

```json
{"ok":true,"code":"OK","data":{"total":1,"unchecked":1,"verified":0,"missing":0,"corrupt":0,"ciphertextBytes":4096}}
{"ok":true,"code":"OK","data":{"storage":{"total":1,"unchecked":1,"verified":0,"missing":0,"corrupt":0,"ciphertextBytes":4096},"retention":{"selected":0,"protected":0,"notSelected":0,"deletableRevisions":0},"gc":{"potential":0,"eligible":0,"pending":0,"graceMs":86400000}}}
```

## Pinned offline reproduction and checks

Private OUT: `/tmp/ns-cli-populated-report.zlhqHo` (0700). Retained `build.sh`,
`verify.sh`, `cleanup.sh`, executed probe copy, inactive ELF, sanitized
`reports.log`, build/toolchain/syntax/hygiene/ABI/hash/cleanup logs.
Blood **0.0.23 #304e45c1**, store vintage **#ce5d0f30**, Bun **1.4.2**.
Copied only the existing package cache from
`/home/firesquid/.cache/blood/v1/pkgs` into private OUT; fresh private store,
HOME/all XDG/build TMPDIR, `BLOOD_OFFLINE=1`, `BLOOD_DAEMON=0` and
`BLOOD_PKG_CACHE=$OUT/pkg-cache`. No tool/package fetch or install.

Exact outer commands from checkout root, after preparing OUT and the retained
scripts (their contents supply private environment and log paths):

```sh
export OUT=/tmp/ns-cli-populated-report.zlhqHo
NIX=/nix/var/nix/profiles/default/bin/nix
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --bind "$OUT" "$OUT" --proc /proc --dev /dev --tmpfs /tmp \
  --bind "$OUT" "$OUT" --setenv OUT "$OUT" bash "$OUT/build.sh" \
  > "$OUT/shell.log" 2>&1
"$NIX" develop --offline path:./blood-client --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --ro-bind / / \
  --proc /proc --dev /dev --tmpfs /tmp --bind "$OUT" "$OUT" \
  --setenv OUT "$OUT" bash "$OUT/verify.sh" > "$OUT/verify-shell.log" 2>&1
```

Build script runs from blood-client:

```sh
/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood \
  --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
```

Runtime script uses:

```sh
/usr/bin/env -i TMPDIR="$OUT/runtime-tmp" HOME=/absent PATH=/absent TERM=dumb TZ=UTC \
  /usr/bin/python3 blood-client/interop/cli-populated-reports.py "$OUT/nanosync" \
  /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
```

Network/private PID namespaces, read-only host root, only OUT writable. The
probe copies the ELF to its temporary installed prefix with spaces and invokes
it outside the checkout, without legacy delegation. No listener/service started.
No scan, GC command, repair, private-data export, object read or hash.
Diagnostics merely reports its normal GC summary.

Ordinary build passed. Python syntax passed. Offline codehygiene final JSON:
**no squiggles**. Three line wraps after execution preserve the executed Python
AST exactly (asserted). The coordinator then moved result logging after exact public-output and state checks and reran all eight commands with the same ELF; all passed and cleanup was verified. Codehygiene's
0.5.0→0.8.0 update notice was informational; nothing updated.

Native ELF SHA-256:
`f146e187be9e9ed1a3c86cf1ad4d162baa13d5bdb5ba14bba99c7c6d64b3e1c6`.
Bun SHA-256:
`ac843c714f798f3c89062f96310e256d6afd23c000a5f929344036c8bc7fb39f`.
`file`/`readelf -h -l` record Linux x86-64 dynamically linked stripped PIE,
GNU/Linux 3.10.0, interpreter
`/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
Nix-host verification only, not portable ABI certification.

## Teardown and limits

TemporaryDirectory removed the owned server, synthetic input, installed prefix,
HOME and XDG after the eight commands; subprocess.run waited all children.
Runtime scratch was empty. Cleanup's `/proc/*/exe` readlink check found no
executable under this OUT live. `bash "$OUT/cleanup.sh"` then removed only this
run's copied package cache, store, private HOME/XDG and build/runtime scratch;
inactive artifact/scripts/sanitized logs retained. Historical OUTs untouched.

Final syntax/AST, hygiene, `git diff --check`, empty index and unchanged
packages/bun.lock/CLI runtime/flake paths passed. No broad suite, TTY animation,
other platforms, failure-path exercise, real ciphertext integrity, transfer,
retention/GC execution or whole-database byte-identity assertion. Existing
`--server-reports` is unchanged and was not run.

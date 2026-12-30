# Controlled C writer interruption at publication from 2aae95d

## Scope and exact boundary

Started clean at `2aae95d55ae3704689e7285aaf269fd958a0e93d`; locally recorded `origin/blood-rewrite` matched, and `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. **t41 independently rebuilt the helper and preview and reran the complete staging fixture successfully.** Only this document, existing `interop/server-staging.ts`, and new 37-line `interop/server-staging-writer.c` change. No production source, dependency, pin, default, host/service, public-network or mobile change; no agent, goal, Git staging/commit/push. All broader parity/recovery gates stay open.

Read the existing evidence and fixtures, real `server-storage/disk.c`, Blood storage FFI and serving lifetime, `daemon/ownership.blood`, and legacy `server.ts`, `server-ownership.ts` and `sync-lock.ts`. Ownership belongs to the caller of C disk operations. Blood `serve` acquires the compatible `.sync-owner` before private `serve_owned`; validated metadata/secrets precede staging recovery, then disk open/listener/readiness, and ownership outlasts serving teardown. Legacy likewise acquires before storage initialization and releases after runtime teardown. No lease semantics change.

The helper links **unchanged real `disk.c` as a separate translation unit**, using only `-Wl,--wrap=linkat`. It calls `nanosync_server_disk_open(root)` then `nanosync_server_put(handle, "chunks/interrupted", bytes, length)` with the harmless fixed bytes `owned publication fixture`. Real put creates its random **own-PID-prefixed UUID** stage, fchmods 0600, writes all bytes, fsyncs and closes that file, then calls linkat. The wrapper calls `__real_linkat` first. Only success emits the fixed `ready\n` handshake, then waits on the stdin pipe; it **never returns to the following real stage unlink**. Any pipe release exits as failure. Publication/staging directory fsyncs after stage unlink have not happened: this is not power-loss durability evidence. There is no production hook, manufactured-link substitute or C implementation inclusion in this helper. The older constructed-residue cases remain separate and unchanged.

The parent acquires normal `acquireServerStorage` ownership **before spawning** the single disposable controlled C writer, holds it while inspecting the boundary and killing/reaping that writer, and releases normally through the returned callback only after reaping/draining. The helper's PID namespace is checked against the parent's while alive. A Blood contender must exit 3/no URL under that parent lease; the lease inode/metadata/bytes and both object names remain unchanged. No lease is bypassed, edited, or manually removed. This delegates only the parent's isolated, cooperatively owned disk operation; it does not authorize direct unowned C use.

## Observed assertions and results

- New case first initializes its own private synthetic deployment with normal legacy startup/health/stop, then passes a clean Blood serving control. Staging must be empty and the fixed publication absent before spawning the C writer.
- At readiness, staging contains **exactly one** canonical `<owned-writer-PID>-UUID` entry: effective-UID-owned regular file, mode 0600, nlink 2, exact fixed bytes. Publication is the **same device/inode**, mode, ownership, size and timestamps with the same bytes/nlink. The dedicated writer is live; only signal 0 and then SIGKILL target that owned PID.
- After the ownership-contention preservation check, the fixture sends **SIGKILL only to that writer**, awaits exit **137 / SIGKILL**, drains exactly `ready\n` and empty stderr, and confirms ESRCH. The same stage and publication identities, bytes, mode, nlink 2 and stable metadata remain; the complete staging inventory and parent's lease are unchanged. No fixture unlink makes them recoverable.
- After normal lease release, ordinary Blood `--disposable-existing` serving starts: one URL, HTTP health 200, staging empty **while serving**, publication exact device/inode/bytes/mode 0600/UID/GID retained and **nlink 1**, checked while serving and after stop. SIGTERM stop exits 0 with empty stderr, and its ownership is absent.
- Existing four cases also pass unchanged assertions. Combined fixture: **14 healthy Blood starts, 1 live-stage refusal, 9 ownership refusals, 4 offline occupied-open refusals, 9 healthy legacy starts**. The two existing wait-only helpers exit 0/reap normally; the one new controlled writer exits by the asserted SIGKILL. Every owned child is awaited/drained. Final output includes:

```text
interrupted-publication: real C put/link checkpoint; owned writer killed/reaped; lease normally released; Blood healthy/staging removed; publication inode/bytes/0600/nlink 1 retained
owned state removed; all awaited runtimes and helper children stopped/reaped
```

C warnings-as-errors, existing synthetic native guard executable, strict TypeScript and isolated runtime pass. Blood scoped tests pass **11/11**, including an explicit **native-engine** run, none skipped/refused; preview entry check/scoped lint and fresh preview build pass. Existing legacy restart unit passes **1 test / 4 expectations**. Codehygiene finds no squiggles in either changed fixture after one spacing/line-wrap pass; TypeScript/runtime/unit/hygiene rerun afterward. The fixed helper handshake is also validated before readiness resolves, not just after reaping. Codehygiene 0.5.0 advertises 0.8.0; no update/install. No failed test attempts occurred in this slice.

## Exact commands, fixture/app ABI and cleanup

Repository root. Actual temporary output was `/tmp/ns-server-interruption.1EPv37`; **all of it is removed after inspection**, including logs, ELFs, build store and scratch HOME. Runtime deployments live only in namespace-private `/tmp` and are removed/asserted absent by the fixture. No state, credentials, databases or object dumps are retained. Historical commands below predate the fixture's now-required helper argument; use this invocation for current source.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-interruption.XXXXXX)
export OUT
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
(cd blood-client && nix develop --offline path:. --command bash -c 'command -v blood clang python3; python3 -c "import numpy"; blood --version; clang --version') > "$OUT/tools.log" 2>&1
(cd blood-client && nix develop --offline path:. --command bash -eu -c '
clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c
clang -std=c11 -Wall -Wextra -Werror interop/server-staging-writer.c server-storage/disk.c -Wl,--wrap=linkat -lcrypto -o "$OUT/staging-writer"
clang -std=c11 -Wall -Wextra -Werror interop/server-staging-test.c -lcrypto -o "$OUT/staging-guards"
') > "$OUT/c-build.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood) > "$OUT/blood-test.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test --engine native server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood) > "$OUT/blood-native-test.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/server.blood server-storage/storage.blood server-preview/main.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build-preview.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$OUT/staging-guards" > "$OUT/c-test.log" 2>&1
sandbox /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" "$OUT/staging-writer" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-staging.ts" "$PWD/interop/server-staging-writer.c" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/staging-writer" "$OUT/staging-guards"; readelf -l "$OUT/server-preview"; readelf -l "$OUT/staging-writer"; ldd "$OUT/server-preview"; ldd "$OUT/staging-writer"; sha256sum "$OUT/server-preview" "$OUT/staging-writer" blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --exit-code -- blood-client/server-storage blood-client/daemon packages/cli/src/server-ownership.ts packages/cli/src/sync-lock.ts
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-server-interruption-current
```

All tools are cached pinned offline versions; flake/lock unchanged, no CPU/target override. Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**. Preview and C helper/guards are dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note; preview stripped, C fixtures not stripped. All use `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Helper links glibc **2.44-25** and OpenSSL **3.5.8**; preview additionally links SQLite **3.53.3**, llhttp **9.4.3**, libunistring **1.4.2**, zlib **1.3.2** and glibc libm/dl/pthread. Helper C declarations match real `void *disk_open(const char *)`, `void disk_close(void *)`, and `int32_t put(void *, const char *, const unsigned char *, uint64_t)`; wrapper matches the five-argument libc linkat ABI. No Blood ABI/export/allowlist change. No CLI build/run, installed-service or portable/support-floor certification.

SHA-256: preview `a4f8f85dc814e3ad05071185930e961930534ed6d61a743ac4448a70f7afc66a`; helper `7eb4bf149bec247e0e400d6a867f39a18e5bb389ae4df2f10a55aca09e60eafc`; unchanged `disk.c` `af725baa2fb14fc4ebf428aa80cff64b29f55033ea1c5329ce76503e2a8cfba8`.

The outer timeout is only a safety guard, never a boundary selector or timing assertion. No sleep/polling/wall-clock correctness assertion. Sandboxes clear inherited environment, hide home, mount checkout/host read-only, and isolate network/PIDs/tmp; only owned output is writable outside. Failure cleanup kills/reaps only fixture-owned children; PID-namespace teardown contains guard expiry. No public listener, real deployment or credential access. Same-PID-namespace/private-owned-state/cooperative-exclusive-owner assumptions remain mandatory. This proves only the controlled real native writer's publication-to-stage-unlink process-interruption case and subsequent normal Blood serving recovery. **No HTTP upload interruption, whole-server crash, power loss, cross-namespace/PID-reuse safety, hostile mutation, symlink/race/exploit reproduction, crypto change/analysis or general recovery closure is claimed.**

---

# Startup-only normal PID-prefixed staging extension from c393535

## Scope, authority and supported limits

Started clean at `c393535` (also locally recorded `origin/blood-rewrite`); `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. **Independent parent verification remains pending.** No agents/goals, staging/commit/push, dependencies/defaults/pins, host services/settings, mobile or release changes. This section supersedes the PID-prefixed refusal boundary in the historical evidence below; every broad parity/recovery checkbox stays open.

Read Blood/Ponytail/codehygiene guidance, existing evidence/fixture, native recovery and callers, Blood `serve`/`serve_owned`, `daemon/ownership.blood`, generic/offline `Disk.open`/setup, CLI/preview serving paths, and legacy server/storage ownership. `packages/server-object-storage/src/index.ts` has no diff from `fe20891`: its normal writer names are exactly `${process.pid}-${randomUUID()}`; initialization skips registered in-process active paths, accepts optional decimal PID plus lowercase UUID, checks other PIDs with signal 0, treats only ESRCH as absent (EPERM stays live; other errors propagate), and permits regular private stage link counts 1–2 before unlink/fsync. Blood deliberately does **not** copy legacy's self-PID skip: serving startup has no active Blood writer and self-PID residue must refuse.

The sole production change is in `server-storage/disk.c`, at the already-owned serving-only recovery seam. No FFI/export/caller/order or ownership-rule change. Names now accept the existing lowercase UUID alone or canonical positive decimal PID followed by `-` and that UUID. Decimal accumulation checks the bound **before** multiplication/addition. Zero, signs, whitespace, leading zeroes, overflow and non-UUID suffixes refuse without probing. The checked Linux ABI has signed-int `pid_t`; the upper bound is `INT_MAX` (2147483647), well within JS exact-integer range. A compile-time `pid_t` shape assertion refuses an unsupported shape. No zero/negative/process-group value reaches `kill`.

For a prefixed stage, only `kill(writer, 0) == -1 && errno == ESRCH` permits progress. Live/self/EPERM and every unknown result refuse conservatively. Liveness is checked after descriptor-relative stage validation during inventory, in whole-inventory revalidation, and once more at each consume, after the captured file identity check. No nonzero signal is sent by recovery. All existing descriptor-relative no-follow directory/type/effective-UID/0600/one-or-two-link checks, sorted duplicate device/inode rejection, full batch preflight, captured device/inode/link-count rechecks, `unlinkat` and directory fsync remain. Only staged names are consumed; no published destination is followed or removed. Generic/offline disk opens remain non-destructive occupied-staging refusals. Preflight refusal preserves the whole batch; I/O/revalidation failure during consume can leave partial progress, not rollback.

**Authority limit:** all cooperative writers and recovery must share the same PID namespace and compatible exclusive `.sync-owner` lifetime, on the same private owned deployment. This is an operator precondition, not a namespace identity inferred from the legacy name. Do not use deployment storage shared across PID namespaces, lockless/hostile same-UID writers or concurrent external tree mutation. Legacy names carry no namespace/start-time identity; signal 0 is not proof against PID reuse or a race-free process lease. A currently live reused PID blocks conservatively. No cross-namespace or PID-reuse safety is claimed, and no ownership policy was broadened to compensate. Unknown namespace/ownership must be resolved before using recovery.

## Isolated owned-child evidence

The existing fixture retains regular UUID, normal publication-link, offline occupied-open and legacy owner-exclusion cases. The former arbitrary synthetic PID (`123`) is gone. Only two dedicated helper children supply PID-prefixed names. Helpers report readiness on stdout and wait for stdin EOF; stop closes stdin, awaits exit and drains both streams. Their `/proc/<owned-child>/ns/pid` links are checked against the fixture's namespace while alive. The fixture never probes an arbitrary sourced PID. There are no sleeps, deadlines, exploit/race/lock-bypass reproductions or actual interrupted writers.

| Batch | Offline | Owned Blood startup | Preservation/recovery |
| --- | --- | --- | --- |
| Two UUID single-link stages | Exit 2, preserved | Healthy, stages removed | Published exact inode/bytes/0600/nlink 1 retained |
| UUID publication link plus UUID single-link stage | Exit 2, preserved | Healthy, stages removed | Published inode/bytes/0600 retained, nlink normalized to 1 |
| UUID publication link plus live helper PID-UUID single-link stage | Exit 2, preserved | Exit 2, entire batch preserved | Helper still live by check-0; after EOF stop/reap and confirmed ESRCH, Blood recovers **the same batch**, no fixture unlink |
| UUID publication link plus separately reaped helper PID-UUID single-link stage | Exit 2, preserved | Healthy, stages removed | ESRCH confirmed before startup; published inode/bytes/0600 retained, nlink normalized to 1 |

Every case retains initial live legacy-server exclusion and acquired legacy-storage-lease exclusion (Blood exit 3, no URL, staged identities/bytes untouched). Final legacy and Blood starts are healthy; ownership releases after stop/refusal. Totals: **12 healthy Blood starts, 1 live-residue refusal, 8 ownership refusals, 4 offline refusals, 8 healthy legacy starts**. Health is HTTP 200; healthy Blood stop exits 0 with empty stderr and one URL. Both helpers exit 0 and are reaped; no helper or server remains. Failure cleanup is in `finally`, with owned-child SIGKILL only if helper readiness fails or a preview child remains live. Namespace teardown also contains failure paths. Scratch removal/absence is asserted.

Synthetic C guards add parser acceptance at 1 and INT_MAX and refusal for zero/leading zero/sign/whitespace/overflow/JS-unsafe values and malformed suffixes, **without any PID probes**. Existing mode/type/owner/link-count, sorted identity and captured-metadata guards remain. Runtime self/EPERM/unknown-error probing is deliberately not attempted; their fail-closed branches were source-reviewed.

Final checks: **11 Blood tests passed**, none skipped/refused; scoped Blood check/lint, fresh CLI and preview builds, C warnings-as-errors/guard executable, strict TypeScript and existing legacy restart unit (**1 pass, 4 expectations**) passed. Codehygiene has no findings in touched native lines or either fixture; unrelated existing native findings remain. One naming-only pass changed fixture `stopHelper` to `stopWriter`; runtime/TS/hygiene were rerun. Codehygiene 0.5.0 advertises 0.8.0; no update/install.

Execution correction: the first isolated fixture attempt rejected constructing a `Response` over an already-read helper stdout stream. Both helpers had exited/reaped; namespace teardown discarded its scratch. The fixture now uses one continuous stream drain, then awaits/drains all output before assertions; isolated runtime and TypeScript were rerun successfully, including after the naming-only pass. This was a fixture failure, not a native recovery result.

## Exact commands, ABI and teardown

Repository root; retained nonsecret logs/development ELFs: `/tmp/ns-server-pid.yOuVPg`. No deployment state retained. Cached pinned offline tools only, unchanged flake/lock, no CPU/target override. Commands describe successful gates; runtime/TS/hygiene were repeated after fixture corrections.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-pid.XXXXXX)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff --exit-code fe20891 -- packages/server-object-storage/src/index.ts
(cd blood-client && nix develop --offline path:. --command bash -c 'command -v blood clang python3; python3 -c "import numpy"; blood --version; clang --version') > "$OUT/tools.log" 2>&1
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c) > "$OUT/c-warnings.log" 2>&1
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-staging-test.c -lcrypto -o "$OUT/staging-guards") > "$OUT/c-build.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood) > "$OUT/blood-test.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/server.blood server-storage/storage.blood server-preview/main.blood cli/server.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build-preview.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build-cli.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$OUT/staging-guards" > "$OUT/c-test.log" 2>&1
sandbox "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/interop/server-staging.ts" "$PWD/interop/server-staging-test.c" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync" "$OUT/staging-guards"; readelf -l "$OUT/server-preview"; readelf -l "$OUT/nanosync"; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync" blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/home"
```

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**. CLI/preview are stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Linkage remains glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2 and zlib 1.3.2; CLI additionally uses pinned curl 8.22.0/dependencies (full `abi.txt`). No ABI support-floor/portable/install certification.

SHA-256: preview `a4f8f85dc814e3ad05071185930e961930534ed6d61a743ac4448a70f7afc66a`; CLI `6b216d7e5de4aeca97b104bd9574817e710ac860884697a55231578ff43444bb`; native source `af725baa2fb14fc4ebf428aa80cff64b29f55033ea1c5329ce76503e2a8cfba8`.

Runtime sandboxes clear inherited environment, hide home, mount checkout/host read-only, provide private network/PID namespaces and `/tmp`, and expose only owned build/log output as writable outside. Helpers and all servers share that PID namespace; no host listeners/credentials/real deployments. All normal helper stops are stdin EOF, preview stops use SIGTERM; only owned child failure cleanup may use SIGKILL. All are awaited/drained; owned deployment scratch and build store/HOME are removed. No actual interruption, power loss, cross-namespace/PID-reuse safety test, failure injection, installed CLI/service run, migration or general parity closure is claimed. Parent independently verifies.

---

# Historical startup-only legacy publication-link extension from 3fb4fc0

## Current boundary and evidence

Started clean at `3fb4fc08085f60637feb38c0b50b3fa2fa6db25b`; locally recorded `origin/blood-rewrite` matched and `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote freshness claim. This supersedes the single-link-only result below. **Independent parent verification is pending.** No staging/commit/push, agents/goals, dependencies/pins/defaults, host/service or release changes.

Read legacy `validateObject`, initialization/reclaim and publication ordering: normal publication links stage to destination, unlinks stage, fsyncs staging, validates the now single-link published object and fsyncs its parent. Legacy's staging validation permits one or two links. Blood now permits exactly those link counts, but still only lowercase legacy UUID names under the same cooperative exclusive owner. PID-prefixed stages and generic/offline occupied-open refusal are unchanged. `serve_owned` ordering, ownership lifetime and error unwinding are unchanged.

The complete inventory must pass name/type/owner/mode/link-count validation before mutation. A sorted pointer index rejects **any two staged names with equal device/inode**, including nonadjacent inventory entries, without pairwise scans: O(n log n) sorting, O(n) storage. Allocation/overflow failures refuse before mutation. The whole inventory is revalidated, then each stored stage is checked again at consume for exact captured device/inode **and link count**. Only `unlinkat(staging_fd, captured_name, 0)` removes anything. No publication-destination search, open, follow or unlink occurs. A two-link stage therefore retains its other link under the cooperative exclusive-owner/private-directory assumption. This is not safety against lockless or hostile same-UID mutations, nor proof of what pathname the other link has.

Unlink/revalidation failures stop consumption and refuse startup; staging directory fsync is still attempted after entering consumption. Fsync/close errors propagate; metadata/secrets/owner unwind through the unchanged serving path. Partial I/O failure is not rollback-atomic. No new failure injection, race or lock-bypass reproduction.

### Isolated fixture results

The existing owned normal publication fixture now succeeds on Blood startup. Mixed unsupported coverage uses a legitimate publication link plus the existing synthetic PID-prefixed entry, so broadening link support cannot accidentally admit that batch.

| Inventory | Offline occupied open | Blood startup after lease release | Published object |
| --- | --- | --- | --- |
| Two UUID single-link stages | Exit 2; unchanged | Healthy; stages removed | Exact device/inode/bytes/0600, nlink 1 |
| UUID publication link (nlink 2) plus UUID single-link stage | Exit 2; unchanged | Healthy; stages removed | Exact device/inode/bytes/0600, nlink normalized to 1 |
| UUID publication link plus PID-prefixed single-link stage | Exit 2; unchanged | Exit 2; entire batch unchanged | Exact device/inode/bytes/0600, nlink stays 2 until legacy cleanup |

All three live legacy starts and all three acquired legacy storage leases exclude Blood (exit 3, no URL); staged names/identities/bytes remain unchanged. PID fixture removal is solely cleanup of its own synthetic entry, not PID recovery. Legacy then starts healthy in all cases; final Blood starts are healthy. Totals: **8 healthy Blood starts, 1 residue refusal, 6 ownership refusals, 3 offline refusals, 6 healthy legacy starts**. Blood health is HTTP 200; healthy stop exits 0 with empty stderr and released ownership. Final runtime log:

```text
regular: offline open refused/preserved; legacy ownership excluded Blood; Blood reclaimed both UUID stages/healthy; legacy healthy; published inode retained; Blood healthy after recovery; owners released
publication-link: offline open refused/preserved; legacy ownership excluded Blood; Blood reclaimed both UUID stages/healthy; legacy healthy; published inode retained; Blood healthy after recovery; owners released
mixed-pid: offline open refused/preserved; legacy ownership excluded Blood; Blood refused/full batch preserved; legacy healthy; published inode retained; Blood healthy after recovery; owners released
owned state removed; all awaited runtimes stopped
```

New `interop/server-staging-test.c` includes the native implementation for assert-based fail-closed guard checks only: supported link counts versus 0/3, unsafe mode/type/owner, strict names, nonadjacent duplicate device/inode rejection and same-inode/different-device acceptance. A normal owned single-link scratch file checks rejection of synthetic captured link-count/inode/device mismatches; no filesystem race or alias-removal reproduction. Output: `staging synthetic guards passed; owned scratch removed`.

Pinned offline Blood scoped tests: **11 passed**, none skipped/refused. Blood check/scoped lint, fresh CLI/preview builds, C warning gate and synthetic guards, strict TypeScript, and existing legacy restart unit (**1 pass, 4 expectations**) passed. Codehygiene has no findings in touched native lines or either fixture. One spacing-only readability pass separated synthetic guard cases, then C compile/guards/hygiene were rerun. Pre-existing native findings outside the change remain untouched. Installed codehygiene 0.5.0 advertised 0.8.0; no update performed.

### Exact commands, ABI and cleanup

Repository root; retained logs/development ELFs: `/tmp/ns-server-two-link.0cox7p`. No retained deployment state. Cached tools only, unchanged flake/lock, no CPU/target override. Commands below describe the successful checks; the C compile/guards/hygiene were repeated after spacing-only test cleanup.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-two-link.XXXXXX)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
(cd blood-client && nix develop --offline path:. --command bash -c 'command -v blood clang python3; python3 -c "import numpy"; blood --version; clang --version') > "$OUT/tools.log" 2>&1
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c) > "$OUT/c-warnings.log" 2>&1
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-staging-test.c -lcrypto -o "$OUT/staging-guards") > "$OUT/c-build.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood) > "$OUT/blood-test.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/server.blood server-storage/storage.blood server-preview/main.blood cli/server.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build-preview.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build-cli.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$OUT/staging-guards" > "$OUT/c-test.log" 2>&1
sandbox "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/interop/server-staging.ts" "$PWD/interop/server-staging-test.c" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync" "$OUT/staging-guards"; readelf -l "$OUT/server-preview"; readelf -l "$OUT/nanosync"; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync" blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/home"
```

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**. CLI/preview remain stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Linkage remains glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2 and zlib 1.3.2; CLI also links pinned curl 8.22.0/dependencies. Full output in `abi.txt`; no portable/support-floor claim.

SHA-256: preview `f1239cdc8117043f07ee35210496c772ed852be89b9f5c5436b50aa7de592f3f`; CLI `9c2bcfae7a45d8699544ea97769dd2353ee067af3966b9183f0645f2a44a4e15`; native source `90a27d110c99348a35105e6395d5ae3f9fc7d82c544aa792ed5f3abd3a379314`.

All runtime children are awaited/drained and stopped in `finally`; owned scratch removal/absence is asserted. Sandboxes use private network/PID namespaces and private `/tmp`, with only log/build output writable outside; no host listeners, credentials or production paths. Build store/scratch HOME removed. No sleeps, actual interrupted writer/power loss, PID recovery, installed CLI/service run, migration, release or general recovery/parity closure is claimed. Parent must independently verify.

---

# Historical single-link implementation based on 127058c (superseded above)

## Changelog and boundary

Implemented the narrow follow-up at clean `127058c34b784371d5065ad7bc2f457a5e0c6fe4`. `git fetch --dry-run origin` reported no update; `HEAD` and locally recorded `origin/blood-rewrite` both matched that revision and `git merge --ff-only origin/blood-rewrite` reported already up to date. A dry-run fetch does not update local refs. No staging/commit/push, dependency/pin/default/toolchain/host change, service/public deployment, mobile work, extra agent or persistent goal. **t41 independently verifies; this document does not claim that verification has completed.** Every broad parity/recovery gate remains open.

- Added one native `nanosync_server_reclaim_staging` operation, its FFI declaration/allowlist, and its sole call in private `serve_owned`. No disk/wire format, permissions or ownership policy changes.
- `serve` still acquires `with_daemon_owner` before entering `serve_owned`. Private file checks, exact schema/ledger/integrity validation, pepper and bootstrap proof validation precede recovery. Disk opens and listener/readiness follow it. Metadata and secrets unwind on recovery failure; ownership releases through the existing error path. Successful ownership lasts through listener/disk/database teardown.
- C opens canonical private root, objects and `.nanosync-tmp` through validated no-follow directory descriptors. It inventories only lowercase `8-4-4-4-12` hexadecimal UUID-shaped names, statted without following links, with owned regular mode-0600 and **exactly one link**. Allocation/enumeration/stat/validation errors stop before any deletion. It stores the validated names and device/inode identities, rechecks the whole inventory, then consumes only those stored names with another no-follow stat/identity check before descriptor-relative `unlinkat(..., 0)`. No pathname reconstruction or published-object deletion.
- A hardlink, PID-prefixed name, unknown name, unsafe mode/type/owner or any other out-of-scope entry refuses the batch before the unlink phase. Successful consumption fsyncs the staging directory before returning, even when empty. Unlink, revalidation, fsync and directory-stream close errors propagate as nonzero native status and startup refusal. If an I/O failure occurs **during** consumption, already removed validated names are not rolled back; directory fsync is still attempted, startup stays refused and ownership unwinds. This is not transactional deletion or power-loss certification.
- Generic `Disk.open` still refuses occupied staging and never deletes. Offline report/create-vault paths keep that behavior; metadata-only setup/init/upgrade paths remain unchanged and do not call recovery. No new public recovery command or option.

### Why cooperating legacy writers are excluded

Read `packages/cli/src/server.ts`, `server-ownership.ts`, `sync-lock.ts`, `packages/server-object-storage/src/index.ts`, Blood `daemon/ownership.blood`, `server-storage/{server,storage,open,setup}.blood`, preview main and CLI server callers. Both ordinary serving runtimes atomically publish the same `.sync-owner` gate with Linux PID/start-time records. A live matching record refuses acquisition; Blood never enters `serve_owned` in that case. Legacy holds ownership while its `LocalFilesystem` writers run, and releases only after stop drains its server/cleanup/scanner/database. Offline cooperating storage operations use the same gate. The fixture checks both an actual running legacy server and an acquired legacy storage lease; Blood exits 3 with no URL and leaves staging unchanged. No live lock is removed or bypassed.

This guarantee is limited to cooperating runtimes using this compatible gate and the existing private-directory authority model. Direct library users that ignore ownership, lockless older software, same-UID hostile mutations or external filesystem replacement are **not** made safe by this operation; no concurrent-writer/race claim or test is added. No PID liveness inference authorizes stage deletion. Extra publication links remain refused even if normally recoverable by legacy.

## Isolated runtime evidence

Updated existing `interop/server-staging.ts`; each case uses a separate owned synthetic private deployment, normal legacy initialization, normal owned `LocalFilesystem.putIfAbsent` of unrelated `chunks/published`, and a clean Blood startup control. No enrollment/password/client/vault-key material is supplied. Bootstrap/pepper state created internally remains private namespace scratch and is deleted, not printed or retained. No real deployment, object dump or external target.

| Constructed stopped-state inventory | Offline `storage` / generic disk open | Ordinary Blood startup | Preservation |
| --- | --- | --- | --- |
| Two normal legacy UUID, owned regular 0600 single-link stages | Exit 2, no stdout, refused; both retained | Ready URL + HTTP 200; staging empty **while running** | Unrelated published device/inode, bytes, 0600 and nlink 1 retained |
| Normal publication-stage hardlink (nlink 2) plus safe UUID stage | Exit 2; both retained | Exit 2, no URL; entire batch retained | Published device/inode/bytes/mode retained, still nlink 2 |
| Safe UUID stage plus owned regular 0600 single-link PID-prefixed stage | Exit 2; both retained | Exit 2, no URL; entire batch retained | Published inode/bytes/mode/nlink 1 retained |

Each inventory also survives a Blood startup attempt under the legacy storage lease (exit 3). Every initial live legacy server excludes a Blood start (exit 3). For the two refused residue cases, ordinary legacy startup subsequently reclaims what it supports and serves health; for the PID case the fixture removes only its own synthetic PID-prefixed file first, without exercising PID recovery. Final Blood startup serves health in every case. The regular case also starts legacy successfully after Blood recovery. No production lock is manually removed.

Three cases: **7 healthy Blood starts, 2 residue refusals, 6 ownership-contention refusals, 3 offline refusals, 6 healthy legacy starts**. Healthy Blood stdout is exactly one URL, health is 200, SIGTERM exits 0 and stderr is empty. All refused startup paths print no URL. Stopped/refused operations release their own ownership; contenders leave the legacy lease intact. Retained stages are checked for device/inode/mode/link count/UID/GID/size/mtime/ctime and exact bytes; access time is deliberately excluded because fixture reads may change it. Full directory name inventories must match on refusal, regardless of iteration order.

Final runtime output:

```text
regular: offline open refused/preserved; legacy ownership excluded Blood; Blood reclaimed both UUID stages/healthy; legacy healthy; published inode retained; Blood healthy after recovery; owners released
publication-link: offline open refused/preserved; legacy ownership excluded Blood; Blood refused/full batch preserved; legacy healthy; published inode retained; Blood healthy after recovery; owners released
mixed-pid: offline open refused/preserved; legacy ownership excluded Blood; Blood refused/full batch preserved; legacy healthy; published inode retained; Blood healthy after recovery; owners released
owned state removed; all awaited runtimes stopped
```

Focused Blood tests: **11 executed/passed**, none refused/skipped. Existing legacy restart unit: **1 pass, 4 expectations**, 21 filtered. C `-Wall -Wextra -Werror`, strict TypeScript, Blood check, scoped lint, fresh preview and CLI builds all passed. Offline codehygiene has no findings in touched C lines or the fixture; only pre-existing C diagnostics remain. One readability pass added phase spacing and wrapped a fixture summary. Codehygiene 0.5.0 notes 0.8.0 available; no update/install.

Execution corrections, not hidden passes: the first warning command without `-Wno-unused-command-line-argument` rejected Nix-injected linker flags unused by `-fsyntax-only`, before source diagnostics. The corrected command below retains all source warnings as errors; no native implementation blocker occurred. Two early fixture runs failed because the fixture's own reads changed atime. Stable-field checks fixed that test issue; final native builds/checks/tests and isolated runtime were rerun successfully.

## Exact commands, ABI and cleanup

From repository root, cached pinned tools only; retained output `/tmp/ns-server-recovery.wJLhkA` contains logs and built ELFs, **no deployment state**. The same cleared network/PID sandbox as the comparison below is used. The only legacy listener is private-namespace port 7337; Blood requests port 0. No sleeps, elapsed-time assertions, actual writer interruption, power loss, race injection or exploit reproduction.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-recovery.XXXXXX)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git fetch --dry-run origin
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
(cd blood-client && nix develop --offline path:. --command bash -c 'command -v blood clang python3; python3 -c "import numpy"; blood --version; clang --version') > "$OUT/tools.log" 2>&1
(cd blood-client && nix develop --offline path:. --command clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/disk.c) > "$OUT/c-warnings.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood) > "$OUT/blood-test.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/server.blood server-storage/storage.blood server-preview/main.blood cli/server.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build-preview.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync") > "$OUT/build-cli.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/interop/server-staging.ts" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync"; readelf -l "$OUT/server-preview"; readelf -l "$OUT/nanosync"; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync" blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/home"
```

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**. Existing flake/lock unchanged (nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`). No CPU/target override. Both binaries are stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview linkage includes glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2 and zlib 1.3.2; CLI also links pinned curl 8.22.0 and its dependencies (full `ldd` in `abi.txt`). This is development ABI evidence, not portable/support-floor certification or installed CLI runtime evidence.

SHA-256:

- Preview: `84cf59ffd3592ea0d7929b5848889c0c1f1af3bb68a8effc2dc01b5321dfc14e`
- CLI: `9d596953fa62c8cf01f87323906a43f900ea10d29d010351a50ff9c4ea5337bc`
- `server-storage/disk.c`: `7dccabfc807b9dd67ba2b30f4359af87c9e6bff022f55be949299fc6f6c2ddc2`

Every child is awaited and output drained; healthy Blood is SIGTERM-stopped; legacy stop is awaited in `finally`. Owned scratch removal and absence are asserted. The sandbox exits with its private listeners/processes; no host listener or credentials are used. Build store and scratch HOME are removed; only nonsecret logs and development ELFs remain for independent verification.

Limitations: no PID-prefixed or hardlink recovery; no lockless/concurrent writers, hostile mutation, filesystem failure injection, actual interrupted publication/upload, power loss, installed service/CLI runtime, cross-platform ABI, mobile, import/upgrade preservation or general parity closure. Unsupported batches are unchanged before consumption; I/O failures during consumption are not rollback-atomic. Generic/offline behavior intentionally differs from legacy's implicit recovery. The historical evidence below records the pre-implementation result, not current behavior.

---

# Historical bounded server staging recovery comparison at d58a37c

Independent pre-mobile evidence slice; **t41 independently reran both startup cases**. Server restart-recovery and every CLI gate remain open. No server/production patch, default/pin/install/host change, release claim, mobile work, agent, Git staging/commit/push or persistent goal.

## Scope and classification

Started with a clean worktree at `d58a37c0326c8b1956746471e372fd1f6d90d01f` (also the locally recorded `origin/blood-rewrite`). Offline `git merge --ff-only origin/blood-rewrite` reported already up to date; no remote freshness fetch is claimed. The following baseline paths have **no diff from `fe20891`**: `packages/server-core`, `packages/server-metadata`, `packages/server-object-storage`, and CLI `server.ts`, `server-ownership.ts`, `security.ts`. In particular, `LocalFilesystem.reclaimAbandonedStaging` is unchanged.

- **Unit/library evidence:** existing `packages/server-object-storage/tests/local-filesystem.test.ts:405` restart fixture, one selected test, four expectations, 21 others filtered out. Reopening a `LocalFilesystem` is not ordinary server startup or ownership evidence.
- **Ordinary startup evidence:** new bounded [fixture](interop/server-staging.ts) uses unchanged legacy `runServer`, the same production entry function used by the CLI and existing [server-storage interop fixture](interop/server-storage.ts), and a freshly compiled Blood preview through `--disposable-existing`. Real loopback HTTP `/v1/health` must return 200. This is **not** an installed CLI/service/browser/deployment test. Blood CLI `server run` was traced, not executed.
- The broader existing interop fixture was read, **not run**: its nonconforming `unknown` staging case and other negative safeguards do not answer this normal abandoned-UUID question, and its attack-path cases are outside this slice.

Each of two separate private deployments starts as an empty baseline deployment through normal legacy startup. No owner password, client enrollment, token, vault key or real deployment copy is needed. Legacy creates synthetic bootstrap/pepper state internally; it remains only in private namespace scratch and is deleted, never printed, passed as argv/env, or retained in evidence. No database or content dumps are made.

A synthetic immutable `chunks/published` is seeded with `LocalFilesystem.putIfAbsent` **while holding normal `acquireServerStorage` ownership**. It has no catalog row and is not an authenticated encrypted-object/API publication test. Normal Blood startup succeeds on this clean state before residue is added. Both runtimes are stopped, and `.sync-owner` must be absent before fixture residue is constructed:

1. One owned regular mode-0600 abandoned legacy staging file named `12345678-1234-4234-9234-123456789abc`, link count 1.
2. Separately, one staging hardlink with that name to the owned, normally published fixture path, link count 2. This safely reuses the existing restart unit fixture's stopped-publication residue shape. It is **constructed residue**, not an observed interrupted upload, killed writer, injected power failure, or claim of power-loss durability. No other path is linked or targeted.

No symlink, malformed name, live/stale lock experiment, lock removal/bypass, arbitrary target, real state or secret is tested. All directories are owned mode 0700; stage ownership, regular type, mode and link counts are asserted. No sleeps, real-time deadlines or elapsed-time assertions select a boundary. Legacy's config rejects port 0. The committed fixture uses port 7337 only inside the fresh loopback namespace, avoiding reservation/rebind races. Blood preview accepts port 0.

## Observed result

| Case | Clean Blood control | Blood with residue | Legacy with same residue | Blood after legacy recovery |
| --- | --- | --- | --- | --- |
| Regular UUID file | URL + HTTP 200 | Exit 2, no stdout URL, stderr matches `refused`; stage stats and bytes unchanged | Ready + HTTP 200; staging empty | Ready + HTTP 200 |
| Publication staging hardlink | URL + HTTP 200 | Exit 2, no stdout URL; stage stats/bytes unchanged, published inode retained and link count still 2 | Ready + HTTP 200; staging empty; published same device/inode, bytes and mode 0600, link count restored to 1 | Ready + HTTP 200 |

The regular case also preserves the unrelated published device/inode, bytes, mode and single-link invariant. These are two cases / **10 ordinary startup attempts**: four healthy legacy starts, four healthy Blood starts, two Blood refusals. Healthy runtimes have `.sync-owner` present. Every stopped/refused runtime leaves `.sync-owner` absent; no lock is manually removed. Each Blood success is SIGTERM-stopped and must exit 0 with exactly one URL line and empty stderr; each child is awaited with stdout/stderr drained. Legacy `stop()` is awaited in `finally`. Owned scratch is removed and absence asserted. The separate network/PID namespace exits after the fixture, removing its listeners and any surviving namespace processes; no host network listener is used.

Final runtime summary:

```text
regular: clean Blood ready; staged Blood refused/preserved; legacy reclaimed/healthy; inode retained; Blood healthy after recovery; owners released
publication-link: clean Blood ready; staged Blood refused/preserved; legacy reclaimed/healthy; inode retained; Blood healthy after recovery; owners released
owned state removed; all awaited runtimes stopped
```

Selected existing unit: **1 pass, 0 fail**. New fixture strict TypeScript check passed. Fresh Blood preview build, entry check and scoped preview-main lint passed. Offline codehygiene on the new fixture reports no squiggles after wrapping its summary line (installed preview 0.5.0 notes 0.8.0 available; no update).

The first fixture attempt stopped before any listener because legacy config rejects port 0. An initial successful run reserved and released a port; t41 changed the fixture to a fixed private-namespace port and reran both cases and strict TypeScript successfully with the same preview ELF. The first setup error is not a staging result.

## Ownership and shared disk-open trace

Primary sources (paths relative to repository root):

- `packages/cli/src/server.ts:54–149`: `runServer` first acquires storage ownership; `startOwnedServer` then validates config/pepper, provisions bootstrap, opens metadata, constructs `LocalFilesystem`, and awaits `existsBatch([])` to await initialization/reclamation **before** starting HTTP/scanner/cleanup. Failure releases ownership; successful stop drains server/cleanup/scanner, closes DB, then releases ownership.
- `packages/server-object-storage/src/index.ts:333–389`: initialize validates root/temp directories then reclaims staging. Legacy UUID names rely on exclusive startup ownership; PID-prefixed names additionally check another process's liveness, and in-process active paths are skipped. Validated abandoned entries are unlinked and the staging directory fsynced. The existing hardlink fixture exercises the normal link-then-stage-unlink publication interval. Only the normal stopped cases above were executed here.
- `blood-client/server-storage/server.blood:89–139`: both preview and CLI serving enter `serve` → `with_daemon_owner` → `serve_owned`. Private-file validation and metadata open/validation precede `Disk.open`; pepper/bootstrap reads and listener binding/readiness follow it. `daemon/ownership.blood:8–18` releases the published lease on success or error. Thus occupied staging fails before a Blood listener or ready URL, while unwinding disk/metadata and ownership.
- `blood-client/server-storage/storage.blood:40–45` → `disk.c:49–88`: `Disk.open` calls `nanosync_server_disk_open`. The C function validates/open root, existing objects and private staging directory (creating the latter if absent), scans for any entry other than `.`/`..`, and closes descriptors/refuses if occupied. It never removes these entries. Ownership is a caller responsibility, not acquired inside C disk-open.
- `blood-client/server-preview/main.blood` calls `serve` for `--disposable-existing`. `blood-client/cli/server.blood:49–78,107–114` uses the **same `serve`/disk-open**, but CLI listen options request metadata upgrade and allow the separately configured deployment flags. The preview existing path does not silently migrate; this runtime slice used only preview existing-state startup.

Shared and nonshared local surfaces:

| Blood surface | Storage ownership / disk-open path (source trace, not runtime coverage here) |
| --- | --- |
| Offline `storage`, `retention-dry-run`, `gc-dry-run`, `scan`, `diagnostics` | CLI `owner_call` / preview owner stdin → `setup.blood:owner_request` → `with_daemon_owner` → `owned_request` → `open_metadata` → **same `Disk.open`**. Scan updates integrity metadata; these report surfaces must not acquire new implicit staging-deletion behavior accidentally. |
| Local `createVault` | Same owned request and **same `Disk.open`**. CLI `provision.blood:provision` holds `with_daemon_owner` before calling `owned_request` directly. |
| Preview owner `setup` | Exclusive `with_daemon_owner`, metadata only; no `Disk.open`. |
| Metadata-only pending/devices/vault lists, enrollment decisions, revocation, rename/delete marking | `owner_request` opens metadata and calls `owner_operation`, without disk-open or storage lease. These are allowed alongside the serving owner. |
| Preview explicit init/upgrade; CLI server init | Owned metadata setup/upgrade, **no `Disk.open`**. Directory initialization is a separate operation; a metadata `ready` response is not storage-serving readiness. |
| Online HTTP/browser administration and reports | Reuse the disk already opened by `serve_owned`; no per-request disk-open. |
| Native server-storage tests | Direct `Disk.open` callers in admin, vault and maintenance tests; not ordinary lifecycle evidence. |

Legacy `localAdminReport` (`packages/cli/src/server.ts:34–51`) also holds ownership and awaits `LocalFilesystem` readiness, and therefore can reclaim staging. This slice does not decide whether that side effect must be copied to Blood's offline reports.

### Smallest safe next seam — design only, no implementation

Keep generic `Disk.open` occupied-staging refusal unchanged. The narrow follow-up is a **separate explicit startup recovery operation** invoked only inside `serve_owned`, after ownership plus private-file/schema validation and before ordinary `Disk.open` / listener readiness. Do not attach deletion to generic disk-open: that would silently affect offline reports, vault creation and direct tests. Do not call recovery from a read-only/admin surface merely because it owns storage. Decide any baseline offline-report recovery compatibility separately.

A reviewed implementation would need existing descriptor/private-state safeguards, validated normal legacy UUID and owner-prefixed abandonment rules, preservation of active uploads and unrelated publications, directory durability/error handling, and explicit readiness/teardown tests at that lifecycle seam. This two-case residue comparison is not sufficient evidence for arbitrary hardlinks, concurrent writers, interruption or filesystem failure. No safeguard relaxation, recovery helper, new mode, product decision or production change is authorized here.

## Exact commands and ABI

Run from repository root, with cached tools only. Recorded output directory: `/tmp/ns-server-staging.ThKUnP`; all retained logs contain only build/check/summary/ABI data. Existing runtime state was in namespace-private `/tmp`, **not** retained there. No dependency fetching or package installation occurred.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-staging.XXXXXX)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
mkdir -m 700 "$OUT/home"
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff --exit-code fe20891 -- packages/server-core packages/server-metadata packages/server-object-storage packages/cli/src/server.ts packages/cli/src/server-ownership.ts packages/cli/src/security.ts
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" "$@"
}
sandbox "$BUN" blood-client/interop/server-staging.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
sandbox "$BUN" test packages/server-object-storage/tests/local-filesystem.test.ts -t 'restart reclaims legacy staging and an interrupted publication hard link' > "$OUT/unit.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-staging.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main) > "$OUT/blood-check.log" 2>&1
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-preview/main.blood) > "$OUT/blood-lint.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-staging.ts" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview"; readelf -l "$OUT/server-preview"; ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview" packages/cli/src/server.ts packages/server-object-storage/src/index.ts blood-client/server-storage/disk.c; } > "$OUT/abi.txt" 2>&1
git diff --check
git diff --cached --exit-code
rm -rf -- "$OUT/store" "$OUT/home"
```

The runtime environment is cleared (no inherited credentials); `/home` is hidden except for the read-only checkout; host filesystem mounts are read-only except owned output. Loopback exists only in a fresh network namespace. PID namespace `/proc` matches ownership PID/start-time records. Namespace teardown, child reaping and scratch deletion are separate from crash recovery and do not simulate power loss.

ABI: Linux x86_64, Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2** (`744846f84`). Unmodified pinned `blood-client/flake.nix`: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No CPU/target override. Fresh preview is stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ELF ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Nix linkage includes glibc 2.44-25, OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3, libunistring 1.4.2, zlib 1.3.2. This is a pinned Nix-backed development preview, **not portable ABI/support-floor certification**.

SHA-256 of the exercised preview: `fd76bd0e7b47e8b9b016881928f7bc32afebd1c3f6f05b3b81a1e5b783ea729e`.

Remaining: actual interrupted legitimate writer/publication and broader restart recovery; deployment import/upgrade retaining registrations, credentials, vaults, objects and audit state; supported installed lifecycle, load/transport and large-object gates. No checklist checkbox is closed by this evidence.

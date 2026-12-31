# Bounded pre-publication staged-write shutdown at `2f14573`

Started clean at `2f1457313ac2a760aa41bcc74ecbe7fb311ef837`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **Coordinator verification: independently rebuilt `server-write-stop-test.c` against `disk.c` with the recorded ASan+UBSan flags and ran it once under private bwrap net/PID/tmp. Exact pass label, empty diagnostics and `git diff --check` passed. Did not independently repeat the broader worker runs.** No agents, goals, Git staging/commit/push, dependencies/pins/defaults, host settings/services, mobile or release work. No broad checklist gate closes.

## Audit and smallest change

Read native `disk.c`, `stop.h` and transport signal lifecycle; every `nanosync_server_put` declaration/caller; Blood `Disk.put`, upload, create-vault and transaction/replay paths; legacy private staging/publication/recovery; existing native staging/read/ingress tests and staging, interrupted-publication, EOF and dual-upload fixtures/evidence.

- Only production change: net seven added lines in `disk.c`. Reuse the existing hidden accessor, actual `volatile sig_atomic_t` flag and SIGTERM/SIGINT handlers. No FFI signature, export/allowlist, capacity, disk/key/layout, ownership or unsafe-disk policy change.
- Check stop at entry, before stage creation, before each write/retry, before staged-file fsync, and immediately before publication `linkat` (after file close). Each write is at most 65,536 bytes; short writes advance by actual bytes, EINTR retries through the stop check. Ordinary regular-file writes/fsync/parent creation can still block. No latency bound.
- An observed stop returns `-ECANCELED`. Once a stage exists, use the same file close, stage unlink, parent/staging fsync and parent-fd close tail as other errors. Private parent directories may already have been created and are not rolled back. Existing cleanup error precedence and parent/staging fsync expression are unchanged.
- `linkat` remains no-replace. **There is deliberately no stop check after link succeeds.** Stage unlink, both directory durability operations and return to Blood still run. No rollback-after-link or race-free atomic signal-to-link claim; a signal arriving after the final check can still precede a successful link.
- Blood `Disk.put` maps cancellation to existing `Error.Storage`, not EEXIST/false/success. Upload begins an immediate transaction with deferred rollback; disk failure precedes catalog changes, `persist_result`, and commit. Existing replay lookup remains earlier than disk put, so an already-recorded request can still replay while stopping. Create-vault likewise retains deferred rollback and fails before creation/catalog/revision records. Successful linked publication continues through the original Blood catalog/result/commit or ordinary failure path without a new cancellation check. A later database error can still leave a published object as before; no new filesystem/database atomicity claim.
- Other Blood put callers are read-test setup. Native callers are the existing disk-only staging writer (accessor always false), and the new test. Offline processes never install the serving handler and retain the default false flag; no-stop/zero-length bytes, no-replace and existing-object comparison behavior remain unchanged. Legacy implementation is only the audited oracle, not edited.

## Deterministic native cancellation only

New `interop/server-write-stop-test.c` links **real disk.c as a separate translation unit**. It includes unchanged transport/assets to use the real flag and installs the real handlers via normal ephemeral-loopback `listen(0)`, then closes that listener. Linker wrappers observe real calls; no production hook or timer. Each SIGTERM/SIGINT is delivered synchronously with `raise` at a selected completed operation:

1. Before entry; after real stage fchmod but before any bytes.
2. After first actual 64 KiB write; after the final actual write of 131,073 bytes.
3. After successful real staged-file fsync; after successful real staged-file close, before link.
4. Interrupted-write EINTR (no bytes), followed by the actual stop check.
5. After successful real publication link: must return success, retain exact bytes/0600/nlink 1, unlink staging and perform both directory fsyncs despite stop.

Each active write asserts the actual flag is false and requested size <=64 KiB; link asserts false before calling the real no-replace operation. Exact write counts/bytes, ECANCELED, no final path, empty stage inventory, directory-fsync/unlink counts and `/proc/self/fd` baseline are checked for cancellation. Pre-entry cancellation does not create a stage. Short actual writes (17 bytes), ordinary writes, zero-length puts and EEXIST without replacement also pass. Every case closes and ordinarily reopens disk without recovery; all owned directories are removed. Both signals cover all boundaries, including empty-file cancellation after fsync. No fixture cancellation bypasses the handler/accessor.

**No HTTP staged-write cancellation/retry claim.** The existing normal preview has receive/read/egress observation but no positive real-write hold/release plus signal-handled barrier. Adding an interposer/controller/reopen protocol would enlarge this bounded slice. Use the explicitly requested native-only fallback, not a timing-selected signal. Thus cancellation's absence of catalog/key results is source-audited, not observed by HTTP here. Native ordinary reopen is not an idempotency-key replay test.

## Verification results

- Pinned Clang warnings-as-errors; native and **ASan+UBSan** write tests pass with exact fixed label `WRITE_STOP_SIGTERM_SIGINT_BOUNDARIES_CLEANUP_POST_LINK_NORMAL_REOPEN_PASS` and no diagnostics.
- Existing native staging guards and ingress tests pass. Blood server/maintenance/vault tests **11/11**, read tests **2/2**, each also **13/13 total on native engine**, no skips/refusals. Preview check, scoped lint, fresh preview and CLI builds pass.
- Strict TS passes for unchanged staging/large-read/upload fixtures. Existing staging fixture passes all regular/publication-link/live-PID/dead-PID cases and the actual real-put/link checkpoint writer SIGKILL/reap -> ordinary Blood startup recovery, preserving publication inode/bytes/0600/nlink 1. Legacy restart unit passes **1 test / 4 expectations**.
- All **six unchanged runtime modes** pass: overlap, early EOF and dual upload, each fresh normal preview and copied CLI. Entire stdout equals the fixture's expected ordered safe labels, stderr empty, exit 0. EOF checks actual header+65,536 received bytes, ordinary write-half-close/exact 400/EOF, authorized 404 and exact readonly catalog/key count zero/publication absent/staging empty **before retry**, same-key exact 201 stored (not replay/alreadyPresent), and exact authorized ciphertext readback. This remains **receive-EOF** evidence, not staged-write cancellation. Dual upload completes B then A independently. SIGTERM streams, lease/listener release, children reaped and scratch removal pass.
- Every runtime/native invocation runs in private kernel net/PID namespaces and tmpfs `/tmp`, hidden home, empty `/sys`, readonly host/checkout and only owned OUT writable. Preflight confirms different actual net/PID namespaces, only `lo`, `/tmp` tmpfs and real bidirectional loopback. No sleeps, polling or wall-clock assertions; external timeout is hang protection only. Helpers/servers share that PID namespace. Only fixture-owned children are signalled/reaped.
- Hygiene: new fixture has no squiggles after adding paragraph spacing; no touched production lines flagged (four older disk findings left alone). Installed 0.5.0 advertises 0.8.0; no update/install. `git diff --check` and empty index pass.

Initial attempts: assets' existing trigraph literals required the already-established `-fno-trigraphs -Wno-trigraphs` fixture flags; the first sandbox invocation omitted rebinding checkout after hiding `/home` and failed before execution; the first dual-mode label verifier expected only one readback but the fixture correctly emits two. Fixed runner expectations to source, then reran the **entire** runtime suite twice successfully. No production change was needed for these harness corrections.

## Exact commands and ABI

Repository root; cached tools only, no CPU/target override. Actual owned OUT was `/tmp/ns-write-stop.DQH5dj`. Ignored local `.cache/server-write-stop-2f14573/` retains the runtime runner, safe logs, ABI/hygiene and exact C snapshots, not deployment state, credentials, raw HTTP, databases, binaries, stores or HOME. The runner is local evidence, not a new default. Setup/build/test commands (the final flags actually used):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-write-stop.XXXXXX)
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-write-stop-current
export OUT
mkdir -m700 "$OUT/home"
(cd blood-client && nix develop --offline path:. --command bash -eu -c '
for variant in native asan; do
 flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address,undefined -fno-omit-frame-pointer"; fi
 clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument $flags interop/server-write-stop-test.c server-storage/disk.c -Wl,--wrap=write,--wrap=fsync,--wrap=close,--wrap=linkat,--wrap=unlinkat,--wrap=fchmod -lcrypto -lllhttp -o "$OUT/write-$variant"
done
clang -std=c11 -Wall -Wextra -Werror interop/server-staging-writer.c server-storage/disk.c -Wl,--wrap=linkat -lcrypto -o "$OUT/staging-writer"
clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-staging-test.c -lcrypto -o "$OUT/staging-guards"
clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument interop/server-ingress-test.c -lcrypto -lllhttp -o "$OUT/ingress"
clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$OUT/recv.so"
for engine in vm native; do
 blood --db "$OUT/store" test --engine "$engine" server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood
 blood --db "$OUT/store" test --engine "$engine" server-storage/read_tests.blood
done
blood --db "$OUT/store" check nanosync_server_preview.main
blood --db "$OUT/store" lint server-storage/server.blood server-storage/storage.blood server-preview/main.blood
blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync"
python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/disk.c" "$PWD/interop/server-write-stop-test.c" --json
')
bash -n .cache/server-write-stop-2f14573/runtime.sh
bash .cache/server-write-stop-2f14573/runtime.sh > .cache/server-write-stop-2f14573/runtime-safe.log 2>&1
git diff --check
git diff --cached --exit-code
```

VM runs used the default engine flag omitted; the equivalent grouped commands above combine the separately executed invocations. Runtime runner contains the exact bwrap/timeout, namespace preflight, strict TS, native, staging/unit and six upload commands, including full ordered-label equality. Fixed safe outer labels are `ISOLATED_KERNEL_NET_PID_TMP_SYS_PASS`, `NATIVE_<binary>_PASS`, `STRICT_TYPESCRIPT_PASS`, `STAGING_REAL_LINK_CRASH_RECOVERY_PASS`, `LEGACY_RESTART_UNIT_PASS`, six `EXACT_ORDERED_GUEST_LABELS_STDERR_EMPTY` and `UPLOAD_<scenario>_<mode>_PASS`.

Linux 7.0.0-48-generic x86_64; Blood 0.0.23 (`304e45c1`, store `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, bubblewrap 0.11.1. Preview/CLI and native test are ELF64 little-endian x86-64 dynamic PIE, loader `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; preview/CLI stripped. Existing glibc 2.44-25, OpenSSL 3.5.8, llhttp 9.4.3, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2 and CLI curl dependency chain remain. `nm -D --defined-only` shows no public stop accessor. Wrapper signatures match libc write/fsync/close/fchmod/linkat/unlinkat; put declaration matches real `int32_t(void *, const char *, const unsigned char *, uint64_t)`. No support-floor or byte-reproducibility claim.

SHA-256: preview `0cc7d4822e3f49c3a36e912c88f86736fa8d9dac2595bde28a8023c2ed57df1e`; CLI `246d04edc608883b2f2be990572f4b696fd00791e2c7958b9ff60bfee75ba663`; native test `be772746bd92cde13671d00ad6b575eb5efe04955201bb6310c9e50743bad34e`; ASan+UBSan test `72c5f31140903a7452d8dbb5b0a025492cb80901cb7e98054035dc36d3eb4a85`; disk source `23635254dde0b6a6bba2877698c58746f7431aea9325166115bcad5c924fd63b`; test source `c6820403e33ac1f83706ec94fb23caa0b14bc44fa73ef9748d74fe9ce29ac3d5`.

Teardown: fixtures await/drain owned children and assert deployment scratch absence. Outer `/proc/*/cmdline` check requires no OUT-prefixed process argument, then removes/asserts absence of OUT (ELFs/store/HOME/log scratch) and marker. Only safe build/test/summary metadata is archived. No installed service/public listener, real deployment, power failure, filesystem fault injection, hostile mutation, cross-namespace/PID-reuse proof, cryptographic changes/analysis, whole-server cancellation HTTP result, broad availability/load/parity or release certification.

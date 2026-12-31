# Incomplete ordinary CLI publication-interruption fixture at 2b6f6f6

**No passing restart-preservation result. The coordinator reviewed source scope, scanner behavior and scratch cleanup; no live replay of the failing fixture ran.**

Started clean at `2b6f6f6d940e47ced1203bcee3436c8aa49ab3fa`. Only this evidence and its checklist entry were integrated. The unverified fixture sources below were moved to ignored `.cache/server-publication-restart-2b6f6f6/candidate/` on minibox-one, with SHA-256 manifest. They are not a committed runner:

- `interop/server-publication-hold.c`: test-only libc `linkat` interposer.
- `interop/server-publication-restart.ts`: focused ordinary copied-CLI lifecycle fixture.
- `interop/server-publication-restart-replay.sh`: pinned offline isolated build/live runner.
- This evidence file.

Production runtime, crypto, packages/dependencies, manifests, pins, host and mobile are unchanged. No agents, goals, commit, staging, push, fetch or installation. No broader suite or historical-release/power-loss claim. Do not use the runner's intended assertions as evidence that the corresponding phases executed.

## Execution accounting and observed failure

Exactly two complete runner invocations were attempted, with no third attempt:

```sh
bash -n blood-client/interop/server-publication-restart-replay.sh
bash blood-client/interop/server-publication-restart-replay.sh
# Stops at Blood check before any live fixture:
# missing or invalid package provenance receipt for abi

# One separate strict TypeScript gate found the fixture's Uint8Array<ArrayBufferLike>
# Fetch BodyInit incompatibility, before its first live invocation.

bash blood-client/interop/server-publication-restart-replay.sh \
  .cache/server-publication-restart-2b6f6f6/retry
# Build, Blood check/lint, ABI, hygiene execution and strict TS complete.
# First live invocation fails within post-link validation; no further run.
```

The initial sandbox hid HOME and therefore the existing cached package provenance receipts. The exact harness correction copies `/home/firesquid/.cache/blood/v1/pkgs` into private owned scratch and sets `BLOOD_PKG_CACHE` there. Nothing is fetched or changed in that cache. The fixture's Fetch body was adapted to an owned ArrayBuffer, and its prospective fixed NOT_FOUND body-length label corrected from 70 to 67 before the live invocation.

Retained safe logs:

- `.cache/server-publication-restart-2b6f6f6/build-abi-lint.log`: initial receipt failure.
- `.cache/server-publication-restart-2b6f6f6/retry/{protected.log,build-abi-lint.log,typecheck.log,failure-safe.log}`.

The live safe log contains only:

```text
PRIVATE_NET_PID_TMP_LOOPBACK_ONLY_PASS
OWNED_CHILDREN_REAPED_PRIVATE_DEPLOYMENT_CREDENTIALS_SCRATCH_REMOVED
PUBLICATION_RESTART_FAILED_PHASE: authenticated upload / real native post-link barrier (details suppressed to protect credentials)
```

That phase begins before copied-CLI startup and includes readiness, health, lease capture, authenticated upload, fixed native barrier, stage/destination validation and the first full database equality check. **No post-link success label was emitted.** Exception details were suppressed by the fixture, so the retained record cannot identify which assertion failed, establish the native barrier was reached, or attribute failure to storage rather than the harness. This diagnostic granularity is insufficient for the requested exact failure attribution. Do not describe it as a proven crash-recovery defect.

The intended deliberate post-phase SIGKILL, post-kill preservation, ordinary restart, actual before-retry authorized read classification, same-key retry, committed replay/readback and normal stop were **not established**. The failure cleanup targets/reaps only fixture-owned children. Deployment/credential scratch and outer build/store/cache/HOME scratch were removed; no deployment/database/object dump or raw server/request streams were retained. Thus only the safe failure record and unchanged source are preserved, not a replayable failed deployment.

Stopped at the requested retry limit rather than running more experiments. No speculative runtime change was made. Independent coordinator replay has **not** occurred and must not be inferred from this document.

## Source-review caution for the next harness revision

The fixture takes a whole-database baseline before Blood startup and requires byte-equal row snapshots at the publication barrier. Ordinary `serve_owned` starts its periodic scanner with `next_scan = 0`; `scan_batch` updates existing catalog integrity status/check time. The reused bootstrap workflow uploads a genesis manifest. Therefore strict whole-row equality across ordinary startup includes legitimate maintenance fields and is not a sound invariant without separately accounting for that behavior. This is a source-review observation, **not a measured explanation of the suppressed failure**. It does not authorize changing production scan behavior, omitting unrelated-state checks, or claiming an actual pre-retry read result. The next harness revision needs more precise credential-safe assertion attribution and an explicit, exact treatment of ordinary maintenance deltas before another authorized run.

## Intended narrow boundary (not live-proven)

The C helper follows the real-success-first precedent in `server-staging-evidence.md`, but intercepts the ordinary executable's imported libc `linkat` rather than running a separate native writer. It calls `dlsym(RTLD_NEXT, "linkat")` and real `linkat` first, preserving result/errno for unrelated calls. Only a successful zero-flags call whose source name is the current PID plus canonical lowercase UUID, source directory equals the private scope's staging directory and destination equals the known fresh object is eligible to hold. Scope contains paths only, in an inherited read-only fd-4 file, never credentials. It checks owned regular mode-0600 two-link stage and equal destination device/inode. Only then it writes exactly `POST_LINK\n` on fd 3 and blocks on held-open fd 5; release exits failure rather than returning to unlink/catalog commit. No production hook/configuration, implementation inclusion or replacement link is added. These checks assume the existing exclusive owner/private disposable tree and same PID namespace; they are not hostile-mutation or cross-namespace claims.

The TS fixture reuses the existing loopback legacy bootstrap/login/enrollment workflow and `encryptChunk`; legacy stops before the owned copied Blood CLI starts. The ordinary binary is copied to a prefix with spaces, runs outside the checkout, has isolated HOME/XDG and an absent legacy fallback. The test-only preload is passed only to the first Blood child; the proposed restart gets neither preload nor hook descriptors. Credentials stay in private files/in-memory HTTP headers, never argv/environment/logs. Both runtimes bind only loopback in private network/PID/tmp namespaces. No timers/sleeps select the boundary; the outer timeout is only a hang guard.

The proposed retry oracle is source-derived `200 {"protocolVersion":1,"status":"alreadyPresent"}` for surviving linked bytes with no committed key/catalog. The proposed pre-retry catalog-gated read oracle is 404/NOT_FOUND. **Neither response has been observed in this slice.** No fabricated successful read/retry outcome or broader recovery closure is claimed.

## Gates and ABI actually completed on the second invocation

- Cached locked offline Nix dev shell; Blood 0.0.23 (`304e45c1`, store `ce5d0f30`), Clang 21.1.8, Bun 1.4.2; no target/CPU override.
- C11 `-Wall -Wextra -Werror -shared -fPIC` interposer build.
- `blood --db "$OUT/store" check nanosync_cli.main` passes.
- Scoped lint of `cli/server.blood`, `server-storage/objects.blood`, `server-storage/server.blood`: **0 findings**.
- Fresh `nanosync_cli.main` build passes.
- Strict TS with `--noUncheckedIndexedAccess`, full Bun/DOM libraries: passes, empty log.
- Private runtime kernel net/PID namespaces differ from parent, `/tmp` is tmpfs, only `lo` exists: pass label observed.
- Offline codehygiene execution: C has no squiggles; TS has statement-wall/layout findings. No cleanup/refactoring rerun was spent on those findings after the live failure.
- Production/pin/dependency diff gate is empty. No native/Blood test suite was run separately; the new live fixture is the focused behavior test and is red.

Linux x86_64. CLI: stripped ELF64 little-endian dynamic PIE, GNU/Linux 3.10.0 note, loader `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Its dynamic symbol table imports `linkat@GLIBC_2.4`; the interposer exports only `linkat`, with the libc five-argument ABI. Interposer is an unstripped ELF64 shared object linked to the same glibc 2.44-25 and libdl. CLI dependencies include locked llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, curl 8.22.0, libunistring 1.4.2 and zlib 1.3.2. Full ABI paths are in the retained build log; no portability/support-floor certification.

Built SHA-256:

- CLI: `16b1c2058145e07655fe2bff1eecc369882729a5a26b1ce78f0e24089ca06f0f`
- Interposer: `e0e10809db98a278518b6e063c641fa88216b5fa630964a388b86308f71683b6`
- Unchanged `server-storage/disk.c`: `1655db74306407efd97bdac386a01c3d05a434b547eefffa7bcd34471bac8992`

No successful restart result, actual before-retry read classification, exact committed same-key result, no-duplicates/unrelated-state proof, normal successful lifecycle stop or coordinator verification is claimed. This historical attempt remains incomplete; see the separate passing follow-up below.

## Ordinary HTTP crash, restart and retry at clean 3381883

The retained test-only interposer, fixture and replay runner exercise the normal copied Blood CLI against an owned legacy-format singleton-vault store seeded via real enrollment. No production source, dependency or pin changed. The interposer calls real `linkat` first and holds only the exact scoped stage/destination from the fixture; fixed segmented `POST_LINK` and keepalive barriers precede the deliberate SIGKILL. Restart uses the ordinary CLI with no hook.

The first focused run observed real authenticated post-link receipt, identical stage/destination inode and bytes (`nlink=2`), no committed target catalog or key, SIGKILL and reaping, stale lease replacement, stage reclaim with linked inode intact (`nlink=1`), an authorized pre-retry `404 NOT_FOUND`, and same-key `200 alreadyPresent` with committed catalog. It stopped at the exact result-ledger assertion. The fixture had expected a named-vault operation; the actual persisted vault is proved to be a legacy singleton (`singleton=1`), for which the correct operation is `put-object-v1`. Only the test oracle was corrected; digest, caller identity, exact stored result, one terminal record and expiry checks remain. Normal startup scanner changes on pre-existing catalog rows are restricted to verified integrity fields with bounded timestamps; all other authority and schema are compared exactly.

One coordinator rebuild and focused runtime rerun passed after that correction: all stages above, `COMMITTED_KEY_PASS`, authenticated 200 byte-exact readback, repeat same-key 200 with unchanged committed state, no duplicate file/stage and unrelated-state preservation, ordinary SIGTERM, no residual owner, and private and host scratch cleanup. The earlier archive hashes still match. The first run and coordinator rerun are the only live invocations in this continuation.

```sh
bash -n blood-client/interop/server-publication-restart-replay.sh
bash blood-client/interop/server-publication-restart-replay.sh "$PWD/.cache/server-publication-restart-3381883/replay-fresh"
```

Runner accepts the pinned base or a descendant with unchanged protected sources. It builds fresh offline in private net/PID/tmp with pinned Blood 0.0.23, Clang 21.1.8, Bun 1.4.2, strict TypeScript, normal CLI check, selected lint (0 findings), ELF/linker ABI check, and exact allowlisted runtime labels. CLI ELF64 x86-64 dynamic PIE uses the pinned Nix glibc 2.44-25 loader and imports `linkat@GLIBC_2.4`; test interposer exports the libc `linkat` ABI. Coordinator artifacts in `.cache/server-publication-restart-3381883/coordinator/` contain safe labels, ABI and source hashes, no ELF, database, frame, credential, or raw child streams. No cross-version deployment, power-loss, multi-tenant, or full recovery parity claim.

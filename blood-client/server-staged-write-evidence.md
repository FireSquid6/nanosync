# Private staged writer from clean `272e3b8`

Bounded implementation with one coordinator native/sanitized replay on final source. Started at clean `272e3b8`; no fetch, agents, goals, dependencies, crypto changes, host/mobile work, Git staging/commit/push or product/default changes.

## Checklist / scope

- [x] Only production edit: `server-storage/disk.c`, factoring the existing `nanosync_server_put` body into a private owning writer and synchronous adapter. Read [write-stop evidence](server-write-shutdown-evidence.md), [staging evidence](server-staging-evidence.md), their native fixtures, all put declarations/callers, and Blood storage/upload handling. No Blood, FFI/allowlist, cap, transport, catalog, layout or ownership-policy edits.
- [x] One stack owner retains one parent fd, staged fd, PID/UUID name, destination leaf, sticky error and **u64 expected/received** counts. Caller must retain the existing exclusive storage ownership and disk lifetime; owner must not be copied. No heap allocation or payload copy. Append takes at most **65,536 bytes**, rejects excess remaining length before writing, handles short writes/EINTR, and counts actual bytes. Failed begin/append latches an error in the owner; finish/abort consumes resources rather than retrying writes/publication.
- [x] Finish alone can publish, only after exact length; incomplete finish returns private `-EBADMSG`. Oversized append returns private `-EFBIG`, a consumed successful owner rejects reuse with `-EBADF`. These new private misuse/length results are not new public options or HTTP mappings; the existing complete-buffer adapter cannot reach them with valid input.
- [x] Existing random name generation, private ownership/0600, exclusive stage creation and no-replace link remain. Begin calls the existing parent lookup/create once; append performs no parent lookup/mutation, flush or publication. Abort never removes parent directories. No extra parent mutations or directory rollback.
- [x] Preserve old adapter order: stage fchmod → bounded writes → file fsync → file close → pre-link stop check → link → stage unlink → original short-circuit parent/staging fsync expression → parent close. Error paths skip file fsync as before but still close/unlink/directory-sync once a stage exists. First error wins; parent close remains ignored. Existing early RAND/open/parent failures and their close/errno behavior are retained, not repaired. Close, unlink, fsync and link are not newly retried. A cleanup error after publication can still return failure with a published object, as before.
- [x] Stop remains `-ECANCELED` at entry, before stage creation, before each actual write/EINTR retry, before file fsync and immediately before link. **No new stop check or abort decision after successful link.** No race-free signal-to-link or bounded disk-latency claim.
- [x] Production adapter retains its ABI and full-buffer caller behavior. Blood's EEXIST comparison and other-error Storage mapping are unchanged; disk success still precedes catalog/result/commit. Existing filesystem/database atomicity limitations remain.

## Deterministic native verification

New `interop/server-staged-write-test.c` includes the implementation solely to reach static private functions, following the existing staging-guard fixture convention. It checks three appends (1 / 65,536 / 2 bytes), exact counters, one unchanged stage name, absent destination even after all bytes arrive, stage ownership/0600/size/nlink, exact published bytes, and no-replace preserving existing inode/bytes. Incomplete finish and explicit partial abort leave no publication; excessive remaining length and append size fail without writing and cannot be retried. A **64 GiB expected count** is retained exactly while only three bytes are written, then incomplete finish cleans it up: **not an actual 64 GiB transfer test**. All cases check empty staging, fd baseline, normal disk reopen and scratch removal.

Unchanged `interop/server-write-stop-test.c` links real disk.c separately and retains actual real-handler SIGTERM/SIGINT write-stop, EINTR, short-write, zero-length, no-replace, pre-link and successful post-link cleanup assertions. Existing synthetic `server-staging-test.c` also passes unchanged. The final coordinator replay added a wrapped mode-setting failure: the sticky begin error prevents append/publication and cleanup removes the stage. All five isolated checks matched the labels below, with empty diagnostics and owned scratch removed. No HTTP or broader runtime reruns.

Exact replay from repository root:

```sh
bash -n blood-client/interop/server-staged-write-replay.sh
bash blood-client/interop/server-staged-write-replay.sh
# Optional separate owned evidence directory for t41:
# bash blood-client/interop/server-staged-write-replay.sh /path/to/owned/evidence

git diff --check
git diff --cached --exit-code
```

The **single retained runner** contains every exact build, wrapper, sanitizer and sandbox command. It uses `blood-client`'s unchanged locked `nix develop --offline path:.`, Clang **21.1.8**, warnings-as-errors and native plus **ASan+UBSan** variants; no installs/downloads. Final focused replay passed after paragraph/line-wrap cleanup and adding byte-preservation verification; the first focused replay also passed before those edits. No broader build or runtime suite was run.

One ignored artifact directory, `.cache/server-staged-write-272e3b8/`, retains final build/ABI/hygiene log, source/runner/lock snapshots and SHA-256 manifest, safe runtime summary and empty runtime stderr. No ELFs, HOME, credentials, databases or deployment state retained. Final owned build scratch `/tmp/ns-staged-write.Bb7Lha` was removed and absence asserted. Private kernel net/PID namespaces differ from the parent; only loopback is visible in `/proc/net/dev`; `/tmp` is tmpfs, home/sys hidden, checkout/host read-only, only owned OUT writable. Fixtures synchronously finish, remove/assert their scratch, and return with empty stderr; PID-namespace teardown contains only owned processes. No sleeps/polling/timing-selected boundaries; timeout is hang protection only.

Exact final summary:

```text
PRIVATE_NET_PID_TMP_PASS
staged-native_PASS_STDERR_EMPTY
staged-asan_PASS_STDERR_EMPTY
stop-native_PASS_STDERR_EMPTY
stop-asan_PASS_STDERR_EMPTY
staging-guards_PASS_STDERR_EMPTY
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

ABI scope: native development fixtures are dynamic ELF64 x86-64 PIE, existing glibc **2.44-25** loader and OpenSSL **3.5.8**; unchanged stop fixture additionally links existing llhttp. `nm -g --defined-only disk.o` lists only existing `nanosync_server_*` entry points, no writer symbols. Put stays `int32_t(void *, const char *, const unsigned char *, uint64_t)`. Full loader/linkage/digests are in the artifact; no portable/support-floor or byte-identical build claim.

Hygiene: no changed production lines flagged after splitting the owner name fields/open call and adding fixture paragraph boundaries. Retained fixture duplicate-block warnings describe deliberate explicit case setup/assertions, not equivalent production logic; no test framework abstraction added. Four old disk warnings remain untouched. Installed hygiene 0.5.0 advertises 0.8.0; no update.

## Next slice — plan only

1. Define an authenticated, validated upload-header handoff before stage creation: preserve existing auth/vault, version, canonical length, object kind/ID and idempotency/replay/error ordering. Do not hold a SQLite write transaction across network receipt.
2. Only after that contract is explicit, connect a single owned stage to bounded body delivery and exact EOF/length handling, retaining frame/checksum validation before finish and catalog/result/commit afterward. Disconnect, parser failure and pre-link stop must abort; post-link handling must retain current publication/error semantics. Resolve existing-object comparison/replay and transaction revalidation explicitly before implementing the seam.
3. Add deterministic header/body/stage barriers and authenticated EOF/retry/catalog evidence in that separate slice. Do not raise limits, advertise 64 GiB, add inactive public options or change defaults here.

**Not established:** HTTP streaming, actual 64 GiB transfers, asynchronous disk I/O, broader availability/load, filesystem fault injection, power-loss durability or parity completion. Existing 8 MiB upload/advertised cap and 64 MiB read ceiling remain; all broader checklist gates stay open.

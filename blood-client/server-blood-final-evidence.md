# Private Blood final-upload transaction seam from clean `a6a5c08`

**Production-used buffered extraction and private staged composition only. No native/Blood live-wire connection or streaming opt-in.** Started with clean `a6a5c08`. The coordinator independently ran the checked-in replay once in fresh scratch: scoped preview build, all 12 native Blood tests, check/lint and teardown passed. No serving process or broader rerun. No new exports, dependencies, pins, schema, FFI, transport/disk code, receive defaults/caps, agents, goals, commits, deployment or mobile work.

## Contract / checklist

- [x] Read `objects.upload`, ordinary/bootstrap callers, authorization/current-vault/replay/result/storage helpers, shared admission tests, frame parser, [native final-validation evidence](server-final-validation-evidence.md) and both existing focused replay scripts.
- [x] One private `upload_transaction` is now used by production buffered `upload` and private `finalize_staged_upload`. Its transaction body is the old body: request digest/operation, `BEGIN IMMEDIATE`, deferred best-effort rollback, current `require_vault`, exact replay-result validation/commit, callback, exact catalog match or insert/integrity reset, terminal result persistence, commit, original JSON reply/status. Replay is 200 even for a stored terminal result; first store remains 201; byte-equal duplicate remains 200. Publication still precedes catalog matching. SQL rollback does not undo a durable object link.
- [x] Buffered authority, target/method and canonical header validation remain at the original ordinary/bootstrap boundaries. Length/header errors still precede transaction/replay; replay precedes body evidence/hash/publication. The body callback preserves frame → checksum → key construction → `Disk.put` order, including direct-call malformed-ID/short-body behavior. No new authorization requirement was imposed on bootstrap. Existing collision/error mapping and limits are unchanged.
- [x] `validate_upload_frame` accepts only actual prefix and actual full count, not a full object buffer. Actual/advertised count mismatch wins, then the existing parser/version/limit mapping, kind/ID/vault equality and complete length. Buffered code lends at most 80 bytes without copying the body; short bodies cannot cause an unchecked header slice. Staged tests use the same function, not a second parser/crypto implementation.
- [x] Private staged finalization takes the actual request, pepper and verified prefix/count/digest, **not an admission identity**. It freshly authorizes the actual request/current vault, parses the actual target, checks method/headers, then enters the exact same transaction. Only after current-vault/replay does it inspect evidence, compare checksum and invoke the scoped publisher with the authorized storage key.
- [x] Publisher is a second-class capturing callback, never stored or exported. Caller retains exclusive ownership of the same verified stage and must defer disposal on every exit, including replay/error. Only callback invocation permits bind/publication; it must preserve `Disk.put` no-replace and byte-equal collision semantics. Prefix/count/digest are evidence, not authority. This contract is private and not a new FFI or typed native-owner transfer API.
- [x] Four new deterministic tests use real migrated in-memory SQLite, real enrolled/revoked device credentials, current vault/tombstone state, OpenSSL-backed existing digest functions and real `Disk.put/read/size`. Their explicitly linear **test-only** owner captures bytes and tracks publisher calls; it is not the C validation owner. Harmless structurally valid 97-byte opaque chunk fixture is shared with the buffered admission regression; no AEAD-valid-object claim.
- [x] Exact success/replay/duplicate JSON/status/content-type and full stored bytes; zero publisher calls and unchanged held bytes on replay/key reuse/corrupt terminal evidence; rollback of all catalog/result/session/head snapshot columns and a callback SQL sentinel on publish failure, catalog conflict and injected persistence failure; fresh transaction after rollback. Existing-object bytes survive collisions. Duplicate publication precedes catalog conflict and resets unhealthy integrity only on exact catalog match. No terminal result is persisted on failure.
- [x] Buffered/staged error-order matrix: actual length, magic, object/crypto version, kind, vault, ID, complete length, parser limit and checksum; malformed short prefix; auth before target/header/evidence, target before method, method before headers; canonical headers still precede replay. Admission then tombstone/revocation rejects before evidence/publication even with an existing replay record. Existing buffered test also exercises current-vault rejection using a previously authorized identity.

## Focused verification and replay

```sh
bash -n blood-client/interop/server-blood-final-replay.sh
bash blood-client/interop/server-blood-final-replay.sh
git diff --check
```

Pinned offline Blood **0.0.23** (`#304e45c1`, store vintage `#ce5d0f30`), exact existing Nix-store binary, Clang **21.1.8**, unchanged flake/package locks. One focused preview build per runner invocation; no serving process is launched. Focused **native Blood** tests select only `upload_final_tests`, `upload_admission_tests`, `server_tests`, `vault_tests`: **12 picked/executed/passed, 0 failed/skipped/refused**. Scoped check passed; scoped lint reports **0 findings**. Blood and shell files are outside codehygiene's supported extensions; no unsupported-language hygiene score is claimed.

Final complete replay output:

```text
PRIVATE_NET_PID_TMP_PASS
FOCUSED_BUILD_PASS
FOCUSED_NATIVE_PASS
FOCUSED_CHECK_PASS
FOCUSED_LINT_PASS
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

Runner verifies private network/PID namespaces, tmpfs `/tmp`, loopback-only interfaces, read-only checkout and owned writable scratch. All fixture roots are removed. Blood retains its `blood-publish-1000` compiler directory in private TMPDIR; final scratch removal removes that too. No wall-clock test sleeps/deadlines; outer timeout is only a hang guard. Static byte comparisons against `a6a5c08` protect auth/route/request/storage/schema/FFI, C transport/disk, pins and native read/staged fixtures. No native C replay was rerun: [its separate previous evidence](server-final-validation-evidence.md) remains native-only. The historical stream replay's unchanged-Blood guard is historical, not a new combined-wire replay.

Artifacts (ignored): `.cache/server-blood-final-a6a5c08/{focused.log,static.log,source.sha256,tmp-entries.log}`. Final source digests:

```text
2de46bd5382182641005257ef7866b97d7272e77fcaab146f5b4dcf624df2bc9  server-storage/objects.blood
849893b693340f3d814214d7443d2e161ef3f139266857374ca8be08f4b65efc  server-storage/upload_final_tests.blood
32816e1b6d559812e9186a634b4e9674d6f69d519f473514a3ae7e7e4f93ca4d  server-storage/upload_admission_tests.blood
cdd6fa7a3330001caa9e582459201c2147e111a1a1537e41474724705d1d89e8  interop/server-blood-final-replay.sh
cebef6019910cebbb04f0869d2765a58905fdf61f92fa53671b365a64a73ac18  built disposable preview (removed)
```

There were **five focused runner attempts**, not five clean passes. Retained `attempt-1.log`/`attempt-2.log`: builds and 8 old tests passed, 4 new tests refused for missing fixture capability/failure annotation. `attempt-3.log`: 11/12 passed, fixture seeding failed against immutable-record protection; corrected test seeding uses valid INSERT/DELETE fixture operations, never drops/disables schema protections. `attempt-4.log`: build/all 12 tests/check/lint passed, then overstrict empty-TMPDIR assertion failed. Final runner distinguishes fixture directories from compiler scratch and removes the entire owned scratch. All attempts' owned scratch was removed by the exit trap. Only the last invocation is a complete replay pass; the runner did repeat its focused preview build during correction.

## t41 handoff / remaining boundary

The callback/effect/linear borrowed-owner path fits the exact shared Blood transaction and is compiled/tested; no extraction blocker or policy workaround was necessary. The remaining integration boundary is unchanged: native ingress/sink retains disposal ownership; native verification must supply actual successful evidence from the same sealed fd, and the owned native publisher must bind the supplied key only after this gate, preserve duplicate-byte/conflict behavior, and keep socket/reply/stage disposal exact on success, replay and error. No native-owner handle or socket is connected here. Do not enable a production selector based on this seam alone.

Not checked: live native-to-Blood authenticated upload, native stage collision adapter, HTTP success/error/close sequencing, new crash-durability or concurrent namespace fault injection, fairness/load, broader tests/builds, deploy or mobile. Existing synchronous SQLite/disk latency and post-link-error/orphan-object behavior are intentionally unchanged. No parity checkbox closes.

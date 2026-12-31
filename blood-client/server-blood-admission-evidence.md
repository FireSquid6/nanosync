# Read-only Blood upload admission from clean `8796761`

## Contract / checklist

- [x] Production extraction only: private `object_target(path) -> (ObjectKind, str)`, shared `object_name(name, id) -> (ObjectKind, str)`, and `upload_length(Request, ObjectKind) -> u64`, all `fails { Error }`. No new public API. Normal object routing uses the target helper; bootstrap uses the same name helper and existing `upload`, hence the same header decision.
- [x] Tests privately compose **actual `authorize` → target → PUT method → `upload_length`** on a `Request` with an empty body. This composition is for ordinary object candidates, not a replacement for global routing (`presence`, bootstrap and unrelated routes retain their own dispatch). Query stripping matches `route`; target grammar is `/v1/objects/{chunk|manifest|revision-private}/{lowercase-64-hex}` with no trailing/extra segments.
- [x] Ordinary production order remains authorization (credential, selected/live vault), target kind/ID, method, then upload metadata. Bootstrap still checks method, proof and context before kind/ID and shared upload. No header checks moved ahead of those boundaries.
- [x] Metadata order is unchanged: protocol `1`, object format `1`, canonical positive decimal length plus lowercase checksum and existing idempotency-key predicate, maximum, minimum. Chunk **97..4,194,400**, manifest/revision-private **109..8,388,608**; advertised/transport caps unchanged.
- [x] The remainder of `upload` is unchanged: request digest/operation → `BEGIN IMMEDIATE` → `require_vault` → replay/result validation/commit/return → frame length/header/kind/ID/vault → ciphertext digest → disk put → catalog/result persistence → commit. No admission transaction, replay lookup/consumption, stage or disk call. No cached identity is fed into final normal routing: its `authorize` still runs fresh.
- [x] No transport attachment/streaming opt-in, crypto/dependency/schema change, agents, goals, commits/push, host/mobile change or deployment. The coordinator ran the checked-in replay once in fresh scratch: all eight focused native tests, scoped check/lint, native/FFI/schema/cap/pin checks and cleanup passed. No live or broader runtime rerun; no parity gate closes.

## Deterministic focused evidence

`upload_admission_tests.blood` uses existing `auth_database`, `auth_session`, enrollment approval/denial and revocation helpers with explicit event times. No sleeps, deadlines as assertions, random frame generation or clock-dependent expectations. The synthetic 97-byte frame exercises server opaque-frame acceptance, **not cryptographic validity**.

Coverage: accepted empty-body headers for all kinds and cap endpoints; protocol/format priority; malformed/noncanonical/overflow/zero length; short/over-cap length; invalid checksum/key; malformed target/method; unauthorized, malformed selected vault, absent vault (403), deleted vault (410), denied and revoked credentials. Real final `handle` refuses after successful admission followed by revocation. A saved internal identity passed to existing `upload` after tombstoning still fails `require_vault` before replay/body checks.

Admission runs with SQLite `query_only=ON`; before/after snapshots compare **every column** of ordered catalog, idempotency records, upload sessions and heads, plus unchanged `total_changes()` and a successful fresh BEGIN/ROLLBACK (no transaction left open). Checks run against both empty tables and existing stored/result/active-session rows, including a malformed admission against nonempty state. Ordinary regression covers empty-body length failure without key consumption, checksum failure with exact unchanged state/no published file, successful 201 with byte-exact disk readback, same-key empty-body 200 replay with unchanged state, and changed-digest 409 before body checks. Existing server replay-result tests and bootstrap transaction/upload tests also run.

Final replay passed: **8/8 native tests; zero skipped/refused**, scoped production check, scoped lint (**0 findings**), namespace/temp checks, unchanged native/FFI/auth/Request/schema/package/pin byte comparisons, clean diff whitespace and empty index. Earlier attempts exposed missing private package-cache visibility, Blood type/failure/linear-consumption errors in the new fixture, then compiler temporary output outside its private TMPDIR; these were corrected. No broad suites or live runtime run.

## One coordinator replay

From repository root:

```sh
bash -n blood-client/interop/server-blood-admission-replay.sh
bash blood-client/interop/server-blood-admission-replay.sh
# Optional argument: a separate owned evidence directory.
```

The retained runner pins the existing Blood **0.0.23 (#304e45c1, store vintage #ce5d0f30)** store executable and unchanged locked offline Nix shell (Clang **21.1.8**). It copies only already-cached package receipts/sources to owned scratch; no fetching/installing. Test/check/lint execute inside private net/PID namespaces, tmpfs `/tmp`, private HOME/TMPDIR, hidden host home/sys, read-only checkout/host and owned OUT writable. Loopback-only interfaces and distinct namespace IDs are asserted. The 240-second outer timeout is only hang protection. Owned scratch is removed/asserted absent on success and trapped on failure. Safe PASS labels appear on stdout; focused diagnostics and source/pin digests remain in ignored `.cache/server-blood-admission-8796761/`. No binaries, databases, credentials or HOME retained. Codehygiene does not support Blood/shell; Blood lint and shell syntax were used, not a fabricated hygiene score.

## Exact ABI boundary / limits

`storage.blood`, `request.blood`, `auth.blood`, `transport.c`, `disk.c`, package/schema and pins byte-match `8796761`. No Native declaration, C export, FFI allowlist or layout change. Existing Blood `Native.put(Ptr<u8>, CStr, [u8]) -> i32` remains C **`int32_t nanosync_server_put(void *, const char *, const unsigned char *, uint64_t)`**. Existing ingress-next/field/body-length/body decoding and full-buffer ownership remain unchanged; no header-admission FFI or transferable authority token exists. This is source-boundary ABI evidence, not a fresh product ELF/linker/portability certification.

**Still open:** connecting the private native header pause to authenticated Blood admission, fresh final authorization/replay revalidation without a transaction across network receipt, bounded staging/delivery/abort/publication, live HTTP streaming and load/concurrency behavior. Successful header admission grants no reservation, replay result or promise of later acceptance. Existing disk/SQLite atomicity and synchronous-work limits remain.

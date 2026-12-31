# Private staged single inspection — clean `8a6e5b4`

Implementing run and one independent coordinator replay passed; not production serving qualification. Started clean at `8a6e5b4e8bec9e0d8ed29cc6b8b167a68181888c`.

## Contract / checklist

- [x] Private `stream_validation_start(owner, NULL)` seals the exclusive stage, then uses the existing inspector once: exact length/EOF, private regular fd, stable identity/stat, first 80 bytes and actual SHA-256. Take remains one-shot and success-only. Evidence proves inspection, **not request-checksum agreement or authority**.
- [x] Non-NULL expected-digest mode retains its comparison before successful evidence/take and automatically marks a successful match. Mismatch remains sticky `-EBADMSG`; no existing strict caller changes.
- [x] Actual-evidence mode must explicitly `stream_validation_match` the caller's request digest after take and before bind. Missing/invalid-sized input refuses with sticky `-EPERM`; unequal SHA refuses with sticky `-EBADMSG`. Both bind and publish require the match. Existing identity, cancellation, no-replace and byte-equal collision gates remain.
- [x] Blood freshly authorizes the actual request and checks current vault/replay before lazy evidence; frame/identity/length errors still precede checksum errors. Only then does its private publisher receive **`request.checksum`**, decoded to 32 bytes at the fixture FFI. It does not substitute the evidence digest for the request digest.
- [x] Reused enrolled/encrypted 4 MiB TCP fixture: exact **201**, GET/readback, matched changed-body replay **200**, byte-equal new-key **200 alreadyPresent**, five exact buffered-equivalent frame/checksum errors, and post-receipt revocation **401**. Metadata snapshots and original stored bytes remain checked. No publisher on error/replay/revocation.
- [x] Fixture counts actual existing OpenSSL digest initializations during evidence, not callback invocations: **one per fresh body**, zero on replay/revocation. Deterministic borrowed-copy checks on the completed owner prove no bind without matching, missing digest refusal and wrong-digest stickiness even after retrying the correct digest. Copies never dispose/publish shared descriptors.
- [x] Focused native Blood test/check/lint, warning-clean C syntax/object compilation, unchanged production disk exported symbols, exact ten-symbol fixture ABI, Bash syntax and whitespace diagnostics.
- [x] Pinned offline private net/PID/tmp replay; only loopback, owned children reaped, sockets/stages disposed, fixture roots empty and source/build/cache scratch removed. One final coordinator replay in separate owned scratch; no agents.

## Exact source / FFI / ABI

Changed production source is limited to private owner helpers in `server-storage/disk.c`, private `finalize_staged_upload` publisher arguments in `objects.blood`, and its synthetic test helper. No production manifest/selector, standard cap, transport, auth, protocol, crypto implementation, schema or dependency changes. `upload_transaction` and buffered `upload` remain unchanged.

The fixture's sole ABI change from the [ten-symbol replay ABI](server-staged-replay-evidence.md#exact-local-abi) is:

```c
int32_t ns_fixture_publish(void *owner, const char *key,
    const unsigned char *request_digest, uint64_t request_digest_size);
```

Blood declaration: `publish(handle: std.ffi.Ptr<u8>, key: std.ffi.CStr, digest: [u8]) -> i32`. Digest is borrowed only for the call; slice flattens to pointer + `uint64_t`. No evidence/fd/owner pointer is newly exposed. Evidence remains exactly 112 bytes, with received length obtained from the same owner. The disposable overlay alone exports the fixture symbols. Emitted LLVM signatures for all ten definitions are asserted, including return types and argument order, with target `x86_64-unknown-linux-gnu`; full datalayout is retained in `bridge-abi.txt`. Production disk global definitions are compared against the pinned base.

```sh
bash -n blood-client/interop/server-private-upload-replay.sh
bash blood-client/interop/server-private-upload-replay.sh
# Sole optional argument: separate artifact directory for coordinator replay.
git diff --check
```

Runner asserts the full base SHA, Blood 0.0.23 `#304e45c1` / store vintage `#ce5d0f30`, Clang 21.1.8 and unchanged protected sources/pins. Uses existing locked Nix inputs and copied package cache, `BLOOD_OFFLINE=1`, `nix develop --offline --no-write-lock-file`, and no daemon/fetch/install. Syntax/object compilation uses `-Wall -Wextra -Werror`; diagnostic LLVM `-O0` retains only the existing `_FORTIFY_SOURCE` warning.

## Results / teardown

Artifacts: `.cache/server-private-upload-8a6e5b4/` and its `coordinator/` replay directory: `focused.log`, `bridge-abi.txt`, `disk.symbols`, `source.sha256`, `cleanup.log`; local hygiene in `hygiene.log`. Focused result: **1 picked/executed/passed, 0 failed/skipped/refused**, check passes, lint **0 findings**. Ten exact client exchanges; both replay and revocation report `publications=0 staged=1 inspections=0`. All runner `_PASS` gates pass. The coordinator independently rebuilt and replayed the same overlay once in fresh scratch, confirmed all ten ABI definitions, two zero-inspection replay/revocation cases, seven one-inspection fresh cases and teardown. No broader tests.

Accounting: three setup-only failed invocations (unexported shell variable, inaccessible Git worktree metadata inside private `/home`, then feature-macro ordering after the test-only digest counter include), followed by the first coupled pass; final diagnostic runner then replayed by the worker. The independent coordinator invocation above was separate. Every invocation used exit-trap cleanup. C hygiene 0.5.0 reports no fixture squiggles; disk findings are pre-existing unchanged lines (including the 112-byte evidence declaration), not new logic. Available 0.8.0 was not installed.

No broad suites, separate synthetic-test execution, sanitizer/fault/concurrency/latency or large-object qualification. Exclusive storage/owner lifetime is still mandatory; stable-stat checks do not defend against a malicious concurrent storage writer. No default-serving, 64 GiB or release claim, parity checkbox closure, deps, agents, commits/push, goals, host/mobile or deployment work.

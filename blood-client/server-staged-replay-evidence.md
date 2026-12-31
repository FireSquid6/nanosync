# Private staged replay ordering — clean `a5da395`

For t41 integration; **not a production selector or serving qualification**. Started clean at `a5da39526932c3ae63cfe28e4c3ea89423d0e3e8`.

## Scope / checklist

- [x] Split private `UploadFixture.stage` (complete TCP receipt only) from one-shot lazy `evidence`.
- [x] Shared `finalize_staged_upload` invokes evidence inside unchanged `upload_transaction`, after fresh actual-request authorization, target/method/header checks, current vault and replay. Existing synthetic finalizer tests adapt only their helper; their assertions remain intact.
- [x] Real full-length matched same-key/same-metadata replay changes magic and hence SHA, but returns exact stored **200** without evidence/inspection or publication. Full catalog/result/session/head snapshot is unchanged after receipt; final disk bytes remain the original frame.
- [x] Genuine enrolled/encrypted **201**, exact TCP file-backed GET/readback, and new-key byte-equal **200 alreadyPresent** retained.
- [x] Production device revocation **after complete receipt, before inspection/verification** returns exact **401**, zero evidence/publish calls, unchanged upload snapshot. The prior [fixture evidence](server-private-upload-evidence.md) covered revocation **after verification**; this follow-up moves that boundary earlier, not a concurrent-race claim.
- [x] Fresh wrong magic / unsupported version / excessive frame length / inconsistent complete length / valid frame with changed payload produce **400 MALFORMED_REQUEST / 400 UNSUPPORTED_FORMAT_VERSION / 413 OBJECT_LIMIT_EXCEEDED / 400 LENGTH_MISMATCH / 400 CHECKSUM_MISMATCH**. Each also has wrong advertised SHA; frame errors retain priority. Each is compared directly with unchanged buffered `handle` for exact status/body, no publisher, and unchanged metadata.
- [x] One final passing pinned offline coupled native test, focused check/lint (including adapted `upload_final_tests.blood`), C diagnostics, Bash syntax, C codehygiene and diff whitespace checks.
- [x] Owned private net/PID/tmp namespaces; only loopback; all fixture sockets, children and stages closed/reaped/disposed, fixture roots empty and build/cache/source scratch removed.

The two-pass cost below is historical; the [clean `8a6e5b4` follow-up](server-single-inspection-evidence.md) retains this ordering with one inspection and a mandatory explicit native request-checksum match.

## Evidence contract, not a guessed errno mapping

The private lazy callback returns `(Vec<u8> prefix, u64 received, str actual_sha256)` from the same exclusive native owner. Receipt does not inspect, bind, publish or authorize success. Replay can reply at the completed-receipt phase; fresh publication still requires verified/taken evidence and unchanged native bind/publish checks.

The fixture first runs existing `inspect_file` on the same fd to measure actual SHA, then supplies that SHA to unchanged `stream_validation_start/step/take`. Its second pass seals and verifies the same fd and returns only verified evidence. Blood validates frame/identity/complete length **before comparing actual SHA with the request header**. This preserves error priority without turning native `-EBADMSG` into a guessed API error or returning unverified partial evidence. Native IO/ownership/verification failures remain storage failures, never success. Existing no-replace/collision checks remain untouched.

**Deliberate private cost:** two inspection passes on fresh requests, inside the final transaction; zero on matched replay/revocation. Exclusive owner/storage lifetime is required throughout both passes. No new production inspector, crypto implementation, relaxed verifier, or writable evidence field. This bounded full-length fixture does not establish short/overlong transport-failure API mapping, cancellation/fault injection, latency, large-object or concurrency suitability. Production buffered upload/transaction and all native production sources are unchanged.

## Exact local ABI

Only the disposable overlay manifest exports these **10** fixture symbols; no checkout manifest changes. Slices flatten to borrowed pointer + `uint64_t` length, opaque owner/disk are `void *`, key is borrowed NUL-terminated CStr. Owner is consumed only by close and cannot outlive Disk. Emitted target is `x86_64-unknown-linux-gnu`; exact datalayout/definitions retained in `bridge-abi.txt`.

```c
void *ns_fixture_open(const unsigned char *header, uint64_t header_size,
    const unsigned char *body, uint64_t body_size,
    const unsigned char *expected, uint64_t expected_size);
int32_t ns_fixture_field(void *owner, uint32_t index, char *out, uint64_t capacity);
int32_t ns_fixture_stage(void *owner, void *disk, uint64_t expected);
int32_t ns_fixture_evidence(void *owner, unsigned char *out, uint64_t out_size);
int32_t ns_fixture_inspections(void *owner);
int32_t ns_fixture_publish(void *owner, const char *key);
int32_t ns_fixture_calls(void *owner);
uint64_t ns_fixture_length(void *owner);
int32_t ns_fixture_reply(void *owner, const unsigned char *header, uint64_t header_size,
    const unsigned char *body, uint64_t body_size, int32_t file, uint64_t length,
    uint64_t start, uint64_t end);
int32_t ns_fixture_close(void *owner);
```

`evidence` requires output length 112 (80-byte prefix + 32-byte actual digest); received length comes separately from the same owner. `inspections` counts evidence invocations, each performing two passes. Stage/evidence/reply return zero on success; publish keeps native 0=stored, 1=identical, 2=conflict, negative=storage error. Close validates exact child response/EOF and reaps it. No socket/connection/fd or evidence pointer escapes to Blood.

## Replay and results

```sh
bash -n blood-client/interop/server-private-upload-replay.sh
bash blood-client/interop/server-private-upload-replay.sh
# t41 may supply a separate artifact directory as the sole argument.
git diff --check
```

Runner pins full base SHA, Blood 0.0.23 `#304e45c1` / store vintage `#ce5d0f30`, existing locked Nix inputs/cache and Clang 21.1.8. It overlays only the two changed Blood files plus the private fixture, removes the archived duplicate fixture test, and asserts unchanged protected source/pins outside those two files. No fetch/install or active serving.

Final result: **1 picked/executed/passed, 0 failed/skipped/refused**; focused check passes, lint **0 findings**, C `-Wall -Wextra -Werror` syntax passes. All eight runner `_PASS` gates pass, including namespace and cleanup. Ten exact client exchanges (9 PUT + GET); replay and revoked PUT log `publications=0 staged=1 inspections=0`. C hygiene 0.5.0: no squiggles (0.8.0 update advertised, not installed); used existing Nix Python+NumPy after default Python lacked NumPy. Diagnostic LLVM `-O0` emission retains the prior `_FORTIFY_SOURCE` warning only.

Artifacts: `.cache/server-private-upload-a5da395/{focused.log,bridge-abi.txt,source.sha256,cleanup.log,hygiene.log,attempt-1.log,attempt-2.log,attempt-3.log}`. Accounting: four runner invocations: first refused the newly archived duplicate fixture definition; second refused Bytes indexing (corrected to its Vec); third executed and failed the new complete-length fixture's expected error (corrected both encoded lengths to a valid smaller equal value); fourth passed. All attempts used exit-trap scratch cleanup. No broad suites or extra runtime selectors. Existing synthetic finalizer tests were checked/linted, not executed separately.

No default/cap/auth/crypto/schema changes, agents, goals, commits, push, mobile, deployment or gate closure. The coordinator ran the final replay once in fresh scratch: all ten emitted fixture ABI definitions matched the count, both replay/revocation showed zero inspections and publications, and the coupled test, check/lint and cleanup passed. No broader rerun; do not enable production streaming from this evidence.

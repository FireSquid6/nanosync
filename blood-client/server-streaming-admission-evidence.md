# Private header pause seam from clean `1168416`

The coordinator independently ran the checked-in replay once in fresh scratch: all four native/sanitized parser/ingress cases, symbol comparison, empty diagnostics and teardown passed. No broader runtime rerun. Parser-only groundwork, **not authenticated streaming**. No agents, goals, dependencies/crypto changes, commits/push, mobile/host changes or deployment.

## Checklist / contract

- [x] Read native `headers_end`, `request_parse_feed`, both runtime callers, parser/ingress fixtures, Request decoding, ordinary object route/upload, authorization/replay and the staged-writer next-slice plan in `server-staged-write-evidence.md`.
- [x] Production change only in `server-storage/transport.c`: an unused, static private `request_admission` wrapper with its own stable-address parser/settings and borrowed unread-tail span. Existing connection/parser/ingress layouts, exported symbols, ABI, caps and runtime callers remain unchanged. `unused` attributes are deliberate: no production caller or public/runtime opt-in exists.
- [x] Shared object-path recognition preserves existing GET behavior and query stripping. Only PUT to an ordinary chunk/manifest/revision-private path with a lowercase 64-hex ID and positive canonical Content-Length can pause. Existing HTTP version/Host/upgrade/TE/Expect/length-limit validation runs first, unchanged. This is **framing eligibility**, not upload metadata validation or authority; even a too-short frame can reach this private pause.
- [x] The private callback returns llhttp `HPE_PAUSED` at headers complete. `llhttp_get_error_pos` supplies the consumed boundary; the wrapper retains only `[position, input + size)` as a borrowed span. Caller must keep that span unchanged until resume or disposal, and must keep the owner at a stable address. No body callback, payload copy/allocation, stage creation, authorization, transaction, reply or acknowledgement occurs while a candidate is paused.
- [x] Explicit resume clears the retained span before executing it once, using `llhttp_resume`. Already received bytes are not counted twice. Feed while paused and repeat resume are refused without replaying the suffix. A suffix ending exactly at body completion completes; extra suffix bytes refuse. Header-ready is never represented as final completion.
- [x] Buffered feed retains its prior total-check/increment/execute ordering and exact-end completion precedence. Runtime receive loops and absolute deadlines are untouched; the private seam has no socket/deadline API and does not extend a deadline. Noncandidate framing falls through to existing buffered parsing/refusal.
- [x] No Blood source changed, so no Blood check/build was run. Optional metadata-helper extraction deferred to keep this slice native-only. No stage writer is connected.

## Preserved authority / publication ordering (read, not newly runtime-tested)

Request decoding still obtains fields before allocating/copying the full body. Ordinary routing still performs credential validation, selected-vault validation and `require_vault` through `authorize`, then kind/ID/method routing. Upload still checks protocol version, object version, canonical positive length/checksum/idempotency key, maximum and minimum, then digest/operation, `BEGIN IMMEDIATE`, `require_vault`, replay (validated result and commit/return), frame length/header/kind/ID/vault, ciphertext digest, disk put, catalog/result persistence and commit. Replay therefore still precedes frame/body validation. Nothing is hoisted across these boundaries.

The staged-writer plan remains separate: define authenticated header handoff, replay and transaction revalidation without holding a write transaction across network receipt; only then connect bounded stage delivery, checksum/frame validation, exact completion, abort/publication and catalog/result handling. This seam grants none of that authority and publishes nothing.

## Deterministic verification / exact replay

From repository root:

```sh
bash -n blood-client/interop/server-admission-replay.sh
bash blood-client/interop/server-admission-replay.sh
# Optional separate owned evidence output:
# bash blood-client/interop/server-admission-replay.sh /path/to/owned/evidence
git diff --check
git diff --cached --exit-code
```

The single retained runner contains exact build, ABI, sandbox and cleanup commands. It uses unchanged locked `blood-client/flake.lock`, `nix develop --offline --no-write-lock-file path:.`, Clang 21.1.8, warnings-as-errors, native and ASan+UBSan variants. Both compilation and execution run in private bwrap net/PID/tmp namespaces, read-only host/checkout, hidden home/sys, private proc/dev and only owned OUT writable on the host. Build inherits the Nix tool environment; runtime clears the environment. Runtime checks distinct net/PID namespace IDs, tmpfs `/tmp` and loopback-only `/proc/net/dev`; the unchanged ingress/EOF fixtures perform real private loopback socket exchanges. Outer 120-second timeouts are hang guards, not correctness clocks.

`server-parse-test.c` now checks every two-fragment header split against 0..11 same-buffer body bytes plus an excess-byte case, exact llhttp offset, no pre-resume body callbacks/allocation, paused feed rejection, exactly-once resume, exact total and bytes, bytewise headers and consumed-prefix mutation, unchanged default buffered PUT, incomplete EOF classification, disposal before resume, deferred allocation failure and total-budget/completion precedence both across the header pause and on later body feeds. Header guards include missing/zero/noncanonical length, method/route fallthrough, supported kinds, HTTP version, TE, Expect, duplicate length and over-limit refusal. Existing parser cases retain exact fields/copy, 0/11/4097/8 MiB capacity, allocation failure and real peer EOF cleansing. Unchanged ingress tests retain partial-request barriers, stable parser/settings pointers, tick/deadline preservation, injected expiry, EOF, stop/close/failure cleanup and the **16,889,256-byte** receive heap cap. No sleeps or elapsed-time assertions added.

Final local replay:

```text
PRIVATE_NET_PID_TMP_PASS
parse-native_PASS_STDERR_EMPTY
parse-asan_PASS_STDERR_EMPTY
ingress-native_PASS_STDERR_EMPTY
ingress-asan_PASS_STDERR_EMPTY
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

ABI evidence: baseline/current `nm -g --defined-only` type/name lists match exactly. Native fixtures remain dynamic ELF64 x86-64 PIE with the existing glibc 2.44-25 loader, OpenSSL 3.5.8 and llhttp 9.4.3. This is not a portability/support-floor or full runtime-binary ABI verification. Exact loader/linkage/source+lock digests and hygiene output are in ignored `.cache/server-admission-1168416/build-abi-hygiene.log`; safe runtime labels and empty stderr are alongside it. No binaries, HOME, databases or credentials retained. The runner removes/asserts absence of its unique `/tmp/ns-admission.*` build directory; namespace teardown disposes private tmp/PIDs/network. Initial build/runner failures (asset trigraph warning, intentional unused private entries, then hidden hygiene-tool mount) were corrected before the successful final replay.

Hygiene: touched production lines have no findings after line wrapping. Remaining old transport layout warnings and fixture duplicate-setup/assertion warnings were retained rather than introducing a test abstraction. No dependencies or tool updates.

**Not checked/claimed:** Blood metadata extraction, authenticated header admission, stage allocation/delivery/publication, HTTP streaming, larger caps, full server/runtime auth/replay regressions, load/concurrency, deployment or parity completion. Runtime authority/order behavior is preserved by leaving those paths unchanged, not established anew by these native tests.

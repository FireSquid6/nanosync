# Disposable staged upload in the real owner loop — clean `a8ac6f7`

**Verified test-only source overlay, not a shipping selector or preview/CLI parity claim.** Started clean at `a8ac6f7124a8d81925f5bfc73973f32d36e63d10`. No tracked production source, manifest, cap, route, dependency, crypto or schema changes. No agents, commits/push, goals, mobile, host or deployment work. The coordinator independently rebuilt and ran the focused scenario once in fresh scratch: ABI, committed upload with no transaction across body receipt, exact readback, replay/error/EOF/stop, and teardown gates passed. Coordinator scratch was removed.

## Integration boundary

Read the prior `server-private-upload.{c,-tests.blood,-replay.sh}`, [single-inspection evidence](server-single-inspection-evidence.md), private `ingress_handoff`/`ingress_stream` and `stream_validation`/inspector ownership, and Blood `finalize_staged_upload`/`upload_transaction`.

New files are exclusively `interop/server-owned-stage{.c,.blood,.ts,-overlay.py,-replay.sh}` plus this evidence. The runner archives the exact base into owned scratch and injects the C/Blood bridge. The exact-match Python patch changes only that archive's `server-storage/{server.blood,package.blood}` and `server-preview/main.blood`. `overlay.diff` records the applied patch. **Do not apply that patch to the shipping packages or install its binary.**

The built disposable preview accepts an additional, explicit final `--staged-upload-test` argument to its existing `--disposable-existing ROOT --port PORT` invocation. It cannot be combined with `--web-ui`. Without it, even the overlay binary uses normal `Native.ingress_open/next/close`; the shipping CLI/preview sources, ordinary invocations and default **two receive slots** remain unchanged. No environment selector or general configuration was introduced. The special option is deliberately absent from shipping usage/help.

This is the real chain:

```text
preview.main -> serve -> with_daemon_owner -> serve_owned
  -> private-file/metadata checks, pepper, staging reclamation, Disk.open, real listen_at
  -> same maintenance loop -> native handoff_next -> header-ready (-115)
  -> Blood copies actual request fields -> fresh pre-stage authorize/target/method/length
  -> native exclusive stage + same llhttp parser/scratch/framing -> complete receipt
  -> unchanged finalize_staged_upload -> fresh authorize -> current vault/replay
  -> lazy single inspection/take -> Blood frame/length/request-checksum validation
  -> explicit native request-digest match/bind/publish -> catalog/result COMMIT
  -> existing write_reply -> native release closes retained socket/connection/stage
```

No fixture listener, in-memory metadata, private replacement serving loop or direct policy call stands in for `serve_owned`. The normal queued file-backed GET uses the explicitly borrowed underlying ingress; the opaque preview owner is never cast to a different owner layout. Normal completed requests retain their existing connection/fd transfers and handler path. No copied stage owner, fabricated connection, cached identity or substituted evidence digest.

**Serial active-stage limitation:** this disposable mode synchronously drives one exclusive stage to completion/failure. Other receive slots, queued egress and periodic work do not progress while it waits. It retains existing absolute receive deadlines, bounded scratch and disk inspector; it is not concurrent serving, streaming parity, a capacity increase or a production candidate. Do not enable it by default.

## Ownership and transaction checks

- Native heap owner has a fixed address and exclusively contains the handoff, stream verifier and disposal counters. It borrows the live Disk and listener, which outlive it. No stage fd or mutable evidence pointer crosses the ABI.
- No stage exists before actual-request authorization and header checks. The pre-stage identity is discarded; finalizer authorization is fresh. Replay remains after complete framing but before inspection/publication. Native evidence is inspection, never authority.
- Successful `ingress_stream_begin` alone transfers the disposal callback. Failed begin leaves disposal with the preview owner. Each header-ready branch immediately registers a Blood `defer release`, including decode/auth/length errors. Stream EOF/stop/failure aborts and invokes the callback internally; later release sees it consumed. Release clears the spent sink before the next request.
- Publication already performs terminal native stage cleanup; the eventual callback consumes the logical owner without closing/unlinking it twice. Runtime assertions require exactly one disposal per created stage, at most one active stage. Open/close and fd borrows are explicit; owner close precedes Disk close.
- Blood has `BEGIN IMMEDIATE`/`ROLLBACK` self-checks immediately before and after native receipt, outside the finalizer transaction. More importantly, the fixture independently obtains and releases a SQLite writer lock **while the actual listener is waiting for the body**, after observing a real stage. Native receipt has no DB reference. The final transaction includes storage verification/publication but no network IO. `write_reply` runs only after finalizer return/COMMIT (or error rollback).
- Existing same-fd verification, explicit match-before-bind, stable stat/name identity, no-replace linking, collision behavior and error ordering are reused unchanged. No new crypto, checksum implementation or weakened verifier.

## Isolated live proof

Pinned baseline Bun `runServer` and existing `bootstrapWorkflow` seed an owned on-disk ordinary server fixture with a genuine vault, approved device/token and genesis. Baseline stops and releases its lease before the Blood preview starts on port 0. Existing `encryptChunk` produces a genuine **4 MiB plaintext / 4,194,400-byte encrypted frame**. The fixture never inserts upload catalog/results or fabricates ciphertext. Bun opens the same live `metadata.sqlite` only for snapshots/lock checks; no schema overrides.

One focused scenario, all through the actual listener:

1. Actual invalid bearer, headers only: exact **401** HTTP bytes, no stage/inspection/publication, authoritative metadata unchanged.
2. Actual approved PUT: queue header + 512 real frame bytes; wait for native `PREVIEW_STAGE_BEGIN`; exactly one private stage exists. External SQLite `BEGIN IMMEDIATE` succeeds while body is withheld. Send remaining bytes; exact **201** header/body through EOF. Catalog row and idempotency result are committed when success is observed; stage directory empty.
3. Actual authorized GET: exact entire HTTP response, headers, SHA and **4,194,400 bytes through EOF**, matching both the generated frame and final disk file. Uses existing queued file-backed read path.
4. Same key/metadata, complete changed-body frame (invalid magic and different actual checksum): exact stored **200** replay; zero evidence/publication calls, one stage disposal, unchanged catalog/result/head/session snapshots.
5. New key with that invalid complete frame: exact **400 MALFORMED_REQUEST**, one evidence call, zero publications, unchanged authoritative metadata and empty staging. This retains frame-error priority over the also-wrong checksum.
6. Fresh authenticated header + 512 bytes, then transport write EOF: **no response bytes**, zero inspection/publication, one disposal. Health remains exact 200 afterward; metadata unchanged.
7. Fresh authenticated header + 512 bytes, observe stage, external writer lock succeeds, then SIGTERM: **no response bytes**, one disposal, **exit 0/reaped**, unchanged metadata, empty staging, ownership lease absent, listener refused.

Snapshots include immutable object metadata, terminal idempotency rows, server head, password sessions and upload sessions. Periodic integrity timestamps are intentionally excluded so the test does not depend on maintenance timing. Synchronization is native phase output and socket/stream EOF, not sleeps or wall-clock performance assertions. Outer timeout is failure containment only.

Final native release tuples `(stages, evidence calls, publication calls, disposals)`:

```text
unauthorized   (0,0,0,0)
stored         (1,1,1,1)
matched replay (1,0,0,1)
malformed      (1,1,0,1)
short EOF      (1,0,0,1)
stop           (1,0,0,1)
```

The call counters are bridge-operation counters, not another digest-init measurement. This milestone reuses the prior single-inspection implementation unchanged. No new live post-receipt revocation race or complete checksum/error matrix was run; fresh final auth remains visibly in the unchanged finalizer, and prior fixture evidence covers the revocation boundary.

## Scoped internal ABI

Only the archive's allowlist exports these eleven symbols. Linux x86-64, `x86_64-unknown-linux-gnu`; LLVM return/parameter signatures and exact symbol set are asserted. Byte/result slices flatten to pointer + `uint64_t`; CStr is borrowed NUL-terminated text. All handles are opaque `void *`.

```c
void *ns_preview_open(int32_t listener);
void *ns_preview_ingress(void *owner);
void *ns_preview_next(void *owner, int64_t *result, uint64_t result_count);
int32_t ns_preview_field(void *owner, uint32_t index, char *out, uint64_t capacity);
int32_t ns_preview_fd(void *owner);
int32_t ns_preview_stage(void *owner, void *disk, uint64_t expected_length);
int32_t ns_preview_evidence(void *owner, unsigned char *out, uint64_t capacity);
uint64_t ns_preview_length(void *owner);
int32_t ns_preview_publish(void *owner, const char *key,
    const unsigned char *request_digest, uint64_t digest_size);
void ns_preview_release(void *owner);
void ns_preview_close(void *owner);
```

`next` requires result_count 2: NULL/-115 means header-ready, with socket and connection retained; ordinary terminal requests preserve the original transfers. -11 is a maintenance tick, -125 stop. `field` and `fd` borrow only the currently retained request; `fd` is -1 after stream failure and never transfers the descriptor. `ingress` explicitly borrows the underlying owner for unchanged queued GET use. `stage` returns 0 only for complete framed receipt. `evidence` requires exactly 112 output bytes (80 prefix + 32 digest), once after complete receipt; length comes from the same stage. `publish` requires the actual request digest, exactly 32 bytes, and keeps native outcomes 0 stored / 1 identical / 2 conflict / negative failure. `release` consumes the current request/stage resources, but keeps the reusable ingress alive; `close` consumes that owner. None may outlive the borrowed Disk.

## Commands, checks and cleanup

```sh
bash -n blood-client/interop/server-owned-stage-replay.sh
bash blood-client/interop/server-owned-stage-replay.sh
# t41: execute once with independent artifacts, before changing HEAD:
bash blood-client/interop/server-owned-stage-replay.sh \
  "$PWD/.cache/server-owned-stage-a8ac6f7/t41"
git diff --check
```

Runner pins exact base, Blood **0.0.23 #304e45c1 / store #ce5d0f30**, Clang **21.1.8**, Bun **1.4.2**, existing locked project Nix inputs and copied Blood package cache. `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, `nix develop --offline --no-write-lock-file path:.`; no install/fetch. It refuses changed protected shipping sources/pins. Build, diagnostics and runtime share private **network/PID/tmp** namespaces, only loopback, hidden host home and read-only checkout. Owned OUT alone is writable; proc/dev are private mounts.

Focused gates: optimized C `-Wall -Wextra -Werror` syntax check; eleven-symbol LLVM ABI assertion; strict TS check for only this fixture and imports; Blood preview-entry check; lint of injected bridge/changed owner/entry (**0 findings**); pinned preview build; the live scenario above. No broad/native Blood test suites or other runtime matrices. LLVM diagnostic `-O0` retains only the known `_FORTIFY_SOURCE` warning.

All final gates pass. Artifacts: `.cache/server-owned-stage-a8ac6f7/{focused.log,bridge-abi.txt,binary-abi.txt,overlay.diff,source.sha256,cleanup.log,hygiene.log}`. Final build SHA-256: `10e927b711f41e191770fef861067d45bcef1429241e17a32d5074a2773a7dad`; scratch paths embedded in builds mean a fresh verifier build need not have that same binary digest. ABI/dependency details are in `binary-abi.txt`.

Teardown: fixture kills/reaps its own child on error, stops baseline if still owned, closes its DB and removes its entire fixture root. Final success checks empty staging, lease/listener release, reaped preview and removed fixture directory. Runner removes only its known compiler/Bun cache directories (`blood-publish-UID`, `node-compile-cache`) under private OUT/tmp, asserts no other tmp entries, then deletes source/store/build/cache scratch via exit trap. Namespace teardown contains failures too. No `ns-owned-stage.*` scratch remains on host.

Accounting: eight runner invocations. First three stopped before runtime (TS resolution from archive cwd, typed-array default inference, Blood `.None` type annotation). Two seed-only attempts found and diagnosed Bun SQLite's need for explicit `readwrite: true` with `create: false`. The next two completed the live scenario but rejected tool-cache leftovers at the final cleanup assertion; the latter identified their exact names. The final run passed every gate after scoped owned-cache removal. Failed attempts retained only credential-free logs and always exit-trap-cleaned scratch; `attempt-1.log` through `attempt-7.log` record them. No serving package change was retained from any attempt.

Offline hygiene 0.5.0: C is clean after wrapping a long disposal line. Remaining TS/overlay findings concern long exact wire/SQL/source replacement strings and direct scenario layout; kept those literal assertions rather than add abstractions or alter bytes. Version 0.8.0 was advertised, not installed.

Not qualified: concurrent/dual staged uploads, storage fault injection, cancellation at every instruction, slow-reader/latency behavior, multi-vault/legacy parity, broad adversarial framing, larger uploads or production/release use. This opt-in intentionally stalls other work during the exclusive stage. Defaults remain untouched.

## Follow-up: bounded health/capability bypass — clean `3bcafbc`

**Implementing run and one independent coordinator replay passed.** Started clean at
`3bcafbcff1d9d2d37eafe93c72cea5c92a894c15`. This section supersedes the historical
active-stage stall and `stage` ABI description above, only for this disposable overlay.
Shipping sources, caps, options, defaults, dependencies and protocol/crypto code are unchanged.
No agents, goal changes, commits/push, broad suites, mobile or host changes.

### Narrow ownership boundary

Only the five existing `interop/server-owned-stage*` files and this evidence change.
`stage` now initializes receipt, returning zero for successful begin, not completion.
Two additional overlay-only symbols are asserted alongside the original eleven:

```c
void *ns_preview_step(void *owner, int64_t *result, uint64_t result_count);
int32_t ns_preview_reply(void *owner, const unsigned char *bytes, uint64_t size);
```

`step` requires one result element: NULL/0 means complete framed receipt;
NULL/-11 means progress/wait; other negative results fail the upload. Non-NULL/1
borrows the **other complete ingress slot's connection**, valid only for immediate
Blood decode/reply preparation. It transfers no connection or fd. `reply` copies
one response of 1..4096 bytes, with no network IO during submission. The borrowed
connection remains native-owned; callers neither free it nor close its socket.
Release closes any borrowed/writing secondary slot before aborting the primary. Coordinator review also made completed receipt close a still-pending bypass reply rather than hold the complete upload open behind that reader. This preview-only tradeoff was not exercised under forced backpressure.

The existing `ingress_stream_step`, parser save/restore scope, stream verifier,
`request_new`, `request_parse_init/feed`, receive slots and `ingress_plain_read`
admission are reused. The latter's existing queued-egress bypass is **further
restricted** to exact `/v1/health` and `/v1/capabilities`. Only bodyless plain GETs
meeting its existing header/ASCII gates can bypass. Other paths, queries, methods,
headers, bodies, refused requests and partial input remain in the other slot for
the ordinary owner path after stage release; they never enter a second stage.
Blood checks exact method/path/body again, then uses unchanged `handle` for those
two existing replies, with the same response framing as `write_reply`.

The overlay's small polling adapter excludes the primary parser/scratch from
secondary parsing: only `ingress_stream_step` touches them. It uses a separate
16 KiB stack read scratch for the other slot; no retained scratch aliases,
primary fd transfer, copied parser or stage owner. No production scheduler or
handler dispatch is widened. The original two receive slots remain fixed in
place. A response stays in its existing secondary slot until drained/closed;
there is no replenishment/socket admission while that slot is occupied. Exactly
one fixed 4096-byte response buffer/cursor is added to the native owner; no
response queue, worker/thread, extra stage or file-write cursor is created.
Each step does at most one secondary recv or nonblocking send (`MSG_DONTWAIT |
MSG_NOSIGNAL`); poll covers the primary, secondary and listener as applicable.
Original absolute admission deadlines bound waiting, including response drain;
EOF/expiry/errors defer or close the secondary, never manufacture success.

Network receipt/bypass runs before unchanged `finalize_staged_upload` and its
transaction. Native receipt has no database reference. The existing external
SQLite writer-lock check now succeeds both before and after held-body bypass.
Fresh final authorization, replay ordering, one inspection, checksum-gated
publication and disposal assertions remain unchanged. No general concurrent
handlers or queued file egress run inside this scope.

### Deterministic real-owner observation

The same enrolled/encrypted 4,194,400-byte upload sends its actual header and
**512 real frame bytes**. A new native `PREVIEW_STAGE_PREFIX` event occurs only
after successful `staged_write_append` has received at least 512 bytes. The fixture
waits for that event, not merely begin/connect/send, and observes one stage.
With the upload tail still unavailable to the server:

1. Independent ordinary health GET completes with exact entire 200 HTTP bytes and EOF.
2. Independent capabilities GET (`Content-Length: 0`) completes with exact entire
   200 HTTP bytes and EOF, including unchanged 8,388,608-byte advertised limit.
3. The upload has received zero response bytes, its socket remains live, no stage
   release occurred, the authoritative snapshot is unchanged, one stage remains,
   and the external SQLite writer lock succeeds again.
4. **Only afterward** does the sender release its tail. Exact 201, committed
   catalog/idempotency row, empty stage directory, exact whole encrypted GET/EOF
   and final file equality pass.

Original unauthorized refusal, complete changed-body matched replay (zero
inspection/publication), fresh malformed frame/error priority, short EOF, health
recovery and SIGTERM checks all remain and pass. EOF/stop now also wait for the
positive real-prefix event; all five created stages emitted it. The six original
release tuples are unchanged and exact. No sleeps or elapsed-time assertions;
native phase events and actual socket EOF establish ordering. The outer timeout
is only a hang guard.

### One execution and handoff

Executed **one** runner invocation, successful first time; no retries or other
runtime scenarios. Pinned tools/isolation remain as documented above. The runner
now archives clean `3bcafbc`, removes its archived duplicate overlay Blood file,
and injects only the current private bridge. C strict syntax/13-symbol LLVM ABI,
strict TS, focused preview-entry Blood check, scoped lint (**0 findings**), build,
real-owner scenario and cleanup all pass. Known diagnostic LLVM `-O0`
`_FORTIFY_SOURCE` warning only. Native build SHA-256:
`1409242fa0e5594dea6117a967d9d99ad48bd5242543fcea468089316473d323`.

```sh
bash -n blood-client/interop/server-owned-stage-replay.sh
bash blood-client/interop/server-owned-stage-replay.sh
# t41: exactly one independent replay, fresh artifacts, before HEAD changes:
bash blood-client/interop/server-owned-stage-replay.sh \
  "$PWD/.cache/server-owned-stage-3bcafbc/t41"
git diff --check
```

Artifacts: `.cache/server-owned-stage-3bcafbc/{focused.log,bridge-abi.txt,binary-abi.txt,
overlay.diff,source.sha256,cleanup.log,hygiene.json}`. Source/build/store/cache
scratch `/tmp/ns-owned-stage.ktTBsF` was removed; fixture root, sockets, child,
lease/listener and private tool caches passed the retained cleanup gates.
No binary or disposable runtime state retained.

Offline hygiene 0.5.0 reviewed the three touched C/TS/Python files once. Findings
are long wire/source strings, direct scenario layout, and one long C poll
initializer; no style-only changes were made after the frozen replay. Available
0.8.0 was not installed. Diff whitespace check passes.

Not checked: backpressured secondary drain/fault injection, runtime negative-route
matrix, multiple staged uploads, load/latency, production/CLI qualification or
broad suites. This is only bounded two-route progress during one staged receipt,
not a general concurrency or release gate closure. The independent replay rebuilt with the completion guard, confirmed the thirteen-symbol ABI and held-prefix health/capabilities EOF, exact upload/readback, transaction and teardown gates, and removed its scratch.

## Follow-up: actual staged early-body FIN response — clean `67ee46b`

**One implementing run and one independent pinned offline coordinator replay passed.**
Started clean at `67ee46bf5a60c6bee7e832d292ee68451ac7fccb`.
This supersedes the historical short-EOF/no-response expectation above for the
opt-in owner-loop overlay only. Ordinary buffered input's exact error response is
now also emitted after an authorized staged upload receives clean transport FIN
before Content-Length:

```text
HTTP/1.1 400 Response
Content-Type: application/json; charset=utf-8
Content-Length: 75
Connection: close
Cache-Control: no-store

{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}
```

The fixture asserts actual CRLF framing, exact body/length and socket EOF.
`server-storage/transport.c` adds a private opt-in step helper and explicit
`INGRESS_STREAM_EOF_REPLY` disposition. Only actual `recv == 0` before the
expected length retains the original owned slot/socket; no fd is duplicated or
transferred. The overlay returns NULL/2 to Blood, which raises the ordinary
400 API error before finalization, writes through the still-borrowed fd, then
releases/aborts the stage and closes the socket once. Native assertions and exact
release tuples confirm zero inspections/publications and one disposal.
Reset, deadline, parser, append/storage and cancellation failures retain their
abort/close path; no generic `-EBADMSG` classification is used. Existing private
`ingress_stream_step` callers still select strict close-on-EOF behavior; their
test expectations are unchanged. No public ABI, default, cap or route changes.

The same real `serve_owned` scenario now uses a second genuine encrypted object
with a distinct object ID for the short upload. After observing the staged
512-byte prefix it sends FIN, checks exact 400/EOF, unchanged catalog/idempotency/
head/session snapshots, no destination file and empty staging. A complete retry
with the **same idempotency key** returns fresh **201**, commits one catalog and
one result row, and matches every HTTP/readback byte and stored file byte.
Existing unauthorized refusal, held-stage exact health/capabilities progress,
external writer-lock checks, first 201/readback, changed-body replay 200 and fresh
malformed 400 all pass. SIGTERM during the final held stage remains zero response
bytes, exit 0/reaped, unchanged metadata and no residual stage/lease/listener.

Runner now pins `67ee46b`, copies only the modified private transport helper into
the disposable archive, and consumes `server-owned-stage.blood.in` explicitly.
Both archived `.blood.in` overlays remain outside ordinary workspace discovery;
no obsolete `.blood` removals or restored discoverable overlay sources. The coordinator replay permits descendant commits while using the same pinned archive and unchanged protected-source checks. The fresh replay confirmed exact FIN/400 and same-key 201/readback, the held-prefix bypass, quiet SIGTERM, and teardown; fresh coordinator scratch was removed.

Command: `bash blood-client/interop/server-owned-stage-replay.sh` (one invocation).
Private network/PID/tmp isolation, optimized C warnings-as-errors, exact thirteen-
symbol LLVM ABI, strict focused TypeScript, Blood preview-entry check, lint
(**0 findings**), fresh pinned offline build and all runtime/cleanup gates passed.
Blood 0.0.23 #304e45c1/store #ce5d0f30, Clang 21.1.8, Bun 1.4.2 and locked project
inputs unchanged. ELF inspected: Linux x86-64 ELF64 dynamic PIE, pinned Nix loader.
Build SHA-256: `65a67533418ca20629504b2845f74cd8bc069b16aee591725d4e4033e87e369c`.
Only known diagnostic: `_FORTIFY_SOURCE` warning in the unoptimized LLVM ABI dump;
optimized C check passed. Artifacts:
`.cache/server-owned-stage-67ee46b/{focused.log,bridge-abi.txt,binary-abi.txt,overlay.diff,source.sha256,cleanup.log,hygiene.json}`.
Owned `/tmp/ns-owned-stage.FWYZ51` source/store/build/cache scratch removed;
fixture removal and private tmp emptiness asserted. No binary/runtime state retained.
Offline hygiene 0.5.0 reviewed touched ranges: retained literal wire/SQL assertions
and the explicit boolean helper call rather than style-only churn; 0.8.0 advertised,
not installed. `bash -n` and `git diff --check` pass.

Not run: broad suites, strict private native test suite, reset/deadline/storage
fault-injection matrix or production qualification. Those error origins remain
separate by code inspection, not new runtime claims. No crypto changes, agents,
commits/push, goals, mobile or host work.

## Mixed buffered upload proof — clean `a4062d6`

Started clean at `a4062d666b74f536651033f566b0fb8e6f5d9d5e`. Runner now archives
that exact revision; all protected server/storage/transport/protocol/SQLite/sync
sources and dependency locks must still match it. Changes are disposable overlay,
focused fixture/runner/self-check and this evidence only. Shipping behavior,
standard handling, two receive slots, caps and parity gates are unchanged.

The one real `serve_owned` scenario now holds A's **4,194,400-byte** encrypted
chunk with exactly its final **512 bytes** withheld. A native append marker after
receipt/write of **4,193,888 bytes**, plus exact stage-file size, is the barrier;
client write completion or a sleep is not evidence of receipt. A remains
unpublished with no catalog/result row and no response. Existing exact plain
health/capability GETs still complete with EOF during this hold.

B is a distinct genuine encrypted 4 MiB chunk with its own valid idempotency key.
On the other receive slot it completes through actual `decode_request` and the
existing buffered `handle`/`upload` path, not another stage. Before releasing A,
the fixture checks B's exact **201/EOF**, exact stored bytes, committed catalog
fields and successful terminal idempotency result through a separate SQLite
connection. Head/password/upload-session snapshots stay unchanged. A's same
stage remains exactly 512 bytes short, its destination/catalog/result absent,
its socket open with zero response bytes, and its sole stage unreleased. External
`BEGIN IMMEDIATE`/`ROLLBACK` succeeds before/after B. Only then is A's tail sent:
A returns exact **201/EOF**, followed by exact authenticated GET/EOF and stored
bytes for both A and B. Original changed-body replay, fresh malformed upload,
early-FIN 400 with same-key fresh-201 retry, and quiet held-stage SIGTERM remain.

Native selection only offers complete object-PUT candidates or the original
strict plain reads. Blood uses actual target/length/auth/frame/checksum policy
before dispatch; decoding/policy refusal explicitly defers that same intact
slot to standard handling. No admin/general router concurrency, fd transfer,
parser/scratch alias, SQLite transaction across network receipt/output, new
stage, general Reply/file writer, or cached authorization was added.

The existing **4096-byte owned response buffer** is retained across primary
completion, early EOF, error and stop. Release closes/disposes A **before**
draining B with the same bounded nonblocking send step and original absolute
secondary deadline. Thus slow B cannot delay A's reply/EOF; stop does not silently
cancel an already committed B reply. Deadline/poll/send failure is explicitly
diagnosed and closes the socket without a fabricated success or appended reply.
Teardown may wait for the remaining original secondary deadline (at most the
existing ten-second slot budget), not a new timeout. A focused native socketpair
self-check exercises untouched and partially sent queued replies across primary
completion, early EOF and stop: queued ownership survives the terminal step,
primary EOF precedes drain, and B's exact bytes/EOF survive release. This is a
private lifecycle self-check, not an additional real-server concurrency claim;
backpressure/deadline/reset/storage fault matrices were not run.

Command (fresh isolated archive/build/runtime):

```sh
bash blood-client/interop/server-owned-stage-replay.sh
# t41: integrate, then independently replay once into separate evidence:
bash blood-client/interop/server-owned-stage-replay.sh "$PWD/.cache/server-owned-mixed-a4062d6-t41"
```

Final local run passed private network/PID/tmp isolation, optimized C
warnings-as-errors, exact **fourteen-symbol** overlay LLVM ABI, focused native
lifecycle self-check, strict focused TypeScript, Blood preview check, **0 lint
findings**, pinned offline build, real owner scenario and all cleanup assertions.
Blood 0.0.23 #304e45c1/store #ce5d0f30, Clang 21.1.8, Bun 1.4.2 and locked inputs
unchanged. Binary SHA-256:
`516f2278353355518511fdfb606cef501e9d69c3a2b969789d5adcf200319e6b`.
ELF/loader inspection retained. Only known ABI-dump diagnostic remains the
unoptimized `_FORTIFY_SOURCE` warning; the optimized self-check suppresses
trigraph warnings solely for the existing embedded `assets.c` payload.

Artifacts: `.cache/server-owned-mixed-a4062d6/{focused.log,bridge-abi.txt,binary-abi.txt,overlay.diff,source.sha256,cleanup.log,hygiene.json}`.
Build/store/cache/native-check scratch `/tmp/ns-owned-stage.lJJc3Q` removed;
fixture data removed, child reaped, stage/lease absent, listener refused and
private tmp emptiness asserted. No binary/runtime state retained. `bash -n` and
`git diff --check` pass. Offline hygiene reviewed touched ranges; retained literal
wire/SQL assertions and existing short ABI names instead of style-only churn.
Existing Nix NumPy was reused; no dependency was installed. Hygiene 0.8.0 was
advertised (installed 0.5.0), not installed.

The coordinator independently rebuilt and replayed once in fresh scratch: fourteen bridge definitions, bounded full/partial reply ownership self-check, exact B-before-A-tail commit/EOF, both readbacks, existing regression checks and teardown passed. Coordinator scratch removed.
No broad suites, dependencies/crypto changes, host/mobile work, goals, agents,
commits or push. No production qualification or new error-injection claims.

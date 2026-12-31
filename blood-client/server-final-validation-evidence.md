# Private final validation from clean `e76ee9f`

**Native seam only; no live opt-in or authenticated upload claim.** Started at clean `e76ee9f`. No new exports, dependencies, pins, Blood/FFI/Request/policy changes, transport changes, commits, agents or deployment in the worker. The coordinator independently ran the checked-in replay in fresh scratch: all 12 native/sanitized checks, exact evidence and cap, empty diagnostics and teardown passed. No live server or broader product rerun.

## Checklist / contract

- [x] Read staged begin/append/finish/abort, `file_inspect`/`file_verify`, Blood `upload_length`/`validate_upload_frame`/upload replay and checksum checks, protocol frame parser, stream sink and current replay.
- [x] `stream_validation` is a private, fixed-address, noncopyable owner. Begin only on fresh/disposed storage. Borrowed disk and compatible exclusive storage ownership must outlive it. Caller exclusively controls its fd and staged name; no concurrent writers, descriptor manipulation or external namespace mutation is supported. Successful `ingress_stream_begin` still transfers disposal responsibility to ingress, not authority. Its stable sink context must survive through close; do not independently dispose it except through the coordinated private validation/publication path.
- [x] Stream begin uses the shared writer with a null target: creates only a private O_RDWR stage, no object parent lookup/creation or destination mutation. Default keyed begin retains parent → random → stop → O_WRONLY open → mode sequencing and errno handling. Public `nanosync_server_put` adapter is byte-identical to baseline.
- [x] Start requires the known expected full count (97..67,108,864), exact received count, and a checksum copied into the owner. It seals appends and rewinds the **same owned fd**, without path reopen. Each step invokes at most one existing 64 KiB `file_inspect` step, with stop checks before and after. No new hashing implementation; existing EVP SHA-256 and identity/time/length checks are reused.
- [x] Take exposes exactly 112 bytes only after complete inspection and digest equality: actual first 80 frame bytes plus actual full-file SHA-256. No partial output on EAGAIN, mismatch, failure or stop. Take is once-only; it transfers neither descriptor nor authority. Verification errors and abort are sticky; callers must abort/close after failed validation to free outstanding inspector state and the stage. Abort is terminal/idempotent and retains the primary error.
- [x] Private bind requires taken verified evidence and checks the still-open verified fd, exact size, private single-link inode, timestamps and staged-name identity before creating the target parent. Private publish repeats identity/length checks and checks stop immediately before no-replace `linkat`. The name remains bound to that fd under the exclusive-storage contract. No close/reopen or fd transfer between verification and link. After link, existing unlink/fsync/close cleanup completes despite stop. Failed publication is terminal too; an existing target is never replaced. As with the old writer, a post-link cleanup error does not imply no object was linked.
- [x] Default receive layouts, exported transport/disk symbols and exact heap cap **16,889,256 bytes** remain unchanged. Stream scratch remains **16 KiB**; append ceiling remains **64 KiB**. The private caller-held validation owner contains one existing inspector buffer; no body-sized allocation or default receive allocation change. No RSS/stack-cap claim.

**Evidence is not authentication or publication authorization.** C does not parse or authorize the frame. Before any real bind, future Blood must freshly authorize the actual current identity/vault, acquire the correct transaction, rerun replay/idempotency decisions, parse the returned actual header and compare kind/object ID/vault/complete length, and check actual checksum against the request. Do not trust the paused header admission or caller-supplied digest as authorization.

## Exact verification

One focused execution of the updated current runner:

```sh
bash -n blood-client/interop/server-stream-replay.sh
bash blood-client/interop/server-stream-replay.sh
git diff --check
```

Pinned offline Nix shell, Clang **21.1.8**, C11 warnings-as-errors. Separate native and **ASan+UBSan** builds/runs of **parse, ingress, handoff, read, staged, stop** (12 binaries). Runtime diagnostics empty. Read includes its existing inspection, verification, cancellation and file-egress checks, plus the actual stage→sink stream harness. Default staged-write and SIGTERM/SIGINT boundary fixtures are unchanged. Separate compile-only preflight passed before the replay; no second runtime replay.

New/extended stream cases use canonical localhost HTTP PUTs and deterministic **structurally valid chunk frames**: 70,003 bytes with a 513-byte retained tail, and 97-byte zero/full-tail endpoints. Header vault is `12345678-1234-4234-8234-123456789abc`, object ID is 32 bytes of `0x11`; payload/tag are harmless opaque test bytes, **not authenticated encrypted objects**. Expected SHA-256 values are pinned fixture constants, independently computed rather than another C crypto implementation:

- 70,003: `d5e56a9b48af595af13154e8c8a40347fa5a4d298d4053af93d03068f6a7f389`
- 97: `febb999fbd46c9a696b917b0e77db6dd38f1f5a272a5ae776bea688419252958`

Assertions cover full staged byte equality at prefix/completion, exact 112-byte evidence, same inspected fd, bounded step counts, untouched output before completion/on rejection, wrong digest, wrong expected count, shorter actual stage length, abort during inspection (EVP release), validated-but-unbound abort, stop during digest finalization, stop before link, positive no-replace publication of the verified inode/full bytes, existing-target bytes retained, and stop immediately after successful link with completed cleanup. Existing EOF/abort/stop/deadline/close/append-error cases still pass. Every held unpublished barrier asserts parent=-1 and no target directory. Checks include disposal-once, fd balance/reused-fd safety, no reply bytes, no body heap allocation, unchanged counters/deadline and empty staging/scratch after cleanup.

```text
PRIVATE_NET_PID_TMP_PASS
LAYOUT_EXACT_HEAP_CAP_UNCHANGED_PASS 70392 328 20824 304 16 8 312 16889256
parse/ingress/handoff/read/staged/stop native + asan: PASS_STDERR_EMPTY
PRIVATE_FINAL_VALIDATION_EXACT_EVIDENCE_STICKY_REJECT_ABORT_NOREPLACE_STOP_PASS
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

Runner verifies unchanged protected Blood/transport/pins/default fixtures, disk/transport exported symbols and receive layouts against `e76ee9f`. Builds/runs stay in bwrap private network/PID/tmp with read-only checkout and only owned scratch writable; only loopback interfaces are visible. Timeouts are hang guards; stream synchronization uses existing explicit barriers/fake clock, not sleeps. Artifacts: `.cache/server-final-validation-e76ee9f/` (ignored), including source/toolchain/linkage digests, symbols/layouts, stdout and empty stderr. Scoped codehygiene reviewed; retained protocol offsets, independent expected-error/ownership assertions and symmetric fixture cleanup rather than adding abstractions to satisfy preview diagnostics.

## Next real integration — t41

Connect completed ingress ownership to this final inspector, then implement the fresh Blood authorization/replay/frame/checksum gate above **before bind**, with explicit transaction/catalog/idempotency and socket/reply ownership. Failed/replayed requests must dispose the held stage/socket without accidentally publishing or acknowledging success. The current sink still owns disposal; a terminal published validation owner makes that later disposal harmless. No production selector, ownership-transfer ABI, Blood transaction adapter or HTTP success/error policy is added here.

Not checked: live Blood integration/authorization, AEAD validity, crash-durability fault injection for the new path, concurrency/fairness/load, broader product build, deployment or mobile. This is not permission to enable live streaming.

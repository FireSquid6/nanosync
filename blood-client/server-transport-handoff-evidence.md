# Private socket upload handoff from clean `53672d6`

Native-only ownership groundwork; **not authenticated streaming**. The coordinator independently ran the checked-in native/sanitized replay once. All fixtures, exact layout and heap-cap comparison, empty runtime diagnostics and scratch cleanup passed. No live server or broader rerun. No agents, goals, dependencies/crypto changes, commits/push, host/mobile work or deployment.

## Checklist / contract

- [x] Read private `request_admission`, both parse callers, ingress polling/budget/cleanup and fixtures, shared Blood authorization/target/`upload_length` policy and tests, and [Blood admission](server-blood-admission-evidence.md)/[staged writer](server-staged-write-evidence.md) evidence. No authority or publication ordering moved.
- [x] Only production file changed: `server-storage/transport.c`. Static private `ingress_handoff_*` methods own the existing ingress allocation. Their caller holds one stable, noncopied context from open through close; it must use only these private methods, not public next/close, on that owner. There is no Blood declaration, export, production flag or production opt-in caller.
- [x] Reuse the existing slot's stable parser/settings, splitting only the private admission cursor from its parser-owning test wrapper. The public next wrapper still selects ordinary parsing and its local read scratch; legacy request parsing is untouched. Existing public layouts/signatures, selected fields, routes, framing/body/total limits and default runtime decisions remain unchanged.
- [x] Eligible object PUT framing returns private **`-EINPROGRESS`**, never an fd/complete Request. Slot/connection/socket remain ingress-owned; body pointer/length remain empty, no acknowledgement is sent. Eligibility is the existing header-ready predicate, **not** authenticated upload metadata/frame acceptance.
- [x] One **16,384-byte** read scratch is retained in the private caller-held context instead of next's stack frame. Tail points directly into it; **zero unread-tail copies or new heap allocations**. No second read can overwrite it while pending. Checked context size is **16,424 bytes** (scratch plus 40 bytes of private stack metadata/padding); it must not be moved or heap-allocated as an unaccounted extra receive allocation.
- [x] Explicit resume checks stop/clock/original absolute receive deadline, clears the borrowed span before executing it once, and resumes the **same** llhttp parser. Received total is not incremented again. Resume returns 0 for a consumed decision; parser success/refusal is delivered by next through the existing terminal path. Subsequent body input uses ordinary bounded buffering; a full-body tail completes exactly, an incomplete body needs input, and EOF/refusal retain ordinary malformed classification. Repeat resume refuses without replay.
- [x] Abort closes/frees/cleanses the held slot without transferring any fd. Close/stop clear all owned slots and queued file ownership through existing cleanup. Repeat abort/close cannot close a reused descriptor. Final complete/refused next alone retains the existing fd transfer contract. Listener stays borrowed.
- [x] Tick remains absolute and yields without dropping the tail. Receive deadline is never renewed, including across resume; expiry discards the tail and retains existing refused-fd/error handoff. Stop/clock failure clears ownership. **While READY is held, private next returns READY (or tick/error), not general poll progress**; no other receive overwrites the scratch. This slice makes no fairness, held-upload/file-egress concurrency or availability claim. The caller must resume, abort or close.
- [x] Shared Blood `authorize -> target -> PUT -> upload_length`, fresh final authorization, transaction/replay-before-frame ordering and staged begin/append/finish/abort are read but **not connected or exposed**. No SQLite transaction, disk stage, checksum/frame validation or publication is performed here. Existing 8 MiB buffering/upload limits remain.

## One focused replay

From repository root:

```sh
bash -n blood-client/interop/server-handoff-replay.sh
bash blood-client/interop/server-handoff-replay.sh
# Optional argument: separate owned evidence directory for t41.
git diff --check
git diff --cached --exit-code
```

The single runner contains exact compilation, ABI/layout/cap comparisons, isolation and teardown commands. It uses the unchanged locked offline Nix shell (`--no-write-lock-file`), Clang **21.1.8**, C11 warnings-as-errors, native and **ASan+UBSan** variants. Build and execution run in private bwrap net/PID/tmp namespaces, read-only checkout/host, hidden home/sys, private proc/dev and only owned OUT writable. Runtime clears its environment and verifies distinct namespaces, tmpfs `/tmp` and loopback-only interfaces. Outer timeouts are hang guards, not correctness clocks. No installs/downloads or product server build/run.

`server-handoff-test.c` exercises real accepted loopback sockets. A **test-only MSG_PEEK/MSG_WAITALL coalescing barrier**, using the same input buffer, waits for already-sent headers plus prefix before the actual consuming bounded recv. This makes the exact same-read tail deterministic without claiming TCP packet boundaries; it does not mock parser results or substitute a socketpair. Positive native header-ready/no-body-allocation precedes disposition and actual SIGTERM. The transport's monotonic clock is fake and advanced explicitly, so no success assertion depends on scheduler speed or elapsed time.

Coverage: header plus five-byte prefix; zero/full (97-byte) tail endpoints; repeat READY, injected tick, exact original deadline and unchanged total; authorized-**as-test** single resume followed by exact buffered body; repeat resume rejection; ordinary body EOF; explicit abort/dispose with reused-fd sentinel; close and real SIGTERM via next/resume; original-deadline expiry via next/resume; cleansed scratch and borrowed listener. Test headers are framing/metadata-shaped only, with no real credential or cryptographically valid upload claim. Existing parser fixture retains fragment/offset/total/error cases; unchanged ingress fixture retains two-slot/default progress and cleanup. No adversarial cases were added.

Final focused replay passed (also passed before fake-clock/layout-only fixture refinements):

```text
PRIVATE_NET_PID_TMP_PASS
LAYOUT_EXACT_HEAP_CAP_UNCHANGED_PASS 70392 328 20824 304 16 8 312 16889256
parse-native_PASS_STDERR_EMPTY
parse-asan_PASS_STDERR_EMPTY
ingress-native_PASS_STDERR_EMPTY
ingress-asan_PASS_STDERR_EMPTY
handoff-native_PASS_STDERR_EMPTY
handoff-asan_PASS_STDERR_EMPTY
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

Static checks compare baseline/current global symbol type/name lists and ingress/slot/connection/parser sizes plus slot/parser/deadline offsets. Native `_Generic` asserts ingress-next/legacy-request signatures; `_Static_assert` fixes scratch <=16 KiB and the exact **16,889,256-byte receive heap cap** (not merely <=17 MiB). Blood policy/FFI/Request, disk/stage, package allowlist and Nix files byte-match the baseline. No memory-cap drift, allocator/RSS measurement or portable/full-product ABI claim.

Ignored `.cache/server-handoff-53672d6/` retains build/toolchain/linkage/source digests, static checks, exact symbol/layout lists, safe handoff event logs and empty diagnostics. Owned `/tmp/ns-handoff.*` build scratch is removed/asserted absent; fixtures close their accepted descriptors, and namespace teardown contains owned processes/network/tmp. No binaries, credentials, HOME or databases retained. Hygiene has no touched-production or fixture findings; two pre-existing transport layout findings are unchanged.

**Skipped/not established:** Blood builds/runtime authorization/replay revalidation, actual bounded stage delivery/publication, streaming body sinks, queued-file runtime suite, broad suites/load, larger uploads or deployment. No parity checkbox closes.

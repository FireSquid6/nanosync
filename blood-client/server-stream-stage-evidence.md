# Private native stream → unpublished stage (`eb99ad5`)

Started clean at `eb99ad56dbf3c43e1b0f00cdd2adcee403fcb588`. **Test-only caller selection; not live authenticated streaming or upload success.** No production caller/flag, public ABI, transaction, publication, HTTP response/error-policy, dependency, crypto or lockfile change. No agents, goals, commits or push in the worker. The coordinator independently ran the checked-in replay once: native and ASan+UBSan fixtures, exact default layout/cap, empty diagnostics and scratch cleanup passed. No live or broader rerun.

## Checklist / ownership contract

- [x] Read ingress/admission/handoff internals, staged begin/append/finish/abort and existing read/handoff fixtures. Only production change is `server-storage/transport.c`; disk writer remains byte-identical. `server-read-test.c` already includes both static implementations, so its native fixture connects them without a new ABI.
- [x] `ingress_stream_begin` selects an existing ordinary eligible paused header handoff. Its success alone transfers **sink disposal responsibility**, not authority. Rejection leaves the sink caller-owned. The accepted socket/connection remain ingress-owned; listener and disk remain borrowed.
- [x] Caller keeps handoff, sink context (`stream_stage`/`staged_write`) and borrowed disk stable, noncopied and alive through abort/close. After successful begin, caller must not independently append/abort/finish/close stage descriptors or mix public ingress operations into this owner. Append returns 0 or a terminal negative error; dispose aborts, never publishes. Callbacks must not reenter the owner. If stage begin or stream begin fails before transfer, caller must abort its stage itself.
- [x] One sink **per opened private handoff**. Once selected, drive only `ingress_stream_step`, abort or close; ordinary private next returns `-EBUSY` and buffered resume rejects. A terminal stream must be disposed/closed before reopening; it cannot fall back to generic buffered Request delivery. Other slots are not progressed by this exclusive seam; no fairness/concurrent-egress claim.
- [x] Step resumes the retained same-read suffix once without recounting receipt; later steps perform at most one real nonblocking receive into the same **16 KiB** scratch. Body callbacks append borrowed spans directly, at most **16 KiB** (also below the writer's unchanged **64 KiB** bound). Counter cannot exceed canonical declared length. No body malloc/memcpy, connection-body pointer alias or layout trick.
- [x] Only the post-header body/message parse scope substitutes `parser.data` with the sink and `on_body` with append. Both restore synchronously before any return/cleanup; parser/settings retain their existing exact stable heap address. Message completion pauses before another message can invoke header callbacks. Existing body/header/total ceilings remain in force.
- [x] `INGRESS_STREAM_COMPLETE` is distinct from every Request/receive result and requires exact length. It **retains** the real stage and socket for inspection, not publication. No `staged_write_finish`, database/write transaction, HTTP bytes or success acknowledgement occurs. Stop/original-deadline expiry on a subsequent stream step still disposes a retained completion.
- [x] Parse/append/receive failure, early EOF, stop or original-deadline expiry closes the accepted socket/connection and invokes sink abort once. Explicit abort/close does likewise. Sink abort closes its file and parent and unlinks the stage through the existing writer. Primary error is retained in `sink.error`; disposal error is retained if no primary error. Repeated step/abort/close cannot dispose again or close a reused fd. Close also clears any other ingress-owned resources.

## Native checks and replay

```sh
bash -n blood-client/interop/server-stream-replay.sh
bash blood-client/interop/server-stream-replay.sh
# Optional argument: separate owned evidence directory.
git diff --check
```

Final focused replay passed, including native and **ASan+UBSan** builds of parse, ingress, handoff and the extended read fixture. Uses unchanged locked offline Nix shell, Clang **21.1.8**, C11 warnings-as-errors. Build and runtime are in bwrap private net/PID/tmp, read-only host/checkout, hidden home/sys, private proc/dev, with only owned OUT writable. Runtime clears environment and verifies distinct namespaces, tmpfs `/tmp`, and loopback-only interfaces. Timeouts are hang guards, not assertions.

Real owned loopback clients send valid canonical HTTP object-PUT framing and harmless generated opaque body bytes: **70,003 bytes with a 513-byte retained same-read prefix**, plus **97-byte zero/full-tail endpoints**. These are framing-eligible bytes, **not a cryptographically valid object/frame or authenticated upload claim**. No external data, real credentials or live services are used. A test-only peek/WAITALL barrier waits for already-sent bytes before the actual bounded recv, without packet/timing assumptions. Streaming clock is fake and advanced explicitly; existing read checks keep their real clock.

Positive prefix **and complete** barriers open/read/fstat the actual stage, compare every received byte, check exact file size/counters, live file/parent/socket ownership, absent final object and absent reply bytes. Assertions verify parser context restoration, unchanged deadline/receipt total, no duplicate prefix append, zero transport body allocations, <=16 KiB callback sizes, no-progress EAGAIN and idempotent distinct completion. EOF, explicit abort, actual SIGTERM, expiry, close and an injected append callback error (`-EIO`) follow a positively held real prefix stage. Tests assert unlink/closed descriptors, one disposal, cleansed scratch, borrowed listener, reused-fd safety and aggregate fd balance. Existing read suite still runs in full.

```text
PRIVATE_NET_PID_TMP_PASS
LAYOUT_EXACT_HEAP_CAP_UNCHANGED_PASS 70392 328 20824 304 16 8 312 16889256
parse-native_PASS_STDERR_EMPTY
parse-asan_PASS_STDERR_EMPTY
ingress-native_PASS_STDERR_EMPTY
ingress-asan_PASS_STDERR_EMPTY
handoff-native_PASS_STDERR_EMPTY
handoff-asan_PASS_STDERR_EMPTY
read-native_PASS_STDERR_EMPTY
read-asan_PASS_STDERR_EMPTY
FIXTURE_TMP_CLEAN_PASS
OWNED_BUILD_SCRATCH_REMOVED_PASS
```

Runner compares baseline/current exported symbol types/names and exact ingress/slot/connection/parser sizes and offsets; unchanged native ABI/cap assertions and default fixtures run. Exact default receive heap cap remains **16,889,256 bytes**, scratch **16,384 bytes**, body limit **8 MiB**. Private caller-held handoff stack metadata grows from 16,424 to **16,472 bytes**, not the default receive allocation. No RSS/whole-process cap claim. Blood FFI/Request/policy, disk/stage, package/Nix pins and default parse/ingress/handoff/staged-write fixtures are compared byte-for-byte to the baseline.

Ignored `.cache/server-stream-eb99ad5/` retains toolchain/linkage/source digests, exact symbols/layouts, fixture stdout and empty runtime diagnostics. Owned build scratch is removed/asserted absent. Scoped hygiene reviewed: existing findings plus intentional enum names, symmetric parser save/restore and explicit ownership assertions were retained rather than abstracted; no broad cleanup.

**Not checked/claimed:** live Blood authorization, valid encrypted frame/checksum admission, final reauthorization/replay, publication/HTTP policy, concurrent fairness/load, mobile/deploy or broad product builds. This is one bounded unpublished native data seam, not parity completion.

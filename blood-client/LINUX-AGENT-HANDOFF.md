# Running Linux-agent handoff list

Maintained evidence queue for parent `mac-mini/t41`; not an active goal-contract
amendment or a platform/parity gate pass. Keep build and installed runtime separate.

| Item | State / next action | Evidence / exact blocker |
| --- | --- | --- |
| CLI scheduled backlog + first snapshot worker, `parity-cli`, base `4307122` | Real bounded snapshot integration; awaiting parent `t41` independent review/verification. Only one read-only snapshot overlaps owner timer/reap service; coordinator/admission remain serial. | [Ownership, compiler safety, 78 CLI + 38 native focused passes, cleanup](cli-job-backlog-evidence.md#runtime-snapshot-integration-from-4307122). No broader async/CLI/platform closure. Stop joins snapshot before child cleanup/release; a stuck filesystem can delay drain. |
| Linux arm64 full CLI build + ABI/link | **Blocked; not attempted.** Obtain authorized arm64 Linux build/runtime environment and pinned target dependency closure before resuming. | [Exact tooling inventory and dry-run evidence](cli-linux-arm64-parity-evidence.md#pinned-tools-and-cache-evidence): host x86-64; cached QEMU is host-CPU-only; no cached aarch64 QEMU, loader, cross toolchain/sysroot or authorized arm64 guest. Full QEMU dry run requires 2,829 derivations; no installation authorized/attempted. This is prior evidence, not a fresh inventory. |
| Linux arm64 installed-prefix runtime outside checkout | **Blocked; not reached.** After full build, verify native artifact/dependencies, installed help/errors/offline workflows and required PTYs in authorized arm64 Linux runtime; record exact commands and cleanup. Cross-link alone cannot close runtime. | [Runtime prerequisites, missing compiler/archive and cleanup](cli-linux-arm64-parity-evidence.md#boundaries-cleanup-and-handoff). No artifact/prefix created, no smoke executed. |
| Linux x86-64 ordinary CLI jobs, `parity-cli`, `a0b0994` | Fresh unchanged loopback fixture passed manual/cron with production snapshot worker, approval-change group stop, CLI build/check/lint and strict fixture TS check. Parent `t41` independently verifies. | [Exact artifacts, sampled runner/helper/listener PIDs, teardown and reproduction](cli-linux-parity-evidence.md#bounded-live-snapshot-worker-cli-regression-at-a0b0994). No file-event scenario exists in driver; none added/tested. No live forced I/O stall/fault, full command matrix rerun, installed/release or broader concurrency closure. Short worker not caught by passive sampling; prior fake-clock/barrier evidence stays separate. |
| Linux x86-64 installed/release follow-up | Prior installed preview evidence only; real blocked-I/O overlap and portable supported-release certification remain open. | [Earlier serial live regression/matrix](cli-linux-parity-evidence.md#bounded-live-cli-regression-at-df9be98), [Nix-backed installer preview limits](cli-linux-install-evidence.md). No installer rerun claimed here. |

**macOS is separate:** [macOS handoff](MACOS-HANDOFF.md) and
[CLI native-build blocker](cli-macos-parity-evidence.md). Linux evidence must not
be relabeled as a macOS build or installed-runtime result. Parent owns integration
and the authoritative checklist; this list closes no checkbox.

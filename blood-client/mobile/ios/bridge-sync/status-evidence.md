# t41 — read-only status in the opt-in iOS bridge-sync host

Baseline: pushed `87d9291`; see the [local source audit](../../sync-status-source.md).
The app is `org.nanosync.blood.bridgesync`, not the preview's sandbox.
An ordinary launch with no arguments opens an offline overview with **Sync
status** and no fixture worker. The explicit `--status-only` option still works. After a verified publication in `<phase> <port> <vault> --native-status`,
the same button is available on the publication overview. The file-driven test
opt-in is `--fixture-status-event`. The existing `--fixture-event`,
`--secure-input-event`, and `--native-input` modes are unchanged.

The status action doesn't call enrollment, recovery, or sync. It takes the
existing Library lease, reads the single protected `onboarding` binding,
reuses the slot/root/journal identity checks and owned journal directory FD,
and verifies the private single-link SQLite file. The scratch iOS shim opens
SQLite `READONLY | NOFOLLOW | URI`, using `immutable=1` only when there is no
rollback journal and any WAL is empty. SQLite on this simulator leaves an
empty WAL and an SHM index after a clean close. Both must be private, owned,
regular, single-link files if present. The reader never checkpoints and
refuses nonempty WAL or unsafe sidecars. It checks the
stored vault/device identity against the binding, calls the shared
`nanosync_replica.read_status_summary`, and drops details on any refusal. Only
three bounded aggregate integers (or no result) enter the native-only
`status:result` message. The shared `sync_status.blood` view renders the result;
no identifier, path, key, raw diagnostic, or persisted state enters the frame.
There is no successful-sync timestamp in this source: the screen says **Not
recorded**.

## Reproduce

Apple Silicon, Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), Blood Mobile
`3a38d458aedd8ffe67a973c8a4335eb111914897`, Xcode 27.3 (`27C47`), owned iPhone 17
simulator, iOS 27.2 (`24B8117`). Use the parent-provided libunistring 1.4.2
archive (`e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8`)
and disposable Linux tool pair built from `87d9291`.

```sh
build=$(mktemp -d /private/tmp/nanosync-ios-status.XXXXXXXX)
bash blood-client/mobile/ios/live-sync/build.sh "$build" "$LIBUNISTRING_ARCHIVE" --bridge-sync
codesign --verify --strict "$build/NanosyncLiveSync.app"
evidence=.cache/mobile-platform/ios-status-t41
# Local ignored runner/project, like the prior preview XCUITest; not in a fresh checkout.
python3 -B "$evidence/verify.py" "$build/NanosyncLiveSync.app" "$IOS_LIVE_TOOLS" "$evidence/new-run"
```

The runner targets only the explicitly created simulator UUID (using the
default device set for XCUITest, with parallel testing disabled). It opens
status and taps **Back** before any live workflow, then uses the existing
strict IPv4 loopback SSH fixture and publish verification, with no journal
seeding. It checks status in the running publication process and in a fresh
status-only process after both loopback endpoints are closed. The runner
compares binding and journal namespace, inode/mode/mtime, and file digests
around the reads; it reads the verification SQL with an immutable connection
so the verifier itself does not create sidecars. A diagnostic run measured
`local.sqlite-wal` at 0 bytes and `local.sqlite-shm` at 32 KiB immediately after
publication, before any verifier SQL; the same lengths remained afterward.

## Build and regression checks

- Scratch bridge: two reducer tests, whole scratch `blood check`, lint with
  zero findings, and iOS simulator static libraries and Swift host built.
  `file`, `vtool`, `nm`, and strict ad-hoc signature verification passed:
  arm64 `IOSSIMULATOR`, min iOS 18.0, SDK 27.3, 4,713,744 executable bytes,
  SHA-256 `4319047bd8561e4f540747a21badbd8b55606770a47f39ee4d053db452a721ec`.
  The opted-in native status and `mobile_dispatch` ABIs are present; preview
  `mobile_step` and synthetic scenario/checkpoint exports are absent.
- In the pinned local Nix shell: both `replica/status_summary_tests.blood`
  tests passed, including a freshly opened empty journal and an inconsistent
  journal refusal. The unchanged `mobile` package passed nine VM and nine
  native tests, `check`, and lint with zero findings. The default live-sync
  `--blood-only` build passed without the status or mobile bridge ABI.
- The unchanged native secure-input driver refused missing input, submitted
  both UIKit controls, published, verified the exact bytes and clean journal,
  and displayed the original publication frame with no status button. This
  was run before the final sidecar-guard refinement, which that mode does not
  enter. Log/screenshot: `secure-input-regression.{log,png}` in the local
  evidence directory.

## Native results and cleanup

All three XCUITests passed on owned simulator
`2E96FF9A-F3B9-48AE-B87C-EB7FC0B2F911`. Each tapped **Sync status** and **Back**
and checked the correct overview returned.

| Launch | Visible status |
| --- | --- |
| Fresh `--status-only`, before enrollment or sync | No local sync result available |
| Existing verified publication, live work already complete | Locally applied revision: 2 |
| Fresh `--status-only`, same installed app after fixture and forward shutdown | Locally applied revision: 2 |

All three showed **Last successful sync: Not recorded.** The unchanged
publication proof verified the accepted and applied sequence 2 and exact
4,206,649 payload bytes. The binding, journal, and existing sidecar namespace,
inode/mode/mtime, and SHA-256 of every checked regular file were identical
before and after both populated reads. The unbound launch did not create a
binding. Results, logs, and 1206×2622 status/Back attachments are in the
ignored `.cache/mobile-platform/ios-status-t41/final-run/`; see the attachment
manifests and `final-run.log` in its parent directory. Pending and conflict
rendering were covered by the reducer test, not the live simulator fixture.

The runner verified deletion of the owned simulator and its private app
state. It closed Mac port 54821 and Linux port 37977, exited and removed the
owned server process/terminal and scratch, and verified lease release. An
earlier run stopped at an overlong SSH control socket path; the short private
scratch path fixes only that harness issue. The diagnostic/refusal and
secure-input regression runs also tore down their owned fixtures and guests.
Parent-provided archive and tools were left intact. No Android or physical
device behavior was verified in this slice.

An independent rebuild and all three native tap tests passed on owned simulator
`80B6897D-2E7B-428E-A27B-90DE1B890AD1`. The final offline screenshot showed
local revision 2 and **Not recorded**. The test again verified unchanged
journal and sidecar files. It removed the simulator and server fixture and
closed ports `55112/40063`. See `.cache/mobile-platform/ios-status-journal-review.log`
and `.cache/mobile-platform/ios-status-t41/independent/`.

## Ordinary app launch

Starting from `b117f2c`, rebuilt the opt-in arm64 `IOSSIMULATOR` app with the
same build command and the fixture tools from `b117f2c`. Ran the same verifier
from `.cache/mobile-platform/ios-status-launcher/`, with `app.launchArguments = []`
in `SyncStatusTests.swift` for both fresh launches. The owned iPhone 17
simulator `75C10AB7-0BD3-4415-9F4B-F62A4C646B4D` passed all three tap cases.
The ordinary launch exposed **Sync status** without a fixture button, showed
an empty result before enrollment, and later displayed **Locally applied
revision: 2.** after the fixture and forward had stopped. Both showed **Last
successful sync: Not recorded.** and returned to the overview on **Back**.
The publication path still passed. The journal and sidecar namespace, metadata
and digests were unchanged. Simulator, app state and fixture were removed;
Mac/Linux ports `57282/39281` closed. Build, run and XCUITest artifacts are in
`.cache/mobile-platform/ios-status-launcher/`. No production routing changed.

# t41 — opt-in iOS bridge native secure input

This is an arm64 simulator proof after `9d0bedc`. It does not change the default
read-only app, shared Android/iOS reducer or effect, pinned renderer, or release
routing. For the existing file-driven proof, run `accept.py` without
`--secure-input`; that still launches `--fixture-event`. Launch arguments for
manual native entry are `<phase> <loopback-port> <vault-uuid> --native-input`:
use the rendered Run button to present the native control in phases 0 and 2.

## Boundary

- The validated, empty-argument effect opens a UIKit secure text field, outside
  SwiftUI/renderer state. The field does not display its contents or offer
  copy, cut, paste, or undo. Submit reads the field once, clears it, resigns
  first responder, and dismisses it. The native handoff checks input size/type
  and confirms dismissal, no field text/focus, and an active application.
  Cancel, disappearing view, or loss of app activity drops the input. `String`
  and request/transport buffers still have unavoidable transient UIKit,
  Swift/Foundation, and URLSession copies. Mutable input buffers are wiped
  best effort; this is not secure-memory or disk-erasure certification.
- The native branch calls the same `EnrollmentWorker` with the exact loopback
  origin and vault. Its password enrollment and recovery methods take the
  submitted input directly. Approval replay uses the scoped Keychain record;
  publish reloads that session and the recovered master and uses the existing
  library lease, opaque folder binding/identity validation, and shared pass.
  The secure branch cannot call the old worker file readers for phases 0/2.
- The pinned `mobile_dispatch` pointer/length ABI is unchanged: only an
  empty-value event, allowlisted snapshot, and validated `Frame` cross it.
  The native completion sends a fixed code. No password/recovery value is
  put in effect args, renderer/Observable state, preferences, argv/env, or
  app diagnostics. Driver logs contain only fixed status markers and public
  fixture/ABI results; captured app console and regular app-container files
  (including preferences if present) were checked for both inputs and their
  base64 encodings. This is not an audit of all OS-managed logs or storage.
- **Direct simulator injection, not a gesture.** `simctl io` has screenshot
  support but no tap operation; no `idb` or `maestro` was installed. The runner
  starts `--secure-input-event` with only phase, loopback port, vault UUID and
  the flag. A separate mode-0600, owner-checked, single-link driver file is
  unlinked before native read, then assigned only to the UIKit field. The
  driver invokes the UIKit submit button via `sendActions(for: .touchUpInside)`
  after presentation and expects the fixed clear/dismiss marker from that
  handler. It checks that this transport and all old input files are absent
  around each phase. The disposable Linux fixture's recovery export is also
  read only after unlinking. The manual native entry mode uses neither file.

## Reproduce

Apple Silicon, Blood 0.0.23 `d1b78d0b` (store `ce5d0f30`), pinned Blood
Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`, Xcode 27.3 `27C47`, and a
private iPhone 17 iOS 27.2 simulator set. Use the parent-provided archive and
private Linux directory built from `9d0bedc`; the runner makes a per-run server
copy and uses the existing strict-host-key IPv4 loopback SSH forward.

```sh
umask 077
mkdir -p .cache/mobile-platform
python3 -B blood-client/mobile/ios/bridge-sync/accept.py \
  "$LIBUNISTRING_ARCHIVE" "$IOS_LIVE_TOOLS" \
  .cache/mobile-platform/ios-bridge-secure-input-t41.png --secure-input
# Prior driver regression, same tool inputs, independent scratch/simulator/server:
python3 -B blood-client/mobile/ios/bridge-sync/accept.py \
  "$LIBUNISTRING_ARCHIVE" "$IOS_LIVE_TOOLS" \
  .cache/mobile-platform/ios-bridge-secure-input-t41-fixture.png
```

| Input | SHA-256 |
|---|---|
| GNU libunistring 1.4.2 archive | `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8` |
| Linux `server` | `1ab77ee8a7c3f26b6594dc16c5435d0cafb0e498f64fc5c612e23a9394899fa9` |
| Linux `nanosync` | `f35684796fa37c2add2e9f4c64239e51e47c2c8d784872b895ec87ed503b686c` |

## Results

Without a driver input, phase 0 committed only `error` with no pending
record. The two native submits then committed `pending` and `recovered`;
separate launches committed `approved` and `published` without new input.
The existing wrong-recovery checks held. Read-only server inspection proved
one password session, one approved iOS enrollment, and that device as author
of live HEAD `2/17ba30c9-a7e4-4788-96a6-52c57155a865`. The shared pass verified
the ordered two chunks; host compared all 4,206,649 bytes and verified the
clean journal. Payload SHA-256:
`a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.

The inspected 1206×2622 PNG shows “Sync complete. The private replica published
to the test server.” Neither input screen was captured.
The ignored artifacts are `.cache/mobile-platform/ios-bridge-secure-input-t41.{log,png}`.

`file`, `vtool`, `otool`, `nm`, and `codesign --verify --strict` confirmed
arm64 `IOSSIMULATOR`, min iOS 18.0, SDK 27.3, UIKit/SwiftUI, Security, CryptoKit,
SDK SQLite, `mobile_dispatch` plus trap ABI, the prefixed runtimes and original
native pass/recovery/HTTP/install exports. No `mobile_step` or synthetic
scenario/checkpoint exports. Executable 4,643,472 bytes, SHA-256
`b53bb3b8cb237aceac7c5d4f2050b0531664232b25523272dd9d5cfc130e3ccf`.

The mandatory bridge reducer test and scratch check/lint/build passed; the
unchanged mobile package passed seven VM and seven native host tests,
check/lint and `check_host.py` against a freshly built cdylib. The default
live-sync `--blood-only` build passed with no bridge/onboarding ABI; the
standalone `--onboarding` build and ad-hoc signature verified with no mobile
bridge exports (build only). Python AST parsing, Codehygiene 0.5.0 and
`git diff --check` passed (Codehygiene
reported 0.8.0 available). The original `--fixture-event` driver reproduced all
four phases and the same bytes/head/journal in an independent disposable run.
Its ignored log/screenshot are `ios-bridge-secure-input-t41-regression.log` and
`ios-bridge-secure-input-t41-fixture.png` in `.cache/mobile-platform/`.

Cleanup: simulator `D95AE1EA-50D5-4CD3-B441-9D717C31EF56` deleted and its
private set confirmed empty; local build, app, Keychain, and journal removed.
Mac port `58763` and Linux port `38113` verified closed; `minibox-one/t238`
(PID `903291`) exited 0, released its lease, and its terminal and scratch were
removed. The regression also deleted its private simulator set and fixture,
removed `minibox-one/t239` after exit 0, and verified Mac port `59081` and Linux
port `51819` closed. Parent-owned archive/tools were left untouched.

Independent verification rebuilt on iOS 27.2 and repeated the missing-input
refusal, both native field submissions, and the live publication from Keychain
on simulator `AB1BA03F-D3B1-436F-B87E-09863A2AA66F`. The captured console and
app-container checks passed; the screenshot reproduced the redacted publish
frame. The driver removed the simulator, scratch, server terminal and fixture
and verified ports 59269 (Mac) and 35579 (Linux) closed. Independent artifacts:
`.cache/mobile-platform/ios-secure-entry-independent.{log,png}`. An earlier
independent attempt stopped before server readiness and removed its fixture and
simulator; no runtime pass was counted for that attempt.

Not verified: a real tap or keyboard gesture, backgrounding on actual hardware,
full OS telemetry, download/conflicts through this UI, physical devices, or
production integration.

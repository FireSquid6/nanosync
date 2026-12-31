# t41 — external iOS Files folder picker feasibility (blocked)

Baseline: pushed `898f7fa`. macOS 27.2.1 (`26B131`), Xcode 27.3 (`27C47`), arm64 iPhone 17 simulator, general iOS 27.2 runtime (`24B8117`). `simctl` can install apps and capture the screen but has no tap command; `idb` and Maestro were not on PATH. `xcodebuild -showdestinations` did not list the private-set iPhone 17, including with `SIMULATOR_DEVICE_SET_PATH`. XCUITest did run against a newly created iPhone 17 in the default set, selected by its explicit UUID with parallel testing disabled. The pre-existing booted simulator and physical destinations were not targeted. No accounts, signing changes, Xcode configuration changes, installs of tooling, or host desktop input were needed.

## Observed

- The real `UIDocumentPickerViewController` displayed a distinct Files-visible app (`Proof Owner`) under **Browse → On My iPhone**. XCUITest tapped its `Proof Owner, Container` cell. The guest DocumentManager logged `Validating selection of node FILocalAppContainerNode<Proof Owner>` followed by `Cannot find source for location`; the picker stayed at the parent. The owner app had already created the test folder and marker.
- Picker **Search** for `Disposable` found the actual `Disposable Fixture` folder in that app. Tapping the result entered the folder and showed the five-byte `marker.txt`. This is navigation, not a grant. Tapping **Open** via the accessibility button left the picker in place. The final retry waited for the marker cell, asserted the **Open** button was enabled and hittable, then synthesized a tap at its reported screen center `(348.5, 100.0)`. PID `33644` still showed `Ready` behind the picker and no private bookmark file existed. No delegate selection was observed; there was nothing to reopen. The inspected `.cache/mobile-platform/ios-external-files-picker.png` shows the picker still inside the fixture after the retry (SHA-256 `ac4b3e8f61f712355a70dcbaa0b9e8a53a217ecdb11f408af7a68cdd1a2ff92d`).
- Without a real grant, no shared external scan, stale/replaced-root refusal, permission denial, actual revocation, or no-write behavior under an external lease was verified. No URL/path injection was substituted and no authority integration was added. This result is limited to the tested runtime, fixture and routes; it is not a claim that all simulators cannot grant access.

## Minimal reproduction setup

Use two disposable, simulator-only UIKit or SwiftUI apps with distinct IDs, no App Groups, and a standalone XCUITest target. The scratch bundle IDs were `org.nanosync.blood.filesowner` and `org.nanosync.blood.filesprobe`. The owner app's display name was `Proof Owner`; in its Info.plist set `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace` to true. On owner launch, create `Documents/Disposable Fixture/marker.txt` containing `owner` (UTF-8, no newline) using the owner's `URL.documentsDirectory`. On probe button tap, present the controller directly from the probe's UI, keeping its delegate alive:

```swift
import UIKit
import UniformTypeIdentifiers

let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.folder], asCopy: false)
picker.delegate = delegate
present(picker, animated: true)
```

Do not set `directoryURL`. Start the probe display at `Ready`; in `documentPicker(_:didPickDocumentsAt:)` report only the callback count, not the URLs. The scratch probe would only try reading the marker and saving an iOS `.minimalBookmark` under its own `Library` after a successful `startAccessingSecurityScopedResource()`, with deferred stop. The reopen phase was designed to resolve the private record with `.withoutUI`, reject stale results and independently acquire access, but was not reached.

Create and boot a new simulator (never use `booted` as the target), install just the two apps, and run the standalone UI test. Here `out` is a disposable build directory containing the two simulator apps and `Picker.xcodeproj`, a scratch project with the `Picker` UI-test scheme:

```bash
set -euo pipefail
udid=$(xcrun simctl create Nanosync-Files-t41-Owned \
  com.apple.CoreSimulator.SimDeviceType.iPhone-17 com.apple.CoreSimulator.SimRuntime.iOS-27-2)
trap 'xcrun simctl delete "$udid"' EXIT
xcrun simctl bootstatus "$udid" -b
xcrun simctl install "$udid" "$out/Owner.app"
xcrun simctl install "$udid" "$out/Probe.app"
xcodebuild -project "$out/Picker.xcodeproj" -scheme Picker \
  -destination "platform=iOS Simulator,id=$udid" -parallel-testing-enabled NO \
  -derivedDataPath "$out/Derived" CODE_SIGNING_ALLOWED=NO test
```

XCUITest sequence: launch the owner, wait for its ready label, then launch the probe using `XCUIApplication(bundleIdentifier:)`. Tap `Choose Folder`; wait for `Browse`; go to `On My iPhone`. Try the cell ID `Proof Owner, Container`. On the Search attempt, from `On My iPhone` tap the Search field, type `Disposable`, and tap the cell labeled `Disposable Fixture, Folder`. Wait for cell ID `marker, txt`. Tap `probe.buttons["DOCPicker.actionButton"]`; for the final retry, use `probe.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: open.frame.midX, dy: open.frame.midY)).tap()` where `open` is that button. Require a delegate result before trying a new process. Use `xcrun simctl io "$udid" screenshot ...` before teardown if the picker stays open.

## Regression and teardown

The unchanged app-private [`build.sh`](build.sh) and [`accept.sh`](accept.sh) passed with the pinned local libunistring archive. Registration PID `33320` and reopen PID `33353` both returned the exact shared fixture scan. The reopen also passed its existing private-root rejection checks; they are not external grant evidence. See [app-private reproduction](../../ios-folder-evidence.md).

Uninstalled both feasibility apps and the UI-test runner, verified both app data containers were gone, deleted the owned test device `1E67A924-05E1-48DF-8549-FB7F3FCF4FFE` and the unused private-set device `416E8E12-036E-4090-98AA-10ECA5227146`, and verified neither UUID remained in its set or on disk. The baseline acceptance runner verified deletion of its own device `23A3FA52-186E-4FEF-B041-04AF263CF8A5`. Removed scratch builds, projects, logs and device sets; left the parent-owned source archive for the parent. The screenshot is an ignored local artifact. An independent rebuild and app-private run on `E3D7E424-24D4-4A4A-A636-1AD128B32317` reproduced both exact scans and the private-root rejections. The simulator, app data, build scratch and verified input archive were removed. Log: `.cache/mobile-platform/ios-files-baseline-independent.log`. The external picker trial was reviewed from its screenshot and probe report, not rerun. Default bridge and live proofs were not changed or rerun. No physical-device claim.

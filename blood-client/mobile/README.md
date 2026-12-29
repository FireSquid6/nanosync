# Blood Mobile platform preview

Opt-in **read-only bridge**, not a mobile sync client. The existing Java/Swift
apps, release artifacts, desktop dependencies and production defaults remain
unchanged. No migration, enrollment, filesystem, network, preference, secure-store,
widget or background operations are performed. Keep using the existing native apps.

See [platform/workflow and migration inventory](inventory.md), based on Nanosync
`fe20891` (the Android/iOS trees are unchanged at starting commit `d77b77f`).

## Pins and boundary

- Blood **0.0.23**, inherited from `../workspace.blood`.
- Framework: `package.blood` →
  `https://github.com/FireSquid6/blood-mobile.git`, directory `framework`, revision
  **`3a38d458aedd8ffe67a973c8a4335eb111914897`**. `../package.lock` records its
  verified content hash; existing dependency entries are unchanged.
- Native runtime/tooling source: `flake.nix` / `flake.lock` pin the **same GitHub
  revision** and NAR hash. This source-only flake neither supplies a development
  shell nor accepts SDK licenses. There are no local-checkout dependency pins.

```sh
# Resolve the locked native source without entering upstream's SDK shell:
nix eval --raw path:./blood-client/mobile#lib.runtimeSource.outPath
```

`mobile_step` accepts UTF-8 JSON `mobile.Event` and returns JSON `mobile.Frame`.
`mobile_dispatch` accepts event JSON plus a separate UTF-8 route snapshot and
returns upstream's `u32le state length | state | JSON frame` packet. The separate
snapshot overrides an embedded state. Use the generated header, pointer/length
pairs and disjoint caller-owned output. Zero is rejection; a short output remains
untouched and returns the required size for a pure retry. Check the Blood trap
record after foreign calls. Do not log incoming events or packets.

Only app `nanosync` is supported, with routes `""`, `android`, `ios`, and
`sync-status`. Actions select one of those routes or send `back`/`lifecycle`.
Event values are discarded. The standalone Sync status preview has no bound
replica, so it shows no local result and no recorded success time. It does not
inspect local files or start sync. See the [local status source audit](sync-status-source.md)
for the journal fields that a bound host can display. Both opt-in bound hosts
([iOS](ios/bridge-sync/status-evidence.md), [Android](android/bridge-sync/status-evidence.md))
read those fields locally and were verified after the test server shut down.
The snapshot contains only an allowlisted route; `persist=false`, `effects=[]`.
Unknown apps/actions/states, malformed input, input over 16 KiB and separate state
over 32 bytes fail closed. There are no secret-entry fields or credential-bearing
callbacks. A masked control would **not** make a snapshot or preferences safe for
secrets; future integration must retain native secret ownership.

The unmodified upstream example hosts only load `demo`, not this bridge.
Use the [iOS preview](ios/README.md) or [Android preview](android/README.md)
to launch the actual bridge from an Apple Silicon Mac; see
[iOS simulator evidence](ios-evidence.md) and [Android emulator evidence](android-evidence.md).
At fixture checkpoint `6f904ef`, both build/accept scripts passed. The overview showed
the new entry point on iOS 27.2 and Android API 37 arm64. The status frame was
checked through the iOS C ABI and Android JNI. A separate Android run tapped
**Sync status preview**, checked all three states in the accessibility tree,
and captured `.cache/mobile-android/accept.SEdrKfub/status.png`. The
[iOS XCUITest](ios/README.md#native-sync-status-taps-fixture-checkpoint) also opened the screen,
checked the three rows, and navigated Back. All guests were deleted. Ignored logs are in `.cache/mobile-platform/`
with the `ios-status-preview-` and `android-status-preview-` prefixes.
Running upstream `scripts/android run sync` or `scripts/ios run sync` is not a
Nanosync preview check. Mobile sync and physical-device verification remain open.
Separate [iOS simulator](ios-discovery-evidence.md) and
[Android emulator](android-discovery-evidence.md) probes exercise capability
discovery against synthetic loopback fixtures and an
[authorized live Blood server](live-discovery-evidence.md); neither preview app uses them.
Separate [iOS](ios-enrollment-evidence.md) and [Android](android-enrollment-evidence.md)
enrollment worker checks verify secure-store replay after a synthetic lost response.
Both workers also verified a live pending-to-approved restart against the disposable
Blood server. Separate [iOS](ios-recovery-evidence.md) and
[Android](android-recovery-evidence.md) probes unlocked the legacy recovery-wrap
fixture with the shared Blood core and platform cryptography. The
[standalone iOS](ios-live-vault-evidence.md) and
[Android](android-live-vault-evidence.md) checks also unlocked live disposable
vaults and reloaded their protected keys offline after restart. The optional
[iOS](ios-transport-evidence.md) and [Android](android-transport-evidence.md)
transports exercised shared HTTP requests and object transfers against synthetic
fixtures. Neither is wired into the preview. The [shared sync provider split](sync-provider-evidence.md)
also removes the engine's direct OpenSSL and libunistring linkage. The optional
[iOS](ios-sync-crypto-evidence.md) and [Android](android-sync-crypto-evidence.md)
sync crypto providers passed shared fixtures on owned guests. The optional
[Unicode provider](unicode-provider-evidence.md) passed both guests using the
same version and source as desktop. The [SQLite and replica journal proof](sqlite-evidence.md)
verified initialization and fresh-process reopen on both guests. The
[iOS](ios-folder-evidence.md) and [Android](android-folder-evidence.md) folder
proofs verified private opaque handles and descriptor-relative scans in installed
app sandboxes. The [iOS](ios-live-sync-evidence.md) and
[Android](android-live-sync-evidence.md) live replica proofs used that engine to
transfer a two-chunk file through a disposable Blood server and reopen both
journals. Both [iOS](ios-conflict-recovery-evidence.md) and
[Android](android-conflict-recovery-evidence.md) replayed a pre-send interruption
and preserved both conflicting edits. Both also replayed after live acceptance
when the process stopped before the replica engine received the native reply.
The [iOS onboarding proof](ios-onboarding-sync-evidence.md)
also enrolled natively and synced after relaunch using its Keychain session and
vault key. [Android onboarding](android-onboarding-sync-evidence.md) likewise
published and reopened using Keystore. Its same-head cold hydration now passes
using a journaled atomic no-replace rename instead of the hard link refused
by Android. The [opt-in iOS bridge proof](ios-bridge-sync-evidence.md) drove
native onboarding and publication through `mobile_dispatch` and rendered the
completion without credentials. The [Android bridge proof](android/bridge-sync-evidence.md)
reproduced those phases using instrumented touchscreen taps on the pinned
Compose renderer. The [iOS UIKit](ios/bridge-sync/secure-input-evidence.md) and
[Android EditText](android/bridge-sync/secure-input-evidence.md) proofs verified
native submission without sending secrets through the bridge. The harness filled
both native fields directly; Android also verified a separate injected touch on
Submit. The [iOS Files picker probe](ios/folder/t41-external-files-evidence.md)
reached an external folder but received no grant on the tested simulator. The
[Android external folder probe](android/folder/t41-external-folder-evidence.md)
verified separate picker and All Files grants, but shared storage did not provide
the birth-time stamp required for durable root identity. External folder
authority and production integration remain open.

## Deterministic host checks

From the repository root with Blood 0.0.23 and Clang 16+:

```sh
export PATH="$HOME/.nix-profile/bin:/nix/var/nix/profiles/default/bin:$PATH"
mkdir -p .cache/mobile-platform
(cd blood-client && blood pkg fetch --offline && blood test mobile)
(cd blood-client && blood test mobile --engine native)
(cd blood-client && blood check mobile && blood lint mobile)
(cd blood-client && blood build nanosync_mobile --emit cdylib \
  --emit-header ../.cache/mobile-platform/mobile.h \
  -o ../.cache/mobile-platform/libnanosync-mobile.so)
python3 blood-client/mobile/check_host.py .cache/mobile-platform/libnanosync-mobile.so
```

For an initially empty package cache, `blood pkg fetch` downloads the pinned
packages; it does not install an SDK. `--engine native` above means a compiled
**Linux host test**, never an Android/iOS test. The Python check calls the actual
exported C ABI, checks packet retry/JSON compatibility, rejection without writes,
secret non-echo and both source pins. Tests use explicit inputs, no clocks/sleeps,
accounts, devices or real client state. The package does not depend on a new sync
engine or pull desktop/native sync adapters into its ABI.

## Historical Linux handoff evidence

Verified before the macOS continuation on Linux x86_64:

| Check | Result |
| --- | --- |
| `blood --version` | 0.0.23 (`304e45c1`, store `ce5d0f30`) |
| `blood test mobile` | 4 passed (VM) |
| `blood test mobile --engine native` | 4 passed (compiled Linux host) |
| `blood check mobile`; `blood lint mobile` | Passed; 0 lint findings |
| Host cdylib + generated header; `check_host.py` | Passed; actual exported ABI and pins |
| Locked runtime source evaluation | Passed; GitHub revision above |
| Selected baseline journal/scanner/legacy-transport tests | 8 passed; host fixtures only |
| Android engine/test and iOS TypeScript checks | Passed |
| Baseline browser-compatibility tests | 2 failed: existing `node_modules` lacks `core-js-pure/actual/{object/has-own,structured-clone}.js`; stopped that part, no dependency/source repair |
| Targeted Python codehygiene | Passed, no squiggles (0.5.0; update notice: 0.8.0 available) |

The initial baseline test attempt used PATH Bun 1.3.3, not the baseline 1.4.2.
The eight passing cases and typechecks were also rerun in the existing root Nix
host shell with Bun 1.4.2; this does not repair the missing browser-bundle dependency.
Neither these checks nor historical acceptance recorded in the native docs are
new device evidence.

**Android stopped before build/launch:** no configured project-local approved
SDK/NDK or emulator/image was found. `ANDROID_HOME`, `ANDROID_SDK_ROOT` and
`ANDROID_NDK_HOME` were unset; `adb`, `emulator`, `avdmanager`, `sdkmanager` were
absent from PATH; no realized SDK/NDK was found in the Nix store or inspected local
cache directories. KVM exists, but that is not an SDK/emulator. PATH Java exists;
the mutable Gradle 9.8.1 under `~/.local/opt` is not the approved project toolchain
and was not used. Existing Nanosync Android shells specify JDK 21, Gradle 9.8.2,
API 37/Build Tools 36.0.0 but no NDK. Upstream additionally needs NDK
28.2.13676358 and its shell is **aarch64-darwin only**. It accepts Google's license
and downloads unfree SDK/emulator components, so it was not entered. Its scripts
produce only arm64-v8a native libraries; existing Nanosync Linux emulator images
are x86_64. Do not substitute an x86_64 APK assembly or host library as arm64 native
evidence. No SDK installation/license acceptance, AVD creation, device query,
install or permission/network/account change was attempted.

**iOS stopped before build/launch:** this is Linux, with no `xcrun`, `xcodebuild`,
Swift compiler, `codesign`, Apple iOS SDK or simulator. Upstream's script expects
an already booted arm64 iOS 17.4+ simulator; existing Nanosync targets iOS 18.
Device installation additionally requires authorized signing/App Groups and
provisioning. No Apple tooling, signing identity or account was configured.

**GUI:** ADM 0.1.0 is available and its help was inspected. There is no Linux GUI
host for this bridge; no GUI/ADM workspace was launched and the host display was
not used. ADM is not an Android/iOS emulator. Native UI, accessibility, lifecycle,
folder durability, real networking, background delivery and device acceptance
remain unverified. No APK, iOS app, cross-target build, signed artifact, cutover or
mobile-sync implementation is claimed.

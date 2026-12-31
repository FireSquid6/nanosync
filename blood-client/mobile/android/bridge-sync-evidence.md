# Opt-in Android Blood Mobile bridge → native sync

This debug-only proof installs `org.nanosync.blood.bridgesync.android` and its
instrumentation APK on one owned API 37 arm64 AVD. It does not change default
preview routes/ABI, standalone proof modes, or production/legacy builds.

## Boundary

The build copies the pinned, unmodified Compose `MobileScreen.kt` and wire
models from Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`. It adapts the
iOS fixture reducer in scratch, changing only platform copy and effect name.
The host commits the real `mobile_dispatch` packet only after verifying its
snapshot, non-persistence, fixed view tree and (on start only) a single
`fixture` / `nanosync.android.fixture` effect with empty args. There is no
upstream demo, generic effect runtime, form, or preferences persistence.

The Activity has no exported entry point. Instrumentation supplies a worker
callback, not an action or a value. The driver finds the visible Compose
button in the guest accessibility tree and injects touchscreen DOWN/UP inside
its bounds. Only the resulting Compose click dispatches `run-fixture`. The
validated effect invokes the existing native worker off the UI thread. Only a
fixed typed result returns to the Activity and becomes a `fixture:*` action
with an empty value. The private password and recovery display use the
standalone proof's stdin-only, consume-and-unlink handoff. The worker reuses
the exact private root lock, Keystore scopes, replica binding, identity and
staging checks. The session and master are borrowed inside native sync. No
credentials, origin, vault ID, filename, path or folder handle go to the UI or
reducer. The private snapshot oracle never reads the secure store.

## Reproduce

From the repo root on Apple Silicon, with the already realized SDK and cached
Blood/Gradle dependencies. Use only the authorized strictly host-key-checked
SSH fixture and unused ports. No SDK/license/signing configuration changes.

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
mkdir -p .cache/mobile-platform
out=$(mktemp -d /private/tmp/android-bridge-build.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
android=blood-client/mobile/android
sources=/private/tmp/nanosync-android-bridge-sources.J1kTbOkv
tools=/tmp/nanosync-android-live-tools.hQnV3N6U
bash "$android/live-sync/build.sh" "$out" "$sources/libunistring.tar.gz" \
  "$sources/sqlite.zip" "$HOME/.gradle/caches" --bridge-sync
python3 -B "$android/onboarding-sync/accept.py" "$out" "$tools" 5558 15057 \
  --bridge-sync .cache/mobile-platform/android-bridge-published.png
```

| Input | SHA-256 |
|---|---|
| libunistring 1.4.2 | `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8` |
| SQLite 3.53.3 | `bb80bf8a3bffc19241ce8aba5a4bc74e9c3980013cb0b5f0f0976a99516942af` |
| Linux `server` (2f5a9a6) | `4575ed94c8b737431208943f124da61aaddf59a76edd0564d71ae6f9f6bdd737` |
| Linux `nanosync` (2f5a9a6) | `fa0bb85f3233a26703152679ffed7080387b8d18f1119b9e48a5d44cb06760af` |

The existing acceptance harness verifies strict IPv4 loopback SSH, one
`adb reverse --no-rebind` mapping on the owned AVD, and non-loopback egress
refusal. It releases each fresh process only after the preceding barrier
and verifies reverse removal, uninstalls, private process/scratch teardown,
server exit/lease release and port closure. The capture is exported only
after the private journal, fixture bytes, and read-only server metadata
verify publication.

## Build and regressions

macOS 27.2.1 (`26B131`, arm64), Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`),
Gradle 9.8.2, API 37, NDK `28.2.13676358`, Build Tools `36.0.0`, and emulator
37.2.13.0. The scratch reducer test, Blood check/lint, cross-build,
`assembleDebug assembleDebugAndroidTest`, signature and APK/ELF checks passed.
The packaged native libraries are AArch64: `libbridge.so`, `libmobile.so`,
`liblive.so`, `liblive_jni.so`, `librecovery.so`, `librecovery_jni.so`, and
Compose's `libandroidx.graphics.path.so`. Exports include JNI `MobileBridge.step`,
`mobile_dispatch`, its prefixed trap ABI, native `OnboardingCheck.runPass`
and `nanosync_android_live_pass`. No scenario/checkpoint symbols or dynamic
curl/OpenSSL/SQLite dependencies. The app targets API 37 (min 28), has one
non-exported Activity and only INTERNET and ACCESS_NETWORK_STATE permissions.

| APK | SHA-256 |
|---|---|
| App | `d3fd349dcc08899d0d698f732b3dd3acf7dd90ddb3dcb66c4862f06d109c9b3f` |
| Instrumentation | `d1217ee2754724d4ec91dd44ec761ae741c8ee775022e236705cd7310624d9c8` |

The unchanged host mobile suite passed (7 VM, 7 native, check and zero lint
findings), and the assembled `MobileScreen.kt` matched the pinned file
byte-for-byte. Bash syntax, ShellCheck `-x`, Python AST, Codehygiene and
`git diff --check` passed. The standalone Android proof modes were not rerun
in this slice; their worker and the default preview sources are unchanged.

## Installed result

Owned `NanosyncUnicode_Cxq8mvYF` (`emulator-5558`, private adb `15057`) reported
`arm64-v8a`, SDK 37. Each phase used a fresh guest process, actual injected
touchscreen DOWN/UP on the Compose button, and exactly three accepted JNI
packets (initial frame, start/effect, typed completion):

| Phase | Guest PID | Native action verified |
|---|---:|---|
| 0 | 2591 | Keystore readback before POST; pending; unapproved recovery returned 401 with no key. |
| 1 | 3500 | Passwordless approved replay after owner approved the exact pending device; incorrect recovery input refused. |
| 2 | 3945 | Live wrap unlocked; recovered key stored through Android Keystore. |
| 3 | 4134 | With no further private input, stored session/master drove the shared replica pass and published. |

The live HEAD and server SQLite matched accepted/applied journal head
`2/17ba30c9-a7e4-4788-96a6-52c57155a865`. The journal's observed head is still
the pass's starting head (`1/3cfbd205-cf49-4f53-9596-10564e1ce315`), which is
also the server-verified parent. The server had one password session, one
approved Android enrollment, one Android publication, and matching exact
references. The authenticated manifest yielded two ordered chunk IDs
(`715d6a87aa7220068e00a2aa10d42dafbd5e3ecc66fe0f4b5d72e0a92ab88c24`,
`3778e261e2f2fb1c92773fcb25854447cb95fe20d22232f092bc853f5f04033b`), lengths
4,194,304 and 12,345 bytes. All 4,206,649 fixture bytes matched
`a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`. The
journal had the exact file inventory, no conflicts and no pending work.

The inspected 320×640 capture shows **Nanosync · Android sync proof** and
“Sync complete. The private replica published to the test server.” No test
identity, path, port or secret is visible. Capture SHA-256:
`7b678453ce3b086607cd5c9d82d847b2654f7360b4dc1ecfb4680775aa593f1c`.
Ignored artifacts: `.cache/mobile-platform/android-bridge-published.{log,png}`
and `android-bridge-verified-build.log` in the same directory.

Acceptance exited 0. Reverse `tcp:57992` was removed, the app and test were
uninstalled, emulator `87650` and adb `87645` reaped, and the private AVD, adb
home, snapshots, SSH control and build scratch removed. Console ports
`5558`/`5559`, adb `15057`, Mac forward `57992` and Linux `55581` closed.
The Linux server (`896041`) exited 0, released its lease, and the runner
removed its disposable copy. Parent-supplied archives and binaries were not
modified. Earlier runs that failed UI readiness or the initial host check
(which expected the observed head to advance on publication) also tore down.

Independent verification rebuilt and ran all four phases on
`NanosyncUnicode_hv7dVuIE` (`emulator-5562`, private ADB `15069`). Each phase
accepted a real injected touchscreen tap and three JNI packets; fresh PIDs
2640, 3474, 3940 and 4112 used one device identity and one session. The same
live HEAD, exact fixture bytes, and clean journal were verified. The screenshot
reproduced the redacted published frame. The reverse mapping, packages, guest,
snapshots, remote fixture and build scratch were removed, and ports 58281 (Mac)
and 46545 (Linux) were checked closed. Independent artifacts:
`.cache/mobile-platform/android-bridge-independent.{log,png}`.

This proves only the four emulator phases through the opt-in bridge. No secret
form, external folder/permission, download/reopen in this bridge, background
work, physical device, distribution or production cutover was tested.

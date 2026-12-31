# Opt-in Android live shared replica proof

`android/live-sync` packages the same Blood pass oracle as the iOS proof, with
only its native layers and ABI names substituted in scratch. The installed
Android test APK calls `nanosync_replica.sync_replica` through the existing
Android HTTP and JCA providers, the same pinned GNU libunistring 1.4.2 and
SQLite 3.53.3 proof sources, and the shared Linux/Bionic atomic install shim.
The build does not modify production manifests, routes, pins, SDK licenses,
or any existing signing material. Gradle creates its disposable debug key in
private scratch and runs offline with an isolated copy of the module cache.

The instrumentation worker owns a nonblocking exclusive flock on the app's
private data directory. It checks that a second descriptor cannot lock the
same inode, opens directory components without following links, and verifies
current bindings, canonical descriptor paths, device/inode and statx birth
time before and after lending paths and a same-device stage descriptor to
Blood. The journal and replica directory are distinct children of a random
opaque slot. Bindings contain only handles, directory identity and route/device
metadata; the worker has no interface for selecting external paths. The
fresh process also checks negative inode, birth-time and symlink cases. This
lock is for cooperating code in this disposable app, not protection against
arbitrary same-UID code or Android document providers.

The host driver provisions and approves two exact Android device IDs on a
disposable Blood server. The worker uses the existing Android recovery ABI to
unlock the live wrap. Only the one-shot, private, mode-0600 app input contains
scoped credentials and the 70-byte recovery display. It is transferred from
stdin with `run-as`, never through adb push or shared storage, validated for
type, UID, mode and link count, and unlinked before reading. No password, token,
recovery display or master is passed in argv, environment, UI or logs. Mutable
buffers are wiped where owned; JVM, JCA, Blood, Python and filesystem copies
are not guaranteed erasable. App-driven enrollment and persistent Keystore
retention are separate and not exercised here.

## Reproduce

From the root of the checkout on Apple Silicon macOS with Blood 0.0.23, the
already realized pinned Android SDK/NDK/JDK/Gradle and API 37 ARM64 image, the
existing strict SSH config, and authorized local source archive inputs:

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
out=$(mktemp -d /private/tmp/android-live-build.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
bash blood-client/mobile/android/live-sync/build.sh "$out" \
  "${LIBUNISTRING_ARCHIVE:?}" "${SQLITE_ARCHIVE:?}" "$HOME/.gradle/caches"
python3 -B blood-client/mobile/android/live-sync/accept.py "$out" \
  "${ANDROID_LIVE_TOOLS:?private minibox-one directory with server and nanosync}" 5572 15082
```

The server driver uses only strict SSH to `minibox-one`: `--disposable-init`,
`--disposable-owner` via stdin, `server vaults create --recovery-output`, and
`--disposable-existing --port 0`. The forward binds IPv4 loopback on both
hosts. The Android runner uses its own AVD and adb daemon, checks the emulator
console identity, and allows only the matching `adb reverse --no-rebind` TCP
mapping. The inherited macOS sandbox policy applies from emulator launch;
the same policy must deny non-loopback IPv4 and IPv6 connect attempts. The
runner confirms mapping removal, target-process absence between phases, app
uninstall, and AVD/private adb cleanup. No other guest or device is targeted.

The shared oracle checks exact authenticated manifest length/hash, two ordered
distinct chunks of 4,194,304 and 12,345 bytes, exact heads and revision,
no pending proposal/apply, rollback/fork rejection, and wrong-device journal
refusal. The Android worker independently checks every file byte against the
fixture generator, as well as file type, owner, link count and executability.
The host correlates the ordered chunk IDs across distinct process IDs and the
result with `/v1/head` on the live fixture.

## Verified run

On Darwin arm64 macOS 27.2.1, Blood 0.0.23 (`d1b78d0b`), NDK
`28.2.13676358`, Build Tools `36.0.0`, Gradle 9.8.2, emulator 37.2.13.0
(build 16740729). The commands above ran with `out=/private/tmp/android-live-build.h6uTwIxM`,
`LIBUNISTRING_ARCHIVE=/private/tmp/nanosync-android-live-sources.rltCReoG/libunistring.tar.gz`,
`SQLITE_ARCHIVE=/private/tmp/nanosync-android-live-sources.rltCReoG/sqlite.zip`, and
`ANDROID_LIVE_TOOLS=/tmp/nanosync-android-live-tools.DzTxCoB3`.

- Scratch Blood check and lint (0 findings), both Android cdylib builds,
  Kotlin/Gradle `assembleDebug assembleDebugAndroidTest`, APK signature and
  library inventory, and ELF/symbol inspection passed. The APKs packaged
  only arm64-v8a: four AArch64 JNI/provider libraries. `liblive_jni.so` calls
  `nanosync_android_live_pass` in `liblive.so`, with no dynamic libcurl,
  OpenSSL or SQLite dependency. The app manifest has backup disabled and
  only INTERNET/ACCESS_NETWORK_STATE permissions; no UI or exported service.
- Owned AVD `NanosyncUnicode_O0jFPf8L`, `emulator-5572`, private adb port
  `15082`, guest SDK `37` and ABI `arm64-v8a`. Three installed instrumentation
  runs (`am instrument -w -r -e phase 0|1|2 -e port 64732`) used guest PIDs
  `2613` (upload), `3424` (apply to the empty reader), `4020` (both journals
  reopened, both `Unchanged`). The two ordered chunk IDs agreed across phases:
  `7a85d930c05dbfc25992006e97d12f7cda3af24376eab159b7f4aa8dda96b869`
  and `40a045a988c041895eda9f08bcee935c8d20cfeb7e101dfa9ebf09c82e02d65c`.
  Both roots contained exactly 4,206,649 expected bytes for `Étage.bin`, SHA-256
  `a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.
- `minibox-one`, Linux x86-64 ELF PIE server/CLI supplied from `b9e3a4e`, PID
  `842132`, fixture `/tmp/nanosync-android-sync.goP1VOiW`. Server SHA-256
  `b3feaf16a19372d9d1e7e8e09b58e1d38fe6a92dbece97eae8bbfd2f7e026ee1`;
  CLI SHA-256 `e260ae5f9ef4341f89a6aedffc15ebe73212512fca563169abc52a411d6d131e`.
  The host saw `1/ce15a93c-1a16-4431-9a09-d84b6006b606` before any phase and
  `2/17ba30c9-a7e4-4788-96a6-52c57155a865` after all phases. Journal identity,
  applied/accepted/observed heads, rollback and same-sequence fork checks passed.
- Verified reverse `tcp:64732` removed; packages uninstalled; private AVD,
  adb and control sockets removed; Mac port `64732` and Linux port `39759`
  closed. The server exited 0 after PID-bound SIGTERM, released `.sync-owner`,
  and its fixture was deleted. Build scratch was removed; the supplied archives
  and Linux tools were left untouched. `bash -n`, Python syntax and
  `git diff --check` passed. Codehygiene was advisory (remaining findings are
  mostly JNI/ABI naming and dense validation); no tool update was made.

Independent review rebuilt the APKs and repeated the full run on
`NanosyncUnicode_qFBuOASK` (`emulator-5562`, private ADB `15063`), with PIDs
2598, 3410, and 3936. HEAD, chunk lengths, exact bytes, and journal guards
matched. The reverse mapping, both packages and app data, AVD, ADB, Mac port
65038, Linux port 60895, Linux fixture and private build inputs were removed.
Log: `.cache/mobile-platform/android-live-independent.log`. The iOS fixture
also passed after making its enrollment helper reusable, with unchanged iOS
behavior; log: `.cache/mobile-platform/ios-live-oracle-parity.log`.

This is not a device, power-loss, background scheduler, external folder,
production TLS or release proof. Static libunistring is for internal testing;
see [Unicode provider evidence](unicode-provider-evidence.md).

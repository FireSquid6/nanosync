# Android capability discovery — emulator slice

This is a separate debug-only, `android:testOnly` APK and instrumentation pair
under [`android/discovery/`](android/discovery/), not a launcher or a sync client.
It does not change the default Android preview, the legacy app, or production
permissions and effects. Only the test target requests `INTERNET`; its network
security config denies cleartext except to `127.0.0.1`. Android's config cannot
restrict ports, so the seam additionally requires a debuggable application and
the exact literal `http://127.0.0.1:<explicitly-opted-in-port>/v1/capabilities`
before calling the service. There is no release variant.

Discovery calls the unmodified Android Blood Mobile `Services.run("http", …)`
with a bodyless GET, JSON Accept, and a 16 KiB download limit. The pinned service
uses `Proxy.NO_PROXY` for this route, disables caches and redirects, and strictly
decodes response UTF-8. The seam refuses an installed process cookie handler and
accepts only status 200 with a nonempty bounded body. JNI sends the UTF-8 bytes
to the existing `nanosync_decode_capabilities` ABI and reads the Blood trap code
on that same thread. It returns only the decoded maximum object ciphertext size
or a rejection; it does not expose the response, trap text or an admin URL.

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`); Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`); pinned Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`;
JDK 21.0.11, Gradle 9.8.2, Android Build Tools 36.0.0, API 37,
NDK 28.2.13676358, and emulator 37.2.13.0 (`16740729`). The parent scripts resolve
existing realized tool paths offline from the same pins as the preview. The
isolated Gradle project reuses cached coroutines 1.7.3. No tools were installed
and no licenses were accepted.

From the repository root:

```sh
bash blood-client/mobile/android/build.sh --discovery --offline
# Set project to the absolute path printed after "Discovery build: ".
bash blood-client/mobile/android/accept.sh --discovery \
  "$project/build/outputs/apk/debug/NanosyncDiscovery-debug.apk" 5582 15061
bash blood-client/mobile/android/build.sh --offline  # Default packaging regression
```

The acceptance script creates a fresh ARM64 API 37 Google APIs AVD and a private
ADB server, verifies the console name/ABI and waits for guest boot completion.
It disables Wi-Fi and mobile data on that disposable guest before installing.
The instrumentation itself binds an IPv4 loopback socket to port zero **inside**
the guest; readiness is successful bind/listen, not a delay or a host listener.
All HTTP stays in the guest. No host fixture, adb reverse, SSH/tunnel, Mac or
minibox endpoint, or existing emulator/physical device is used. Each synthetic
response is ordered by the request sequence. The fixture checks the exact GET
line and Host port, Accept, absent auth/cookie/transfer headers, and EOF without
body bytes. A cookie response, a redirect and a Basic challenge test that the
app neither sends credentials nor follows the redirect. Socket timeouts only
bound failed I/O; there are no sleep-based traffic checks.

## Build and guest results

Final artifact directory: `.cache/mobile-android/discovery-build.KXTATGwu/`.
Both APKs were verified with `apksigner`; signing is debug only. `abi.log`
shows `libdiscovery.so` and `libmobile.so` as ELF64/AArch64; `libdiscovery.so`
exports `Java_dev_blood_mobile_CapabilityDecoder_decode` and links to
`libmobile.so`, which exports `nanosync_decode_capabilities` and
`blood_last_trap_code`. Neither links libcurl.

| APK under `build/outputs/apk/` | Package | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `debug/NanosyncDiscovery-debug.apk` | `org.nanosync.blood.discovery.android` | 4,237,995 | `dbdcb47d833451b51cf2707af2a06be967dcb9845e73682cf061c00cb98b69cc` |
| `androidTest/debug/NanosyncDiscovery-debug-androidTest.apk` | `org.nanosync.blood.discovery.android.test` | 146,332 | `38ee79da85e77380e730c3a64848efdcb0e01810fe7a99429ca546198f394b7f` |

Final acceptance directory: `.cache/mobile-android/accept.99FDEqNX/`.
`target.log` identifies the fresh `NanosyncDiscovery_99FDEqNX` instance,
`emulator-5582`, private adb server port `15061`. `device-abi.log` reports
`arm64-v8a` / API 37. `check.log` reports
`Nanosync Android capability discovery passed` and `INSTRUMENTATION_CODE: -1`.
From guest `native.log` (logcat prefixes removed):

```text
READY: guest fixture bound to 127.0.0.1:44303
PASS: debug and exact explicitly opted-in loopback URL required
PASS: pinned native HTTP GET at 16 KiB decoded by Blood
PASS: rejected non-200 (status_201)
PASS: rejected redirect (status_302)
PASS: rejected authentication challenge (status_401)
PASS: rejected unsupported version (unsupported_body)
PASS: rejected malformed JSON (unsupported_body)
PASS: rejected invalid UTF-8 (invalid_utf8)
PASS: rejected empty body (body_size)
PASS: rejected oversized body (too_large)
CLEANUP: guest fixture listener closed and worker joined
PASS: 9 exact GETs; no credentials, cookies, request body, or redirect follow
```

`cleanup.log`: both APKs uninstalled, emulator PID 4797 and private adb PID
4789 reaped, private AVD/adb home removed, exit 0. `lsof -nP -iTCP:5582
-iTCP:5583 -iTCP:15061 -sTCP:LISTEN` found no remaining host listeners. An earlier
run on a separate new AVD passed the same traffic checks on guest port 36945;
that run preceded the explicit `testOnly` manifest attribute. Build and log
directories are local ignored evidence, not tracked artifacts.

### Other checks

- `blood pkg fetch --offline`; `blood --db "$db" test mobile --engine vm` and
  `--engine native` (7/7 each); `blood --db "$db" check mobile` and `lint mobile`
  (clean); run from `blood-client` with a private temporary DB.
- Gradle `--offline --no-daemon -Pandroid.useAndroidX=true -Pandroid.builder.sdkDownload=false tasks --all`
  in the copied discovery project exposed `assembleDebug` and
  `assembleDebugAndroidTest`, with no release tasks. APK inspection confirms the
  debug target has no activity, service, receiver, or provider.
- The default preview rebuilt offline in `.cache/mobile-android/build.9k47W1Hk`.
  Both APK hashes matched the pre-slice build `.cache/mobile-android/build.JOjka6O3`;
  the main preview APK still has no requested permissions.
- Bash syntax, `git diff --check` and ShellCheck 0.11.0 passed (excluding the
  existing SC2016 false positives on shell command strings). JNI compiled with
  `-Wall -Wextra -Werror`; CodeHygiene 0.5.0 flagged only the mandatory JNI symbol
  name. Kotlin is outside that checker's supported languages.

The independent rerun rebuilt both discovery APKs with matching hashes
(`discovery-build.rAyJN60n`) and reproduced the guest results in
`accept.Le49JA6f`. It uninstalled both APKs, removed the private AVD and adb
home, and left all three ports free. The default preview APK and its test APK
also matched the pre-slice hashes (`build.xxU5lOSr`).

## Limits

Guest synthetic HTTP only. The non-debug gate is exercised with the debuggable
flag cleared in a test context, not by installing a release app. The text
service does not return response headers for content-type validation. No
production HTTPS/TLS, real authentication, storage, enrollment, sync, physical
device, production cutover or default preview relaunch was tested.

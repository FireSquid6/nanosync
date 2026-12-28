# Optional Android transport for `nanosync_http.Native`

`mobile/android/transport` supplies `nanosync_http_android.Android`. It does not
replace the shared HTTP protocol, frame decoder, sync engine, or any shipped
provider. The only Android APK that opts in here is the isolated `--transport`
instrumentation target.

## Native host contract

Add the package with `allow_ffi: true` and `provide { nanosync_http_android.Android }`
around the existing shared Blood calls. Link the provider into the caller's
Blood ARM64 Android library; compile `Endpoint.kt` and `AndroidHttp.kt` in the
native host. `proof/bootstrap.c` shows the thin JNI bootstrap: the caller's
Blood root exports the registration entry using `AndroidRegistration`, the
bootstrap includes its generated header, and each foreign entry checks the
caller's prefixed trap code immediately and leaves the Blood thread runtime.
The proof uses prefix `nanosync_android_transport_blood`. A minified host must
preserve `AndroidHttp` and its JNI-visible methods.

Load the JNI bootstrap library before calling `AndroidHttp.run`. Construct the
scope from the approved base and invoke the entire synchronous Blood operation
on the same native worker (not on the main looper, across an async suspension,
or via a Blood worker hop). Native calls without that scope fail closed; native
endpoint validation and canonicalization also require the worker scope. Request
URLs must match the scheme, host, effective port and exact encoded base path
under `<base>/v1/`. Traversal, path parameters, ambiguous escaping, queries,
fragments, user info and malformed UTF-8 are rejected. JNI uses sized buffers
with strict decoding; network workers never hold borrowed Blood memory.

HTTPS uses platform trust and hostname verification, and `Network.openConnection`
bound to the current non-VPN Wi-Fi network (`ACCESS_NETWORK_STATE`, `INTERNET`);
no direct cellular fallback or proxy is used. The transport will not follow
redirects and rejects an installed `CookieHandler`. The host must not install
or race changes to process-wide cookie, authenticator or TLS defaults. Android
exposes no per-connection `Authenticator` setter; challenged requests with
standalone platform defaults are rejected, but this is not a guarantee for a
host with a custom authenticator. No TLS trust overrides or cleartext policy
are supplied for release. Cleartext requires a debuggable context and explicit
opt-in to the literal `127.0.0.1` with the exact decimal port; the separate
instrumentation APK has a loopback-only network security policy.

The shared request limits still apply. The provider bounds both declared and
streamed bodies, checks successful object MIME, versions, kind, digest header
and exact length, and uses platform `MessageDigest` SHA-256 before an upload
can perform I/O. The shared caller still validates the frame. JNI reports only
fixed failure codes, not URLs, bearers, bodies or platform exception text.

`cancel()` permanently closes the scope, cancels pending work, disconnects its
active connection and suppresses publication if cancellation wins. It cannot
undo a request already received by the peer. Borrowed cancel/peer descriptors
are **unsupported**: every value other than `-1` returns transport `-5` before
I/O, without polling, consuming or closing the descriptor. Do not wire this to
a descriptor-based caller without adapting cancellation. The deadline bounds
waiting for the network worker; the platform performs connection teardown.

## Reproduce

On Apple Silicon macOS with the existing realized tools and offline caches,
from the repository root:

```sh
BLOOD_OFFLINE=1 bash blood-client/mobile/android/build.sh --transport --offline
bash blood-client/mobile/android/accept.sh --transport "$APK" 5584 15069
```

Use the reported `NanosyncTransport-debug.apk` for `APK`. The runner requires
free owned console and isolated ADB server ports, starts a private Android 37
Google APIs arm64 AVD, and disables Wi-Fi and cellular before instrumentation.
All fixture requests terminate at a listener created inside the guest and bound
to literal IPv4 loopback. No ADB reverse, forwarding, tunnel or host fixture is
used.

## Results

macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`),
Gradle 9.8.2, NDK `28.2.13676358`, emulator 37.2.13.0 (build `16740729`),
Android 37 Google APIs guest, `arm64-v8a`. Both debug APKs passed `apksigner`;
the target requested only `INTERNET` and `ACCESS_NETWORK_STATE`. Its two
packaged libraries (`libtransport.so`, `libtransport_jni.so`) were AArch64
with no curl, libssl or libcrypto dependency or imported symbol. Blood
`test protocol http --engine native` passed 19/19; workspace check and scoped
lint and isolated proof check/lint passed. NDK C `-Wall -Wextra -Werror`, shell
syntax, ShellCheck at warning level and `git diff --check` passed.

The guest verified **25 exact requests** through the actual shared Blood
paths: head and remote error decoding; no redirects, cookies or default
challenge replay; exact GET/POST/PUT reply caps and over-limit rejection;
object frame download with declared or chunked length; rejection of wrong
encoding, MIME, version, kind, duplicate digest/length, checksum or frame
metadata; and object PUT with the expected bytes and request headers. Invalid
scope, opt-in, malformed paths, invalid timeouts, wrong upload digest, active
borrowed descriptors and an installed cookie handler sent no requests. The
fixture signals only after parsing the exact held GET; cancellation then
returns transport `-5` from the shared call, suppresses the result and closes
the held socket without a sleep or an elapsed-time assertion.

Final logs: `.cache/mobile-android/transport-build.xUcv2buk/{build,abi}.log`
and `.cache/mobile-android/accept.niTdCdPO/{target,device-abi,check,cleanup}.log`.
Instrumentation returned `-1` (success). Cleanup uninstalled both APKs,
closed the in-guest fixture and joined its thread, reaped the owned emulator
and isolated ADB processes, and removed the private AVD/ADB home. Console
5584, emulator ADB 5585 and isolated server 15069 were verified not listening.

The independent run rebuilt matching hashes for both APKs
(`transport-build.Vcv0wZhC`) and reproduced all 25 requests and cancellation
in a new arm64 AVD (`accept.vYYSe0vn`). Its listener, packages, emulator, private
adb, and AVD directory were removed; ports `5576`, `5577`, and `15077` were free.

Not verified: actual HTTPS/trust or Wi-Fi traffic, real stalled-deadline
expiry, a release or physical device runtime, production integration, and
end-to-end sync/replay against a live Blood server.

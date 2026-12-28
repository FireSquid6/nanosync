# iOS capability discovery — simulator slice

`ios/discovery/CapabilityDiscovery.swift` is a standalone seam, not wired into
any app. `discoverCapabilities(at:developmentLoopbackPort:)` accepts only the
literal `http://127.0.0.1:<opted-in-port>/v1/capabilities` in a debug simulator
build. It does not accept a default port, aliases, URL credentials, queries,
fragments, or alternate paths. The optimized non-debug probe rejects even this
URL. No production HTTPS policy or existing read-only preview behavior changed.

The seam calls the pinned Blood Mobile `Services.run("http", ...)` with a
bodyless `GET`. The build uses unmodified `Services.swift`, `Binary.swift`, and
`Folders.swift`; the standalone probe supplies the `HostError` type normally
provided by the upstream UI runtime. The native service disables cookies,
credential storage, and caching, refuses to follow redirects, and caps received
data at 16 KiB for this request. The seam also checks status 200 and a nonempty
bounded body before invoking the generated C ABI. `nanosync_decode_capabilities`
takes a borrowed pointer and length, enforces its own 16 KiB cap, calls the shared
Blood decoder, and returns the peer maximum object ciphertext size or zero on
rejection. Swift checks `blood_last_trap_code()` immediately on the same thread;
no input text, trap message, or admin URL is returned or logged. This is a local
capability-body budget, not a change to the shared protocol metadata limit.

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), Xcode 27.3 (`27C47`), general iOS 27.2 Simulator (`24B8117`).
Both Blood Mobile pins remain at `3a38d458aedd8ffe67a973c8a4335eb111914897`.
From the repository root with the cached pins, Nix, and the installed SDK/runtime:

```sh
(
  set -eu
  scratch=$(mktemp -d /private/tmp/nanosync-discovery.XXXXXXXX)
  trap 'rm -rf -- "$scratch"' EXIT
  (cd blood-client && blood pkg fetch --offline &&
    blood --db "$scratch/host-db" test mobile --engine vm &&
    blood --db "$scratch/host-db" test mobile --engine native &&
    blood --db "$scratch/host-db" test protocol --engine native &&
    blood --db "$scratch/host-db" check mobile &&
    blood --db "$scratch/host-db" lint mobile &&
    blood --db "$scratch/host-db" build nanosync_mobile --emit cdylib \
      --emit-header "$scratch/host.h" -o "$scratch/host.dylib")
  python3 blood-client/mobile/check_host.py "$scratch/host.dylib"
  bash blood-client/mobile/ios/discovery/build.sh "$scratch"
  xcrun lipo -archs "$scratch/discovery-debug"
  xcrun lipo -archs "$scratch/discovery-release"
  python3 blood-client/mobile/ios/discovery/accept.py "$scratch"
  git diff --check
)
```

Host: 13 dependencies verified; mobile VM 7/7, mobile Darwin native 7/7,
protocol Darwin native 14/14; mobile check and lint passed (zero findings).
The existing host ABI/pin check passed. ShellCheck 0.11.0 on `build.sh` and
CodeHygiene 0.5.0 on `accept.py` passed. Swift compiled with warnings as errors;
Swift and Blood are outside CodeHygiene's supported languages.

Both executables were arm64 `IOSSIMULATOR` (min 18.0, SDK 27.3), with
`_nanosync_decode_capabilities` and `_blood_last_trap_code` linked. The probe
waited for `simctl bootstatus` completion and the fixture's bound socket before
spawning; all responses and request counts were deterministic (no sleeps). Output
from the final run, excluding the simulator boot progress:

```text
PRIVATE: simulator device set /private/tmp/nanosync-discovery.vL8p8pnJ/discovery-sim-8bpymmqk
OWNED: simulator F357E3CA-E21B-4AB4-9ADC-B5A612B9A270
READY: owned fixture listening on 127.0.0.1:65267
PASS: release refuses loopback even with explicit opt-in
PASS: only exact opted-in loopback capability URL is allowed
PASS: Blood trap is checked separately from decoder rejection
PASS: pinned native HTTP GET decoded by Blood
PASS: rejected non-200
PASS: rejected redirect
PASS: rejected unsupported version
PASS: rejected malformed JSON
PASS: rejected invalid UTF-8
PASS: rejected empty body
PASS: rejected oversize body
PASS: 8 exact GETs; no redirect follow, cookie, credential or request body
CLEANUP: fixture listener closed
CLEANUP: deleted F357E3CA-E21B-4AB4-9ADC-B5A612B9A270; private device set verified empty and removed
CLEANUP: removed build scratch /private/tmp/nanosync-discovery.vL8p8pnJ
```

`lsof -n -iTCP:65267 -sTCP:LISTEN` confirmed no listener remained. An earlier
successful run likewise closed port 65133 and deleted simulator
`A4F3F298-92AB-4B6B-81B8-6EFE16CA58B3`; both scratch directories were removed.
If a run is forcibly interrupted before cleanup, the `PRIVATE` and `OWNED` lines
identify the set and UUID for `xcrun simctl --set "$device_set" delete "$udid"`.
No existing simulator, Simulator GUI, display, device, SDK selection, signing
setting, or remote fixture was used.

The independent rerun reproduced all eight requests and rejection checks, then
closed port 65377 and removed simulator `F43EA2E3-996F-4295-B828-2AD2C08E47CD` and
its private device set. The existing arm64 Android preview also rebuilt offline;
that was a packaging regression check, not an Android launch or network test.

## Limits

This is local synthetic HTTP evidence only. The pinned text service exposes
status and body, not response headers; this probe requests JSON and validates the
body with Blood, but cannot attest to the peer's declared Content-Type. Only a
scalar from the decoded capabilities crosses the C ABI. No production discovery
or TLS, authentication, enrollment, storage, Android runtime, mobile sync,
physical-device behavior, or cutover was verified. Preview ABI behavior was
regression-tested on the host; the existing iOS app was not relaunched.

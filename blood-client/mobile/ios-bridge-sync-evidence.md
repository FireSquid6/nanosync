# Opt-in iOS Blood Mobile bridge → live native sync

This is an installed **simulator proof** for `org.nanosync.blood.bridgesync`, not
an iOS release route. The default mobile preview, `mobile_step`/`mobile_dispatch`
ABI, standalone proof modes, Android, and production routing are unchanged.

## Route and input boundary

- `live-sync/build.sh … --bridge-sync` builds the opt-in `nanosync_mobile`
  reducer in a scratch workspace, using the tracked Blood Mobile framework
  lock entry at `3a38d458aedd8ffe67a973c8a4335eb111914897`. It links the
  generated `mobile_dispatch` ABI, the existing `Runtime.patch` plus an
  opt-in patch, and the pinned, unmodified `Mobile.swift` renderer. A
  validated `Frame` starts exactly one `nanosync.ios.fixture` effect with
  empty args. No generic native effect runtime is enabled.
- Exact exercised launch: `simctl launch --console-pty
  --terminate-running-process <owned-UDID> org.nanosync.blood.bridgesync
  <phase-0-to-3> <approved-loopback-port> <fixture-vault-UUID> --fixture-event`.
  On first activation the harness sends the same `run-fixture` action as the
  renderer's button, with an empty value. **No tap was performed.** Omit the
  final flag to leave the action to the button. The UI shows only fixed
  phase/result text; there are no input fields, host details, or paths.
- The effect calls the existing native onboarding phase entry point and
  `EnrollmentWorker`/`VaultKeychain`. Password and recovery display use the
  existing mode-0600 consume-and-unlink handoffs. The session and master are
  read natively from their scoped Keychain records for the shared replica
  pass. The Swift renderer can only send empty-value UI actions; only the
  native worker completion path sends `fixture:pending`, `fixture:approved`,
  `fixture:recovered`, `fixture:published` or `fixture:error`. No secrets,
  UUIDs, paths or ports enter the event, frame, state or effect args. No
  preferences or app log carries credentials. The driver checks the captured
  app console for the supplied inputs and their base64 encodings.
- The existing native namespace lease, descriptor/identity checks and shared
  sync/write safeguards are unchanged. Networking uses exact IPv4 loopback
  and the [previously approved strict loopback SSH fixture](ios-onboarding-sync-evidence.md).
  The app uses only the existing local simulator ad-hoc Keychain entitlement
  pattern, scoped to its separate bundle ID.

## Reproduce

Apple Silicon, Blood 0.0.23 `d1b78d0b` (store `ce5d0f30`), Xcode 27.3
`27C47`, iPhone 17 simulator with iOS 27.2. Supply the authorized 641f7ce
Linux fixture tool directory on `minibox-one` and pinned libunistring archive.

```sh
umask 077
mkdir -p .cache/mobile-platform
python3 -B blood-client/mobile/ios/bridge-sync/accept.py \
  "$LIBUNISTRING_ARCHIVE" "$IOS_LIVE_TOOLS" \
  .cache/mobile-platform/ios-bridge-sync-published.png
```

| Input | SHA-256 |
|---|---|
| GNU libunistring 1.4.2 archive | `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8` |
| `server` | `c79a1f7dda622f8fbb84af8a48ce9100eef96b9335b80487c70bc28ddc89a16e` |
| `nanosync` | `c34f0395044fb9cf00278f44e779d4d4019254b50f27af3408a576ed85238dff` |

## Verified result

All four phases committed through `mobile_dispatch`: native pending (with
unauthorized recovery refused), approval replay (a wrong recovery value
refused), recovery into Keychain, then a fresh launch publishing with no new
private inputs. Read-only server inspection confirmed one password session,
one approved iOS enrollment and that device as publication creator. The shared
pass authenticated revision `2/17ba30c9-a7e4-4788-96a6-52c57155a865` and two
ordered chunks (4,194,304 and 12,345 bytes); host verification compared all
4,206,649 bytes of `Étage.bin` and checked the journal had no pending work or
conflicts. SHA-256: `a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.

The 1206×2622 simulator capture shows **Nanosync · iOS sync proof** and
“Sync complete. The private replica published to the test server.” No
identifier, path or secret is displayed. Files retained locally (ignored):
`.cache/mobile-platform/ios-bridge-sync-published.png` and
`.cache/mobile-platform/ios-bridge-sync-run.log`.

The executable was 4,583,984 bytes, SHA-256
`bd3021420b17b9a9c06e030eb6a9c2c2a59ec5ca45b5994c0b40145db4c5247e`.
`file`/`vtool` reported arm64 `IOSSIMULATOR`, min 18.0, SDK 27.3;
`otool -L` showed SwiftUI, Security, CryptoKit and SDK SQLite;
`codesign --verify --strict` passed. `nm` confirmed `mobile_dispatch`, its
trap ABI, the prefixed shared-pass/recovery runtimes, shared pass, native
recovery, HTTP, and Darwin install exports. No demo or synthetic scenario
was invoked.

The opt-in reducer test passed (rejects nonempty value, repeated start and
out-of-phase completion); scratch check/lint passed. The unchanged mobile
suite passed (7 VM and 7 native host tests), as did mobile check/lint, the
compiled default host ABI/pin check, and the default live-sync `--blood-only`
build with no bridge or onboarding export. ShellCheck, Bash syntax, Python AST
and `git diff --check` passed.

Cleanup: owned simulator `CF4A7CDF-A1BC-4B47-9B21-7107355F425A` deleted and
its private device set empty; scratch/app/Keychain/journal removed; Mac port
`56907` and Linux port `60047` closed. The disposable Blood server
`minibox-one/t232` (PID `881270`) exited 0, released its lease, and its
terminal and fixture were removed.

Independent verification rebuilt and ran all four phases on simulator
`8FEBA6D8-C620-4FBB-9949-6B1B3F5B54C5`. The screenshot reproduced the same
published frame, with no path, identifier or secret. The live HEAD, exact
fixture bytes and clean journal matched. The simulator, local scratch, remote
fixture and server terminal were removed; Mac port 57201 and Linux port 58037
were verified closed. Independent artifacts:
`.cache/mobile-platform/ios-bridge-sync-independent.{log,png}`.

This slice does not verify a real tap, native secret-entry UI, downloads
through this bridge, external folders, background work, or physical devices.

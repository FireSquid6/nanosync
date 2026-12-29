# Opt-in iOS onboarding to shared replica sync

This is an installed simulator proof, not a production route. It runs one
native iOS enrollment and one private replica against a disposable real Blood
server. It reuses [native enrollment and Keychain](ios-enrollment-evidence.md),
[live native recovery](ios-live-vault-evidence.md) and the
[live shared sync build/providers](ios-live-sync-evidence.md). The original
synthetic enrollment and two-replica vectors are not modified.

## Authorization and private inputs

- Only the opt-in `NANOSYNC_ONBOARDING_SYNC` simulator build links the new
  native path. The normal iOS live-sync runner and synthetic inputs do not
  select it. The onboarding build does not compile the synthetic bootstrap
  or the conflict/checkpoint ABI. The proof uses a separate bundle ID and the
  existing simulator application-identifier and local ad-hoc signing pattern.
- The native worker consumes the disposable password once using an owned,
  mode-0600, single-link app-container handoff, unlinked before read. The
  native worker adds the frozen enrollment request and password session to
  Keychain and reads back the identical record **before** POST. Only the
  native pending UUID is reported. Pending recovery must return HTTP 401 and
  the scoped slot must still be absent.
- The fixture owner checks its only pending request is that exact iOS UUID
  and approves it via the owner op on stdin. A fresh native process replays
  the recorded bytes, observes `approved` for the same UUID and requires a
  valid wrong recovery display to fail without storing a key. Another native
  launch consumes the actual disposable recovery display (also unlinked before
  read), unlocks the live wrap using the existing ABI, and persists the master
  in its origin/vault-scoped native Keychain slot.
- The sync operation returns only the UUID; there is no credential accessor
  or UI effect. It requires an approved replay of the private record again,
  then lends the stored credentials to a typed, non-main native job for the
  same origin/vault. The app supplies no fresh inputs to sync processes. No
  bearer/master goes through the host runner, argv, env, proof binding,
  preferences or the SwiftUI view. Mutable buffers are wiped best effort;
  managed runtime copies and one-shot files are not a secure erase claim.
- SwiftUI presents only the literal proof label, with no interpolation or
  model state. App argv accepts only phase, exact opted-in loopback port and
  vault UUID. The driver filters the console to exact phase/PID/device markers
  and typed redacted failures, and rejects known private input bytes in the
  captured stream. This is a source/argument and captured-console audit, not a
  screenshot or an audit of system-managed logs.
- The worker holds the exclusive Library lease and verifies canonical
  descriptor paths, private permissions, no-follow relative bindings,
  persisted inode/birth identities and same-volume stage before/after the
  pass. Only nonsecret binding metadata is persisted. Sync uses the shared
  Blood pass and Darwin no-replace/exchange adapter. Download is the shared
  same-head hydration operation after shared eviction: it requires zero
  cached chunks before download and two afterward. No second replica, new
  crypto algorithm or alternate initial sync engine is involved.

## Reproduce

Apple Silicon, Blood 0.0.23, Xcode 27.3, iOS 27.2 simulator runtime; use only
private copies of the authorized `e45cc87` Linux tools and the pinned local
GNU libunistring 1.4.2 source. The runner copies the supplied server/CLI into a
new remote mktemp fixture. It initializes with `--disposable-init`, performs
owner setup/approval over `--disposable-owner` stdin, creates the vault using
`server vaults create --recovery-output`, and starts
`--disposable-existing --port 0`. All fixture app traffic uses the existing
`ssh -F ~/.ssh/herdr-onboard/config -o StrictHostKeyChecking=yes` IPv4
loopback-to-loopback forward to `minibox-one`. No production service, reverse
forward or external folder is used.

```sh
umask 077
export PATH="$HOME/.nix-profile/bin:$HOME/.local/bin:/nix/var/nix/profiles/default/bin:$PATH"
python3 -B blood-client/mobile/ios/onboarding-sync/accept.py \
  "${LIBUNISTRING_ARCHIVE:?provide the pinned local source archive}" \
  "${IOS_LIVE_TOOLS:?provide the private minibox-one binaries directory}"
python3 -B blood-client/mobile/ios/enrollment/check.py
bash -n blood-client/mobile/ios/live-sync/build.sh
shellcheck blood-client/mobile/ios/live-sync/build.sh
python3 -B -c 'import ast,pathlib; ast.parse(pathlib.Path("blood-client/mobile/ios/onboarding-sync/accept.py").read_bytes())'
uv run --offline --with numpy "$HOME/.pi/agent/skills/codehygiene/__init__.py" \
  blood-client/mobile/ios/onboarding-sync/accept.py --check --no-color
git diff --check
```

Input SHA-256:

- libunistring source: `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8`
- Linux x86-64 ELF PIE `server`: `c0c551091ce520408adb7e80d0cc6956a0f78d709ba26adb027bfb6f8ec3b21d`
- Linux x86-64 ELF PIE `nanosync`: `53b8fb89b6b2bcea1e9b1f0ad57a04fb7be02ccd96975cda4e597a82e21e58ca`

## Verified live result

The acceptance command exited 0 with Blood 0.0.23 `d1b78d0b` (store
`ce5d0f30`) and Xcode 27.3 `27C47`. The runner used the existing build command
`bash blood-client/mobile/ios/live-sync/build.sh "$out" "$LIBUNISTRING_ARCHIVE" --onboarding`.
Scratch `blood check`, zero-findings lint and `ios-sim-arm64` static build
passed. The installed executable SHA-256 was
`3d74db745ba2b73e842d4fb56e96c05bee6b49f4bee330a6b13c0d908d69a0da`.
`file`, `xcrun vtool -show-build`, `xcrun otool -L`, `xcrun nm -U` and
`codesign --verify --strict` confirmed Mach-O arm64 `IOSSIMULATOR`, min 18.0,
SDK 27.3, SDK SQLite, Security and CryptoKit; both prefixed Blood runtimes,
shared pass/hydration ABI, iOS HTTP, Unicode, install and recovery symbols.
No curl/OpenSSL imports or old synthetic scenario/checkpoint symbols.

Bundle `org.nanosync.blood.onboardingsync` on owned iPhone 17 simulator
`59AE9BFE-654B-42CF-8E2F-B861BDA7EBF8` (iOS 27.2):

| Phase | PID | Verified native result |
|---|---:|---|
| 0 | 84911 | Persisted and reread the scoped pending record before POST, then got pending; unauthorized wrap GET returned 401 and no key existed. |
| 1 | 86168 | After owner approval of exact UUID `b681a547-49eb-4891-a4fd-8e7c3988cc9e`, replayed from Keychain without password; valid wrong recovery was rejected, no key stored. |
| 2 | 87225 | Replayed same approval, consumed live recovery display, authenticated the server wrap and saved the native key. |
| 3 | 87969 | No private input. Used the same scoped session and master from Keychain to publish using `sync_replica`. |
| 4 | 90549 | Used shared same-head eviction and verified no visible file. |
| 5 | 91780 | Used shared download on the same root and HEAD, with zero cached chunks before and two afterward. |
| 6 | 93438 | Fresh process returned unchanged, observed the live HEAD, verified authenticated manifest and passed wrong-device/rollback/fork journal guards. |

Every launch reported the same device UUID and the driver verified no inputs
remained. The live `/v1/head` and a read-only server SQLite check agreed on
`2/17ba30c9-a7e4-4788-96a6-52c57155a865`; SQLite also confirmed one password
session, one approved iOS enrollment, and the same device as publication
creator. The native pass authenticated a one-file manifest with two ordered,
distinct 4,194,304- and 12,345-byte chunks. The host independently compared
all 4,206,649 bytes of `Étage.bin` after publish and after download, SHA-256
`a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`. Final
read-only journal inspection confirmed the applied/accepted/observed HEAD,
matching downloaded inventory, no conflicts and no pending proposals,
apply/transfer, restoration or hydration work.

The runner closed the Mac port `52672`; identity-checked pidfd SIGTERM
stopped only `minibox-one/t22t` PID `856760` (exit 0, lease released) and Linux
port `41199` was verified closed. The owned server terminal and
`/tmp/nanosync-ios-sync.BkQzSdYw` were removed. It shut down and deleted the
simulator, confirmed its private device set empty, and removed
`/private/tmp/ios-onboarding-sync-e3wfpkir` (app, Keychain, journal and data).
Sanitized log: `.cache/mobile-platform/ios-onboarding-sync-run.log`.

The original synthetic enrollment runner passed and deleted its simulator
(`02C4227E-0263-4BF6-882F-7EC9786BE277`). The default live-sync `--blood-only`
build/check/lint and Swift 6/warnings-as-errors simulator typecheck passed, with
no onboarding ABI in the default header; neither two-replica vector was
changed or rerun. Shell syntax, ShellCheck 0.11.0, Python AST parsing,
Codehygiene 0.5.0 and `git diff --check` passed.

Independent verification rebuilt and ran on simulator
`2FC07B65-164E-4DE7-AB02-35A38294BBBE`. PIDs 652, 685, 704, 722, 756,
779 and 805 reproduced all seven phases using one device UUID and one server
session, including wrong-key refusal and exact cold hydration. The simulator,
app data, remote fixture and server terminal were removed, and Mac port 52906
and Linux port 33987 were checked closed. Independent log:
`.cache/mobile-platform/ios-onboarding-independent.log`.

This proof does not cover physical devices, external folder permissions,
production TLS, native forms, background scheduling, licensing/distribution,
legacy migration or power-loss durability.

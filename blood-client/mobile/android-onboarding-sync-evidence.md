# Opt-in Android onboarding to shared replica sync

This proof installs a separate debug app and instrumentation APK on one owned
API 37 arm64 AVD. There is no launcher, UI, external folder, production routing
change, SDK download, or signing configuration change. It reuses the
[Android enrollment](android-enrollment-evidence.md),
[recovery](android-live-vault-evidence.md), and
[live-sync](android-live-sync-evidence.md) providers. The build substitutes
Android layers and ABI names in a scratch copy of the
[iOS hydration oracle](ios/onboarding-sync/hydrate.blood.in). The opt-in build
excludes the two-replica driver and scenario/checkpoint ABI. The default
acceptance is **enroll → recover → publish → fresh unchanged reopen**, with no
eviction. The separate disposable `--hydrate` mode verifies Android's
no-replace rename install; the original hard-link failure is retained below.

## Scope and checks

- The native worker reads back the origin-scoped Keystore-backed record and
  checks the exact encoded request and session before the first enrollment
  POST. Pending recovery must return 401 with no key. The fixture owner
  approves only the reported UUID, and a fresh process replays the record
  without a password. A checksummed wrong display must fail with the key
  still absent. Another fresh process unlocks the live wrap and persists the
  master in the origin/vault-scoped Keystore-backed store.
- Fresh sync processes check adjacent scopes are empty, replay approval, and
  borrow the stored session and key under the enrollment lock for one
  synchronous off-main native operation. There is no token or master getter.
  Native mutable input buffers are wiped on exit. Coroutine cancellation
  interrupts the synchronous job, while the existing HTTP provider retains
  its bounded requests and cancellation/disconnect behavior. This is not a
  secure erase claim for managed or filesystem copies.
- Only the disposable password and recovery display enter the guest, via
  separate pipe deliveries to the same private one-shot path; native code
  checks type, UID, permissions and link count and unlinks before reading.
  The only instrumentation arguments are phase, port and vault UUID. The
  driver retains only phase/PID/device markers and fixed failure codes from
  the instrumentation stream. It never fetches the bearer, master, or wrap.
  This is a source and captured-output check, not a system log audit.
- The existing private directory lock, no-follow handles, canonical paths,
  device/inode/birth checks and same-volume stage protect the single replica.
  The mode-0600 binding contains only nonsecret route, identity and directory
  metadata. Each guest process is force-stopped and the driver waits for
  its PID and package processes to be absent before releasing the next phase.
  Only the binding and the fixture/journal files cross into private host snapshots, never the secure
  store. The native pass checks the live HEAD and authenticated manifest; the
  host checks the exact bytes and correlates the journal with read-only server
  SQLite, without fetching a credential.

## Reproduce

From the repository root on Apple Silicon macOS, with the previously realized
pinned SDK/NDK/JDK/Gradle and API 37 arm64 image. Supply read-only libunistring
1.4.2 and SQLite 3.53.3 archives and the private Linux binaries from `112fe3b`.
Use the authorized strict host-key-checked SSH configuration to `minibox-one`.
The driver copies the supplied binaries into a disposable remote directory and
uses `--disposable-init`, `--disposable-owner` via stdin,
`server vaults create --recovery-output`, and `--disposable-existing --port 0`.
It uses one IPv4 loopback-to-loopback SSH forward and one scoped
`adb reverse --no-rebind`. The owned AVD and adb inherit the existing sandbox,
which denies non-loopback IPv4 and IPv6 connect attempts.

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
out=$(mktemp -d /private/tmp/android-onboarding-build.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
android=blood-client/mobile/android
bash "$android/live-sync/build.sh" "$out" \
  "${LIBUNISTRING_ARCHIVE:?}" "${SQLITE_ARCHIVE:?}" "$HOME/.gradle/caches" --onboarding
python3 -B "$android/onboarding-sync/accept.py" "$out" "${ANDROID_LIVE_TOOLS:?}" 5564 15068
(cd "$android/live-sync" && shellcheck -x build.sh accept.sh)
for script in "$android"/{live-sync/{build,accept},onboarding-sync/guest}.sh; do bash -n "$script"; done
git diff --check
```

Inputs used:

- `/private/tmp/nanosync-android-onboarding-sources.f1e5zhTA/libunistring.tar.gz`:
  SHA-256 `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8`.
- `/private/tmp/nanosync-android-onboarding-sources.f1e5zhTA/sqlite.zip`:
  SHA-256 `bb80bf8a3bffc19241ce8aba5a4bc74e9c3980013cb0b5f0f0976a99516942af`.
- `/tmp/nanosync-android-live-tools.2VaJQn9b/server`: Linux x86-64 ELF PIE,
  SHA-256 `497d9081c7ae8929366e8d239d9ea718bf6d329dc85e7e7b392dd44deed928ab`.
- `/tmp/nanosync-android-live-tools.2VaJQn9b/nanosync`: Linux x86-64 ELF PIE,
  SHA-256 `84c1716afacd158e2f2bbe543bb1d784f7979c10d1dedc0f96b4fb9f5b3e84e9`.

## Installed build

Darwin arm64 macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), NDK 28.2.13676358, Build Tools 36.0.0, Gradle 9.8.2, emulator
37.2.13.0 (`16740729`). The final APKs were built in
`/private/tmp/android-onboarding-final.C0DRennb`; the hydration attempt used
`/private/tmp/android-onboarding-build.WiNIozIp`.
Blood check, zero-findings lint, both `aarch64-linux-android` cdylib builds,
offline `assembleDebug assembleDebugAndroidTest`, APK signature checks and
ELF inspection passed. Both APKs target API 37 and have minimum API 28.
`org.nanosync.blood.onboardingsync.android` packages only `arm64-v8a`:
`liblive.so`, `liblive_jni.so`, `librecovery.so`, and `librecovery_jni.so`,
all AArch64. The instrumentation package is `.android.test`. There are no
dynamic curl, OpenSSL or SQLite dependencies, and no scenario/checkpoint
symbols. The app requests only INTERNET and ACCESS_NETWORK_STATE.

| APK | SHA-256 |
|---|---|
| `app.apk` | `6e6636d91c3b238748115dbf4e01260c1b8170af2d0d0d669b7e1035136d5ee8` |
| `test.apk` | `49d91a9aceedf2515cd081eb4c0670983a5e52515a1b078e26cf1aba7d24e215` |

## Verified live Android onboarding and unchanged reopen

The final run used `NanosyncUnicode_ott1CTj5`, `emulator-5564`, private adb
port `15068`, and a new API 37 `arm64-v8a` guest. The one device UUID was
`95e8ee45-5b88-4ca4-93f6-904068baa82c`:

| Phase | Guest PID | Check |
|---|---:|---|
| 0 | 2620 | Keystore readback before POST; pending; wrap GET 401; no key. |
| 1 | 3208 | After owner approved the exact only pending UUID: passwordless approved replay; valid wrong display rejected; no key. |
| 2 | 3447 | Replayed approval; one-shot live recovery authenticated the wrap and persisted the scoped key. |
| 3 | 3766 | Stored session/master only; published the exact 4,206,649-byte `Étage.bin` fixture. |
| 6 | 4039 | Fresh unchanged reopen; same live HEAD and manifest; wrong-device, rollback, and fork guards passed. |

The authenticated manifest reported the same ordered, distinct 4,194,304- and
12,345-byte chunks at publish and reopen. Their IDs were
`ba3a0ce49be05a3310dbaed526ae760d6f2481a49c8ed120c418390432efd580` and
`9ebf421de88e469345163e05eac527b61a34e3d994d50dbf8d776dfcc82f042e`.
The live `/v1/head`, read-only server SQLite and journal agreed on
`2/17ba30c9-a7e4-4788-96a6-52c57155a865`; the server had exactly one approved
Android enrollment, one password session, one publication, and matching
references. The authenticated publication names genesis
`16c25293-76d6-4e9e-b6b0-014380d15209` as its parent. The host compared all
4,206,649 bytes at both phases, SHA-256
`a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.
The final journal had all three heads, exact downloaded inventory, no
conflicts or pending proposals, apply/transfer, restoration or hydration
work, and no new operation or transfer records on reopen.

Acceptance exited 0. The runner verified reverse `tcp:55073` absent,
uninstalled both APKs and removed app state, reaped emulator `89084` and
adb `89079`, and deleted its private AVD/adb home and local snapshots.
Console ports `5564`/`5565`, adb `15068`, and Mac port `55073` were closed.
Linux server PID `868651` exited 0 after identity-checked pidfd SIGTERM,
released its lease, and Linux port `37027` was closed; the runner removed
`/tmp/nanosync-android-sync.SBfvfVWR`. The final APK build scratch was retained
for parent verification by request; the parent owns its removal. Sanitized logs:
`.cache/mobile-platform/android-onboarding-{build,sync-run}.log`.

## Android cold hydration via no-replace rename

Add `--hydrate` to the reproduction command. Eviction first proves the same
native rename on disposable names in the actual owned source and destination
directories, checks birth time and identity, and rechecks the original before
unlinking it. A probe failure leaves the real file untouched. An interrupted
probe may leave either `*-probe-source` or `*-probe-target`; replay refuses to
remove those names or complete eviction until the artifacts are inspected.

Android selects the existing descriptor-relative `RENAME_NOREPLACE` primitive
at build target selection, never in response to a hard-link or permission
error. The stage and destination are anchored in the private same-device
worktree. The verified stage is synced before SQLite records its device, inode
and birth time in the existing download operation `detail` (WAL, synchronous
FULL). Recovery with a staged name requires an absent destination and the
journaled stage identity; recovery without the stage requires the journaled
identity at the destination. Both require authenticated length and SHA-256,
exact mode, ownership and one link, followed by directory syncs. A separate
file with identical bytes is not a successful installation. The stage and
intent are not discarded on uncertainty. A fully verified pre-journal stage
can be adopted only under the same private, tagged intent and with the
destination absent; an incomplete or mismatching stage is left in place.

There is no schema migration. Downloads marked `rename-v1:` in the hydration
root-device field cannot be replayed by older readers as a hard-link intent.
Android refuses unmarked downloads left by older builds, rather than assigning
identity to a legacy destination or changing the legacy stage protocol.
Linux and iOS continue to use the unmarked hard-link path, including its
two-link recovery window. Do not downgrade an Android replica with an in-flight
rename download; recover it with the rename-aware build first.

The installed API 37 `arm64-v8a` run on owned `NanosyncUnicode_zBvPdIQ7`
(`emulator-5564`, adb `15068`) passed all seven phases against the authorized
loopback fixture on `minibox-one`. PIDs 3844, 4073, 4133 and 4233 published,
evicted, hydrated and reopened unchanged, respectively. The 4,206,649 bytes
matched the fixture SHA-256 above; the cache went from zero to two verified
chunks, the operation identity matched the finished inventory, and live HEAD,
the journal and server SQLite agreed on `2/17ba30c9-a7e4-4788-96a6-52c57155a865`.
No new work appeared on reopen. Both APKs, app state, AVD, private adb and
reverse mapping were removed. Mac port `55714`, Linux port `34589` and the
isolated fixture were cleaned up. Sanitized logs:
`.cache/mobile-platform/android-hydration-{build,run}.log`.

The independent rebuild and run passed the same seven phases on
`NanosyncUnicode_YvmXDkj4` (`emulator-5558`, private ADB `15057`, SDK 37
arm64-v8a). PIDs 3713, 4032, 4089 and 4181 published, evicted, hydrated from
zero to two cached chunks, and reopened unchanged. The reverse mapping,
packages, app state, AVD, server fixture and scratch were removed. Mac port
`56083` and Linux port `38081` were verified closed. The independent Linux
workspace check, replica lint, and 114 native protocol/HTTP/sync/replica tests
passed, including the rename recovery regression. Logs:
`.cache/mobile-platform/android-hydration-{independent,linux-review}.log`.
The original hard-link path also passed a fresh iOS 27.2 simulator run
(`880BB72B-B75B-4AA3-AED7-E91853F473DC`): all seven onboarding, publish,
eviction, hydration and reopen phases passed, and the simulator, server and
ports 56585/45993 were cleaned up. Log:
`.cache/mobile-platform/ios-hardlink-hydration-review.log`.

Native host regressions reopened the journal before and after the rename,
refused occupied and replaced destinations with identical bytes, and retained
state on an aborted identity transaction. These are deterministic boundary
simulations, not guest kills or power-loss tests. The guest phases used fresh
processes, but neither rename boundary was interrupted on the AVD.

## Historical blocker using the original hard-link path (`cfbff9c`)

The original `--hydrate` diagnostic inserted shared eviction and cold download
before reopen. On that build the hard link was refused. No fallback install or
policy adjustment was made in these diagnostic runs.

Earlier iterations cleaned up after an unexplained exit before the first
marker and after a reused two-replica phase guard rejected the single-replica
download. The opt-in guard was corrected before the runs below. Logs:
`.cache/mobile-platform/android-onboarding-{first,second}-attempt.log`.

- Unmodified APKs on `NanosyncUnicode_7Vinoi0b`, `emulator-5564`, port
  `15068`, reached publish (guest PID `3806`) and shared eviction (PID `4035`).
  The host verified the file absent, inventory evicted, and zero cached chunk
  rows. Download then exited nonzero (`FAIL check=blood-1013`). The reused
  oracle maps `std.os.Errno { code }` to `1000 + code`, so this is `EACCES`.
- To localize it, a scratch-only copy of `workspace/replica/install.c`
  changed only the failure return immediately after the descriptor-relative
  `linkat(source_dir, source, destination_dir, destination, 0)` from `errno`
  to `10000 + errno`. The syscall, its flags, success path and installed
  application UID were unchanged. Rebuilt the same Blood cdylib and APKs
  (commands below) and ran the same all-seven-phase driver from a fresh AVD
  and real fixture. `NanosyncUnicode_ebD48bFV` again published and evicted,
  then reported `FAIL check=blood-11013`, specifically identifying `linkat`
  returning errno 13 inside the app-private replica. This does not identify
  the exact kernel policy rule. The diagnostic modified no repository files.
- Neither run reached successful download, the two-chunk postcondition or
  the post-hydration unchanged reopen. They did not continue past the refused
  install, change Android policy, use a privileged UID, or swap in copy or
  rename operations. The unmodified run closed Mac/Linux ports `53680`/`51831`
  and removed `/tmp/nanosync-android-sync.Qp1C2ujj`; the tagged run closed
  `54277`/`47531` and removed `/tmp/nanosync-android-sync.NCmAnVqO`. Both removed
  reverse mappings, test packages, the owned AVD and private adb sockets.
  Logs: `.cache/mobile-platform/android-onboarding-hydrate-run.log` and
  `.cache/mobile-platform/android-onboarding-link-diagnostic-{build,run}.log`.

After making the scratch-only errno edit, the tagged build used the same
private HOME, Android and Gradle paths as `build.sh`:

```bash
(cd "$out/workspace" && blood --db "$out/db" build nanosync_android_live_sync \
  --target aarch64-linux-android --emit cdylib --rt-prefix nanosync_android_transport_blood \
  --emit-header "$out/proof_internal.h" -o "$out/project/src/debug/jniLibs/arm64-v8a/liblive.so")
"$gradle" -p "$out/project" --offline --no-daemon -Pandroid.useAndroidX=true \
  -Pandroid.builder.sdkDownload=false assembleDebug assembleDebugAndroidTest
# Copy the rebuilt APKs under $out/diagnostic/{app,test}.apk and use that directory
# with the driver and --hydrate (the original diagnostic driver ran all seven by default).
```

## Independent verification

An independent rebuild and run on `emulator-5558` (private ADB `15057`)
passed native enrollment, wrong-key refusal, native recovery, KeyStore-backed
publication, and a fresh unchanged pass. The final process-reap harness was
also verified on a new AVD `NanosyncUnicode_7oFdNAzS`: PIDs 2671, 3301, 3511,
3845 and 4119 used one exact UUID/session and matched the live sequence-2
revision, ordered chunks, and fixture bytes. The reverse mapping, app state,
AVD, local scratch and remote fixture were removed. Ports 55261 (Mac) and
34235 (Linux) were checked closed. Logs:
`.cache/mobile-platform/android-onboarding-{final-review,reap-review}.log`.

A separate independent run of the unmodified hydration scenario reached
publication and eviction, then reproduced `FAIL check=blood-1013` at download
on `NanosyncUnicode_KkMatt4q`. Its reverse, app state, AVD and fixture were
removed and ports 53817 (Mac) and 33495 (Linux) closed. Log:
`.cache/mobile-platform/android-onboarding-independent.log`.

## Regression checks

- `bash blood-client/mobile/android/build.sh --enrollment --offline` and
  `bash blood-client/mobile/android/accept.sh --enrollment "$APK" 5570 15073`
  passed on the freshly built `discovery-build.KMvF81eR` APKs. The lost first
  reply, secure write failure, exact same-session replay without password and
  corrupt record refusal passed (guest PIDs 2436 and 2724); both apps and the
  private emulator/adb home were removed. Sanitized logs:
  `.cache/mobile-platform/android-onboarding-enrollment-{build,run}.log` and
  `.cache/mobile-android/accept.LCnq2xQR/cleanup.log`.
- The default `live-sync/build.sh` invocation with the same archives and Gradle
  cache but without `--onboarding` passed and had no onboarding ABI or JNI
  exports. The final default C worker also recompiled with the existing
  `aarch64-linux-android28-clang -shared -fPIC -Wall -Wextra -Werror` and
  no-undefined/16 KiB linker flags against that default build. The two-replica
  scenario was not rerun. Log: `.cache/mobile-platform/android-onboarding-base-build.log`.
- Shell syntax, ShellCheck 0.11.0 `-x`, Python AST, `git diff --check`, and the
  Codehygiene 0.5.0 check of the new Python driver passed. The existing C worker's
  advisory check still flags dense JNI signatures/call sites and ABI names.
  An initial fresh-reopen run exposed `am force-stop` returning before the
  PID disappeared. The runner now waits on actual process absence; a mocked
  shell check confirmed only a positive process match retries and an adb
  error fails immediately. No timing assertion or fixed launch delay is used.
  Log for the pre-fix refusal: `.cache/mobile-platform/android-onboarding-reap-attempt.log`.

No physical device, power-loss recovery, production TLS, external directories,
background scheduling, legacy migration, signing/distribution, or UI was tested.

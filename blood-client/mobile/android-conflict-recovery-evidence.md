# Opt-in Android live conflict and interrupted publication proof

This extends the [Android live replica proof](android-live-sync-evidence.md)
with the same Blood scenario as the [iOS proof](ios-conflict-recovery-evidence.md).
The Android build substitutes only platform provider, namespace and ABI names
in its scratch copy. Both replicas use the installed app's private sandbox,
exclusive worker lock, checked root/journal identities, one-shot credential
input and real `nanosync_replica.sync_replica`. No production paths changed.

## Reproduce

From the repository root on Apple Silicon, with Blood 0.0.23, the pinned
Android tools and API 37 Google APIs arm64 image, the existing offline Gradle
cache, the same hash-verified libunistring and SQLite sources as the original
proof, and `server`/`nanosync` built from `52c2bc3` on `minibox-one`:

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
out=$(mktemp -d /private/tmp/android-conflict-review.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
folder=blood-client/mobile/android/live-sync
bash "$folder/build.sh" "$out" "${LIBUNISTRING_ARCHIVE:?}" "${SQLITE_ARCHIVE:?}" \
  "${GRADLE_USER_HOME:-$HOME/.gradle}/caches"
python3 -B "$folder/accept.py" "$out" "${ANDROID_LIVE_TOOLS:?}" 5560 15059 --conflict-recovery
```

The build passed scratch check/lint and produced four AArch64 JNI/Blood
libraries packaged in the disposable debug APKs. The build minimum was API
28; the guest was arm64-v8a SDK 37, not physical hardware. SDK libc/libdl and
the sibling proof libraries satisfy the dynamic dependencies; SQLite and
libunistring are linked into the proof. No production signing or app changes.

## Independent live result

`NanosyncUnicode_jxKNQN6M`, `emulator-5560`, private ADB `15059`, used the
strict IPv4 Mac/Linux loopback forward and one scoped `adb reverse --no-rebind`.
The runner verified non-loopback IPv4/IPv6 was blocked and released each phase
only after the previous app had stopped and the host checks finished.

- PIDs `2504`, `3135` and `3624` published the original 4,206,649-byte fixture,
  filled the empty reader, and reopened both journals unchanged at sequence 2.
- After two overlapping four-byte edits, PID `4032` stopped at the proof-only
  typed advance checkpoint, after freezing the proposal and uploading objects
  but before sending the advance. Instrumentation reported a crashed process;
  the PID was absent. A private snapshot including the WAL was opened read-only
  to verify the prepared record. The real server still had sequence 2 and had
  no proposed revision, but returned all three exact referenced frames (two new).
- PID `4123` replayed the byte-identical saved request, SHA-256
  `bcf38218a27f85c61dbdaefd8d1362db4ae3d176fa0b0bdb80c022fe492e5275`.
  The server accepted it once at `3/ddc9a878-bdeb-43b3-a971-d70def61769e`.
- PIDs `4212` and `4306` reconciled one preserve-both conflict and converged
  at `4/06eb4381-f742-8003-b228-80c2e91f77a9`. Both roots had exactly the two
  expected files, with writer SHA-256 `56b13d133fd53e6b4385945f501db403326580a6b6f72b8c589888c0fc90c37d`
  and reader SHA-256 `c69d313496b70a1137a8e8fbd623e363281962d82582a9dff4a376d0c48c21cc`.
  Fresh PID `4422` returned `Unchanged` for both replicas with one conflict
  lineage, no pending work and no duplicate operation or transfer records.

The driver removed the reverse mapping, both installed packages and app state,
private snapshots/advance records, the AVD, isolated ADB, and local scratch.
Mac port `50861` and Linux port `55295` were closed. Server PID `851537` exited 0,
released its lease, and `/tmp/nanosync-android-sync.fJrO6Ygs` was removed. Log:
`.cache/mobile-platform/android-conflict-independent.log`. A separate run
without `--conflict-recovery` passed the original three phases on
`NanosyncUnicode_gOAVnw1l` and cleaned up (`.cache/mobile-platform/android-conflict-recovery-default.log`).
The iOS conflict and replay proof also passed with the shared verifier's new optional arguments
left at their defaults (`.cache/mobile-platform/ios-replay-oracle-parity.log`).

This is a **pre-send process interruption**, not recovery after a lost server
response, a device power loss, or interruption at an arbitrary apply step.
It does not verify external folders, app-driven enrollment or persistent
Keystore storage, physical devices, production TLS, or distribution of the
statically linked Unicode library.

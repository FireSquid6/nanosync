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

The original run above is a **pre-send process interruption**, not recovery
from a device power loss or interruption at an arbitrary apply step.
It does not verify external folders, app-driven enrollment or persistent
Keystore storage, physical devices, production TLS, or distribution of the
statically linked Unicode library.

## Post-accept interruption (baseline `9f07d5a`)

Build as above, with the Linux tools built from `9f07d5a`, and run:

```bash
python3 -B "$folder/accept.py" "$out" "${ANDROID_LIVE_TOOLS:?}" 5562 15069 --post-accept
```

The shared scenario accepts only the typed first-acceptance response for the
expected sequence-3 revision. Android's native HTTP provider has received the
reply when the proof parks before delivery to the replica engine. The host
uses a private read-only snapshot to compare the exact accepted server revision
with the local prepared proposal while all local heads are still at sequence 2.
It checks the held PID belongs to the disposable app and uses Android Activity
Manager's `am force-stop` on that test package. It waits for the process and
package to disappear before copying the second snapshot. No signal from
`run-as`, elevated permissions, or change to SELinux was used in the verified
route. The original pre-send mode remains separate.

In the first complete post-accept run, `NanosyncUnicode_H8L6myCb` (API 37,
arm64-v8a, `emulator-5562`, private ADB 15069), PID 4068 was held and stopped.
Fresh PID 4201 replayed digest
`4bc300b798e2bd98ba0a2b892134c874ef52cc797f15d9bf282c67465d7f32b1`,
retaining `3/ddc9a878-bdeb-43b3-a971-d70def61769e`. Both replicas converged
at `4/c791f82a-19c9-8be4-b914-db9f5cfa3199` with one preserve-both conflict,
clean journals and no duplicate records on unchanged reopen. The runner
removed its reverse, app data, AVD, snapshots and Linux fixture, and closed
ports 49872/60675. Log: `.cache/mobile-platform/android-postaccept-independent.log`.

With the final harness, both modes passed after a fresh rebuild. Post-accept
`NanosyncUnicode_CCXgvsjp` held PID 4086; fresh PID 4254 replayed digest
`fe952c2124a9d718256760dbdea770fae989ba08ee9ba46bb579b9f265a9394a` and
converged at `4/e247e610-852a-863f-a71e-52fefb05d749`. Pre-send
`NanosyncUnicode_y4Ez7ABN` reproduced the unchanged live base while stopped,
exact replay, and clean convergence. The final harness waits for observable
process exit because an earlier pre-send regression encountered the old
immediate process check before the OS reaped the app. Both final runs removed
all disposable state and closed Mac/Linux port pairs `50612/34153` and
`51145/56191`. Logs: `.cache/mobile-platform/android-post-accept-final.log` and
`.cache/mobile-platform/android-conflict-recovery-final.log`. Blood check/lint,
AArch64 JNI/APK assembly, Bash syntax, ShellCheck, Python AST and diff checks
passed.

This is post-accept recovery with native reply delivery interrupted **inside
the app**, not a response lost on the wire, a power-loss test, or a physical
Android run.

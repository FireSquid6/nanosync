# Read-only local status in the opt-in Android sync host

The opt-in `org.nanosync.blood.bridgesync.android` app exposes a normal Android
launcher entry that opens its read-only overview. Tap **Sync status** there, or
on the existing bridge's successful publication screen. **Back** returns to
whichever overview opened it. The launcher starts no fixture worker; the
separate Activity that runs the fixture remains non-exported. The standalone
preview remains unbound and reports no local sync result.

The original journal-read proof below started at `ef9e6ed`. It tested status
through an instrumentation-only entry; the launcher follow-up verifies the
user-facing route using the same journal and reader.

On tap, the Activity calls the native reader off the UI thread. The reader
holds the existing app-home ownership lease, reads the one `onboarding`
binding, verifies the slot, root and journal directory identities, and checks
the stored vault and device against the binding. The scratch SQLite shim opens
with `READONLY | NOFOLLOW | URI`. The immutable URI is used only while the
lease is held, with a private single-link DB, no rollback journal, and no
nonempty WAL. Existing WAL/SHM sidecars must also be private regular single-link
files. The reader rechecks the namespace before returning; it never creates,
checkpoints, migrates, or changes the DB or its sidecars. Missing, unsafe or
unreadable data yields no local result. Only the three bounded aggregate values
from `read_status_summary` (or no result) cross the bridge, with no identifier,
path, raw error, effect, or persisted frame. The shared view says **Last
successful sync: Not recorded.**

## Reproduce

Run on Apple Silicon with the realized pinned SDK, Blood `0.0.23` (`d1b78d0b`,
store `ce5d0f30`), pinned Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`,
Gradle `9.8.2`, and offline Gradle cache. Provide pinned source archives and the
Linux fixture binaries built from the same baseline. The proof uses the existing
strict SSH config and one disposable API 37 arm64 AVD. No SDK, license, account,
or signing configuration changes are needed.

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
android=blood-client/mobile/android
out=$(mktemp -d /private/tmp/android-status.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
mkdir -p .cache/mobile-platform
bash "$android/live-sync/build.sh" "$out" "$LIBUNISTRING_ARCHIVE" \
  "$SQLITE_ARCHIVE" "$HOME/.gradle/caches" --bridge-sync
python3 -B "$android/onboarding-sync/accept.py" "$out" "$ANDROID_LIVE_TOOLS" 5568 15072 \
  --bridge-status .cache/mobile-platform/android-status-published.png
```

Choose unused emulator/adb ports and an unused capture filename. The PNG is the
existing normal publication frame, not a status screenshot. The instrumented
status test verifies rendered text through accessibility and injects actual
screen taps for **Sync status** and **Back**. It checks three accepted JNI
packets per route, distinct guest PIDs, and unchanged Android UID receive and
transmit byte counters. The fresh empty process runs before any adb reverse.
The offline populated process runs only after the existing publication oracle
passes, the SSH forward and server close, and the owned reverse is removed.
The verifier compares the private binding and owned replica namespace, file
metadata (excluding access time), and file digests around this read, without
opening guest SQLite or reading the secure store.

| Input | SHA-256 |
|---|---|
| libunistring 1.4.2 | `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8` |
| SQLite 3.53.3 | `bb80bf8a3bffc19241ce8aba5a4bc74e9c3980013cb0b5f0f0976a99516942af` |
| Linux `server` | `b83537e3372f13b278669149daaa421553fb0d4ff3ef8aaa4822f5e62946d382` |
| Linux `nanosync` | `2f8dc8bf6376ae1b6abe9df71eb9a60afc2bc44dfc245099c3fafacab69f4665` |

## Build and regression checks

- Scratch bridge reducer: 2 tests passed. Bridge and worker Blood check/lint,
  cross-build, offline Gradle build, signatures, and AArch64 APK/manifest checks
  passed. The new status exports are present only in `--bridge-sync`; the
  standalone `--onboarding` build passed and has neither status export.
- In the pinned local Nix shell, both replica status summary tests and all nine
  shared mobile tests on each of the VM and native engines passed. The shared
  mobile check and lint passed, including the honest empty preview assertions.
- Scoped Bash syntax, ShellCheck on the two top-level live-sync scripts and
  their sourced helpers, Python AST, patch dry-run and `git diff --check` passed.

| APK from the verified bridge build | SHA-256 |
|---|---|
| App | `ee4d98459c82aaa93410b46e1f800ce18c9109a9520d8380f6fdf59bc438fc33` |
| Instrumentation | `b47e3373f4ad89585be17cf174db3fad5f5f702e4a47d3206aa00b1747cd3e6a` |

## Installed results

Owned `NanosyncUnicode_W1hZyWpj` (`emulator-5568`, private adb `15072`) passed:

| Fresh status-only launch | Guest PID | Visible status |
|---|---:|---|
| Before enrollment or reverse setup | 2496 | No local sync result available. |
| Same installation after verified publication and fixture shutdown | 4377 | Locally applied revision: 2. |

Both launches displayed **Last successful sync: Not recorded.**, returned to
the status-only overview on **Back**, and had zero UID traffic delta. The four
unchanged bridge phases used distinct processes. The oracle verified one Android
session and one publication, matching live/accepted/applied sequence `2`, the
exact references, all 4,206,649 payload bytes, and a clean journal. The fresh
empty process created no binding; the populated read left the binding, replica
namespace, journal, and sidecars unchanged.

The SSH forward (`55736`), Linux listener (`52751`) and owned reverse closed
before the populated launch. Acceptance exited zero after uninstalling both
APKs, verifying reverse absence, reaping the owned AVD/adb, and removing the
private snapshots and server fixture. Ignored artifacts are
`.cache/mobile-platform/android-status-final{,-build,-abi,-manifest}.log`,
`android-status-shared.log`, and `android-status-published.png` (same directory).

The standalone `--onboarding` APK also passed the existing `--hydrate`
acceptance run on owned `NanosyncUnicode_i2yzRV3x`: all seven phases through
exact cold download and unchanged reopen, including server and journal
verification. Teardown closed the reverse, Mac forward `56341` and Linux
listener `44673`; the log is `android-status-hydration-regression.log`.
Pending apply/conflict rendering was tested in the shared reducer, not seeded
in the installed app. No physical device or production distribution was tested.

An independent rebuild and acceptance run on `NanosyncUnicode_FgdCBFpi`
(`emulator-5562`, private adb `15069`) repeated the empty and populated taps,
verified one real publication of exactly 4,206,649 bytes, and found no journal,
namespace or UID traffic change during the offline read. The test closed the
Mac/Linux ports `55683/46827` and removed the reverse before the populated
launch. Both apps, the emulator, and the disposable Linux fixture were removed.
Artifacts: `.cache/mobile-platform/android-status-review{,-build}.log` and
`android-status-review.png` (publication frame).

## Normal launcher and publication navigation

The same build and `--bridge-status` command were rerun with source based on
`41b0b06`, using Linux tools from that commit and a fresh AArch64 build. APK
manifest checks verified one exported `MAIN`/`LAUNCHER` status Activity and a
separate non-exported fixture Activity. The driver resolves the app's normal
launch intent and starts that component; it does not arm or initialize the
status screen through test-only code. Android ran `StatusActivity.onCreate`
to show the overview, just as it does when opening the installed app.

On owned `NanosyncUnicode_yau5ZNlo` (`emulator-5562`, private adb `15069`),
PID 2663 opened from that launcher and tapped into the empty status and Back.
The ordinary bridge publication screen (PID 4158) visibly offered **Sync
status** after the existing exact 4,206,649-byte publication. After shutdown
of the fixture and reverse, PID 4300 used the same launcher to tap into
**Locally applied revision: 2**, checked **Not recorded**, and tapped Back.
Both reads had zero UID network traffic delta and the offline populated read
left the replica namespace, SQLite journal and sidecars unchanged. The driver
removed both packages, the guest, private snapshots and server fixture; ports
`56731/45403` and the guest control ports closed. Logs and the publication
frame showing the new button are in
`.cache/mobile-platform/android-status-launcher{,-build}.log` and
`.cache/mobile-platform/android-status-launcher.png`.

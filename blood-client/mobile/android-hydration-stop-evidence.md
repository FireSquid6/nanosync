# Draft: Android hydration interruption at `RENAME_NOREPLACE`

**Verification status:** This is the test design and reproduction recipe, not
passing runtime evidence. The normal cold hydration run reached unchanged
reopen; the interrupted runs were not verified. The integration rebuild
passed for both `--hydration-stop` and `--bridge-sync` on arm64. Do not use
this file to close an interruption, power-loss, or physical-device gate.

Baseline: pushed `8997d72`. This opt-in proof reuses the [disposable `--hydrate`
fixture and Android rename path](android-onboarding-sync-evidence.md) and the
[Activity Manager stop protocol](android-conflict-recovery-evidence.md). It does
not modify the shared engine or the production build.

`--hydration-stop` builds a scratch-only native adapter around the original
Android installer. The worker arms it only for the designated download pass.
It matches the exact operation's staged basename, the final fixture basename,
no-exchange mode, and both descriptors' worktree identity. Eviction's capability
probe, cache/stage creation, and unrelated renames do not park. The before case
parks without calling the rename; the after case parks only on success from
the original `SYS_renameat2(..., RENAME_NOREPLACE)` path, before returning to
engine directory sync and journal completion.

The host checks the app PID's exact package and takes private read-only
snapshots before issuing `am force-stop` and again after the package and PID
are absent. The snapshots read the fixture, chunk files, and SQLite plus WAL
(if present) via the app UID, and open only the host copy of SQLite in read-only
mode. They do not read Keystore records, bearer tokens, master keys or recovery
material. The native marker records birth time at the boundary; guest `stat`
records device/inode, UID, mode and link count, and recovery rechecks birth time
in the unchanged engine. SELinux stays enforcing.

Each stop uses a separate fresh AVD and live vault. The target is absent at
cold eviction. The before snapshot must contain only the exact single-link
stage, and the after snapshot only the final name with that journaled inode;
there is no overwrite in either fixture. This does not exercise a collision
with a concurrently introduced destination. At both boundaries the inventory
is still evicted; accepted/applied are at the one publication, and observed is
still at genesis. The journal contains the exact pending `rename-v1` intent and
running download with its stage device, inode and birth time. The private chunk
files must match the two ordered slices of the original bytes.

A fresh process borrows the same approved identity's Keystore-backed session
and key and invokes shared `recover_hydration`, without re-arming or starting a
new download. The oracle checks that this completes only the recorded operation,
installs the same inode and exact bytes, and does not publish. A further fresh
process must report `Unchanged`, converge the observed head, and leave no new
operation or transfer records.

## Reproduce

Use the previously realized SDK/NDK/JDK, offline Gradle cache, hash-pinned sources
from the onboarding proof, and the private Linux binaries built at `8997d72`.
Reuse the authorized strict host-key-checked IPv4 loopback SSH forward and scoped
`adb reverse --no-rebind`. The existing owned AVD runner checks the loopback-only
sandbox and denies non-loopback IPv4 and IPv6 egress.

```bash
set -euo pipefail
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
proof=$(mktemp -d /private/tmp/android-hydration-stop.XXXXXXXX)
control=$(mktemp -d /private/tmp/android-hydration-control.XXXXXXXX)
trap 'rm -rf -- "$proof" "$control"' EXIT
android=blood-client/mobile/android
cache="${GRADLE_USER_HOME:-$HOME/.gradle}/caches"
bash "$android/live-sync/build.sh" "$proof" "$LIBUNISTRING_ARCHIVE" "$SQLITE_ARCHIVE" "$cache" --hydration-stop
for boundary in before after; do
  python3 -B "$android/onboarding-sync/accept.py" "$proof" "$ANDROID_LIVE_TOOLS" 5566 15075 \
    --hydrate --rename-stop "$boundary"
done
bash "$android/live-sync/build.sh" "$control" "$LIBUNISTRING_ARCHIVE" "$SQLITE_ARCHIVE" "$cache" --onboarding
python3 -B "$android/onboarding-sync/accept.py" "$control" "$ANDROID_LIVE_TOOLS" 5564 15068
python3 -B "$android/onboarding-sync/accept.py" "$control" "$ANDROID_LIVE_TOOLS" 5564 15068 --hydrate
```

This is an app-process interruption on an owned Android emulator. It is not an
on-wire, device power-loss, physical-device, or production behavior claim.

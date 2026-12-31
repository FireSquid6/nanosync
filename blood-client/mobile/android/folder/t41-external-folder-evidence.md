# t41 — Android external folder feasibility: durable identity blocked

Baseline: pushed `3048c78`. Apple Silicon macOS 27.2.1 (`26B131`), emulator
37.2.13, fresh Google APIs API 37 `arm64-v8a` AVD. The standalone probe had only
`MANAGE_EXTERNAL_STORAGE`, no network permission, and no integration with the
preview, bridge, shared scan or live routes. The existing isolated AVD runner
blocked non-loopback egress from boot, disabled Wi-Fi and mobile data before
install, and used a private ADB server and Android home. No personal device or
shared/default AVD was used.

## Observed

1. With All Files Access **off**, the real `ACTION_OPEN_DOCUMENT_TREE` flow
   opened the primary volume. Its root showed **Can’t use this folder**. In
   **Documents → Disposable-t41**, **Use this folder → Allow** returned a
   `RESULT_OK` primary tree and a read grant. The probe read the six-byte marker
   through a child document URI. It did not persist the URI grant. A direct-path
   request independently returned `refused (All Files off)` before native open.
2. The probe launched the app-specific **All files access** page. A guest UI
   tap switched **Allow access to manage all files** on. Back in the probe,
   `Environment.isExternalStorageManager()` reported `true`. The JNI code
   opened the canonical platform primary-storage anchor, walked the selected
   relative components with `openat(O_RDONLY | O_DIRECTORY | O_NOFOLLOW |
   O_CLOEXEC)`, and read and verified the marker with a read-only no-follow
   descriptor. The app's selector rejected a non-primary provider or volume,
   an empty or unsafe relative path, and a top-level `Android` component; this
   run exercised the valid selection and the picker's disabled volume-root
   selection, not an exhaustive invalid-input or symlink matrix.
3. For the held root, `statx(fd, "", AT_EMPTY_PATH, ...)` succeeded, as did
   `statx(parent, leaf, AT_SYMLINK_NOFOLLOW, ...)` and a second descriptor-relative
   `openat` followed by `statx(again, "", AT_EMPTY_PATH, ...)`. All three
   reported a directory and agreed on device, inode and owner. **None returned
   usable birth time**: the probe required `STATX_BTIME` in the returned mask,
   positive seconds and valid nanoseconds. It reported `birth unavailable on
   both stat routes`; this probe did not distinguish an absent mask bit from an
   unusable value. A matching tuple while the inode is held is not a durable
   identity across restart or inode reuse.
4. For the second native attempt, the guest harness moved the first fixture
   aside and created a different directory at the same location with an
   identical marker. The harness checked distinct inodes and exact matching
   bytes. The probe repeated the same read-only open and identity checks and
   refused for the same missing-birth condition. No authority had been issued
   for the original, so this is not evidence of rejecting a previously bound
   handle. The harness verified both directories still contained only the
   unchanged marker. Fixture creation, replacement and deletion were done by
   the harness, not the probe.
5. A second tap on the real Settings switch turned the grant **off**. Settings
   showed the unchecked switch, and the app relaunched (PID `2385` → `5135`),
   reporting `All Files: false`. Selecting the replacement via the real picker
   again read the marker via URI, but direct access explicitly refused at the
   All Files gate. This tests the app's gate, not an attempted kernel open with
   the gate bypassed. No appops mutation or substitute picker result was used.

The external proof stops here. There is no UUID enrollment, persisted external
state, shared scan, replacement-specific stale-handle claim, or fallback to
SAF, mirroring, or weaker identity. No path or URI was emitted by the app as
status or evidence. The result applies to this image and storage path, not to
all Android devices or filesystems.

## Reproduce on the same checkout

Exact probe sources (no APK, signing key, screenshot or guest state) are in
ignored `.cache/mobile-platform/android-folder-t41-probe/` for independent
rerun. The manifest requests All Files Access, the activity reports only
fixed labels, and the JNI probe is compiled against the pinned NDK. Start from
the repo root. In terminal A, use a fresh scratch directory and print it for
terminal B. The foreground runner owns the emulator; Ctrl-C terminates it on
failure. Never remove scratch until the runner exits.

```bash
set -euo pipefail
umask 077
scratch=$(mktemp -d /private/tmp/nanosync-t41-android.XXXXXXXX)
trap 'rm -rf -- "$scratch"' EXIT
cp .cache/mobile-platform/android-folder-t41-probe/{AndroidManifest.xml,Probe.java,probe.c,run.sh,guest.sh,ui.py} "$scratch/"
printf 'Set scratch in terminal B to %s\n' "$scratch"
bash "$scratch/run.sh" > "$scratch/run.log" 2>&1 || { tail -30 "$scratch/run.log" >&2; exit 1; }
grep '^CLEANUP' "$scratch/run.log"
```

In terminal B, set `scratch` as printed and wait for `ready`. `guest.sh`
verifies the owned AVD name and targets only its private ADB server on 15083
and serial `emulator-5576`. `ui.py` reads the guest accessibility hierarchy and
sends a tap at the matching control, not a fabricated activity result. A bare
`ui` shows the current labels and switch state. The 320×640 guest had the top
of the Settings button under the app bar; `(160, 87)` taps its visible bottom.

```bash
ui() { python3 "$scratch/ui.py" "$@"; }
guest() { bash "$scratch/guest.sh" "$@"; }
ui 'Choose test folder'; ui Documents; ui Disposable-t41
ui 'USE THIS FOLDER'; ui ALLOW; ui 'Inspect direct path'; ui
guest shell -T input tap 160 87; ui; ui SWITCH; ui
guest shell -T input keyevent KEYCODE_BACK
ui 'Inspect direct path'; ui

guest shell -T 'set -e; root=/sdcard/Documents/Disposable-t41;
  test "$(ls -A "$root")" = marker.txt; test "$(wc -c < "$root/marker.txt")" -eq 6;
  mv "$root" "$root-old"; mkdir "$root"; cp "$root-old/marker.txt" "$root/marker.txt";
  cmp -s "$root-old/marker.txt" "$root/marker.txt";
  test "$(stat -c %i "$root")" != "$(stat -c %i "$root-old")"'
ui 'Inspect direct path'; ui

guest shell -T input tap 160 87; ui; ui SWITCH; ui
guest shell -T input keyevent KEYCODE_BACK
ui 'Choose test folder' # returns to the last folder on this image
ui 'USE THIS FOLDER'; ui ALLOW; ui 'Inspect direct path'; ui
guest shell -T 'set -e; root=/sdcard/Documents/Disposable-t41;
  cmp -s "$root-old/marker.txt" "$root/marker.txt";
  test "$(ls -A "$root")" = marker.txt; test "$(ls -A "$root-old")" = marker.txt;
  rm -f /data/local/tmp/t41-window.xml'
touch "$scratch/finish"
```

## Regression and cleanup

Unchanged private [`build.sh`](build.sh) and [`accept.sh`](accept.sh) passed
with the parent-verified local libunistring archive on a separate owned AVD
(console 5578, ADB 15084). Registration PID `2576` and reopen PID `2821`
returned the exact scan and all existing private-root rejection checks, including
replacement, links, and trap FD cleanup. These were not external scan results.
See [app-private reproduction](../../android-folder-evidence.md).

Both runners returned status 0, uninstalled their packages and removed their
private AVDs, app data, and ADB control sockets. The external runner removed the
fixture and the replacement. Build/APK/log/screenshot scratch and local debug
keys were removed; only the requested ignored probe sources were exported.
An independent rebuild on `NanosyncUnicode_SqmIP69K` reproduced the picker
read, Settings grant and revocation, the missing-birth refusal for both distinct
roots, and the unchanged marker checks. The package, app data, fixture, AVD,
control sockets and build scratch were removed, ports 5576/5577/15083 were
closed, and the parent removed its archive. The ignored log is
`.cache/mobile-platform/android-external-folder-independent.log`. Default
preview and live routes were not changed or rerun.

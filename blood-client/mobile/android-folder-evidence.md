# Opt-in Android app-private replica scan

The disposable `org.nanosync.blood.folder.android` APK and its instrumentation
exercise the normal app UID/sandbox, not `adb shell` filesystem access or the
legacy app. There are no activities, services, providers, receivers, storage or
network permissions, or production routes. The proof exposes no folder API.
Only a phase (`register` or `reopen`) is passed to instrumentation; the report
contains check labels and PIDs, not root paths, entry names or opaque handles.

## Boundary

- The host opens the platform-provided internal no-backup directory, then uses
  `mkdirat`/`openat` for a private mode-0700 proof directory and one fixed root
  below it. Registration does not adopt or overwrite a preexisting root. No
  caller chooses a pathname. The platform app-data ancestry is trusted; the
  app-owned components and records are opened without following links.
- A native-issued 32-byte random handle, root owner/device/inode/birth time, and
  a separate consumer binding containing only the handle, live in private
  mode-0600 records outside the scan root. Records use exclusive creation, exact
  bounded reads, type/owner/mode/link-count checks and file + directory sync.
  This is not a multi-file crash transaction: interrupted enrollment can leave
  a slot unavailable, and the proof never silently adopts, overwrites or repairs
  it. The app disables backup and does not serialize an absolute path.
- The host leases a read-only directory descriptor and lends Blood a separate
  read-only invocation FD with its own cursor. Descriptor-relative `statx`
  requires a usable `STATX_BTIME` and the original owner/device/inode/birth
  tuple. Unlike ctime, birth time remains stable across normal edits. An inode
  number being reused after deletion is not enough to reauthorize a replacement:
  its birth timestamp must also match. Holding the lease pins the inode during
  the call. Across processes this depends on the filesystem supplying a distinct
  birth timestamp for a recycled inode; missing birth time fails closed. This is
  not a defense against privileged filesystem manipulation or adversarial
  same-UID code. At return the host reopens the fixed leaf
  from the held parent and checks identity and the root's mtime/ctime again.
  This is not a namespace lock or atomic snapshot; restoring the same object can
  make the handle usable again.
- Blood receives only the borrowed descriptor and a test checkpoint. It calls
  the unchanged shared `scan_tree_at`, `open_scanned_file_at` and `scan_file`
  with the existing statically linked libunistring adapter and Android JCA
  provider. The proof verifies the exact three inventory entries, the 21-byte
  fixture's SHA-256, non-executable flag, one exact chunk ID/length and decrypted
  bytes, then checks the file stamp by reopening it. No replica writes, journal,
  object publication, or production engine integration. The JNI host checks the
  trap result, ends the JCA scope, and closes the invocation FD itself. A
  deliberate bounds trap tests this before any child FD is opened; it does not
  certify Blood's internal resource unwinding at arbitrary trap sites.

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), pinned Blood Mobile runtime in `mobile/flake.lock`, NDK
`28.2.13676358`, Gradle `9.8.2`, Build Tools `36.0.0`, JDK 21. The build reuses
an offline Gradle cache and the existing local libunistring 1.4.2 archive with
flat pin `sha256-6CZksXAGTmIzGWISayWdRS1Tsie7SpOrIAQNhG/sAdg=`. The scripts do
not fetch it or provision/modify the installed toolchain. From the repo root:

```bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
archive=${LIBUNISTRING_ARCHIVE:?provide the local pinned libunistring archive}
scratch=$(mktemp -d /private/tmp/nanosync-folder-android.XXXXXXXX)
trap 'rm -rf -- "$scratch"; test ! -e "$scratch"' EXIT
mkdir "$scratch/gradle"
cp -cR "${GRADLE_USER_HOME:-$HOME/.gradle}/caches" "$scratch/gradle/"
folder=blood-client/mobile/android/folder
for script in "$folder/"*.sh; do bash -n "$script"; done
(cd "$folder" && shellcheck -x -S warning build.sh accept.sh)
(cd blood-client && blood --db "$scratch/workspace-db" check &&
    nix develop --offline path:. --no-write-lock-file --command \
        blood --db "$scratch/host-replica-db" test replica/tree_scan_tests.blood \
            --engine native -k 'descriptor tree scan')
bash "$folder/build.sh" "$scratch" "$archive" | tee "$scratch/build.stdout"
apks=$(awk '/^Verified folder APK directory: / { sub(/^Verified folder APK directory: /, ""); print }' "$scratch/build.stdout")
TMPDIR="$scratch" bash "$folder/accept.sh" "$apks" 5576 15083
for port in 5576 5577 15083; do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN; then exit 1; fi
done
git diff --check
```

`build.sh` checks/lints the scratch Blood package, verifies both APK signatures
and manifests, and writes `abi.log`. `accept.sh` uses the existing owned Unicode
AVD runner: private emulator and ADB homes, loopback listeners, non-loopback
emulator egress blocked from boot, guest Wi-Fi/data disabled before install,
USB/discovery disabled, no forwarding or reverse. It uninstalls both packages
and tears down the owned AVD and ADB. An AVD with personal data is never used.

## Result and cleanup

The full build and isolated acceptance run passed. Both packaged libraries were
ELF64 AArch64 with Android ident notes and `0x4000` load alignment. `libfolder.so`
needs only `libc.so` and `libdl.so`; `libfolder_jni.so` also needs the sibling
`libfolder.so`. Both APK signatures and zero-permission manifests were checked.
Workspace and scratch Blood check, scoped lint, the native host descriptor-tree
regression (1 selected/1 passed), shell syntax, and ShellCheck 0.11.0 passed.

On emulator 37.2.13 the installed instrumentation returned success twice.
The runner force-stopped the target and verified no target process remained
between the two calls; reopen used the private persisted consumer binding.
Sanitized output:

```text
AVD NanosyncUnicode_tdfr14uB: arm64-v8a SDK 37
PASS register pid=2656 checks=preexisting,duplicate,exact-scan,bound
PASS reopen pid=2862 checks=exact-scan,wrong-handle,entry-link,non-nfc,wrong-bytes,missing-root,replaced-root,root-link,trap-fd,restored
CLEANUP: both packages and app state removed
CLEANUP NanosyncUnicode_tdfr14uB: private scratch and control sockets removed (status 0)
```

Loopback ports 5576, 5577, 15083 and observed ancillary ports 62921, 62922 and
62925 were closed afterward. Build scratch, copied cache, logs and the debug
key were removed; the caller-owned source archive was left untouched.

Independent review rebuilt and passed both phases on `NanosyncUnicode_uRenMyCS`:
registration PID 2436 and reopen PID 2686. Workspace check, the selected native
host test, scratch check/lint, and ABI inspection passed. Both APKs and app data
were removed, the private AVD and build scratch were deleted, and all observed
control ports were closed. Sanitized log: `.cache/mobile-platform/android-folder-review.log`.

Minimum APK/NDK **build** target API 28, **runtime** proof is for API 37 only.
Static libunistring linkage is for internal testing only; see the
[Unicode evidence](unicode-provider-evidence.md) for the distribution gate.
The proof does not request or establish All Files Access, SAF, external-storage,
physical-device, OS background, migration, crash recovery or write authority.

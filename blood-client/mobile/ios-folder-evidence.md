# Opt-in iOS Documents authority and shared replica scan

This is a disposable native SwiftUI proof app, `org.nanosync.blood.folderproof`, not a production Blood Mobile route. It uses the app container's fixed `Documents/Nanosync Folder Proof` child and declares `UIFileSharingEnabled` and `LSSupportsOpeningDocumentsInPlace`. It does not select, open, or claim authorization over any external Files folder. No legacy settings, bookmarks, credentials, server, network providers, private replica journal, or production routing are used.

## Authority and lease

- Native registration has no pathname parameter. There is one slot: the OS-provided sandbox home, an exact `Documents` anchor, and one fixed immediate child. Neither ancestors, descendants, duplicate registrations, nor a caller-supplied path can acquire another lease. Registration does not adopt a preexisting unregistered directory. It stages a new directory privately and uses descriptor-relative `RENAME_EXCL` to publish it without replacing anything.
- The single versioned authority record in private Library/Application Support contains only a canonical opaque UUID and the root's device, inode and birth time. A separate private fixture consumer binding persists only that opaque handle for the fresh process. No handle is printed or passed in arguments. No raw root path is serialized, included in the app UI, or passed to Blood. The record is read through a no-follow bounded regular-file check (owner, mode and link count), and published from an exclusive mode-0600 temporary file with file sync, no-replace rename, and directory sync. The folder and record publications are **not** a two-entry crash transaction: interruption can leave an unregistered directory that future registration refuses to adopt. There is no destructive recovery or automatic rebind.
- The synchronous worker opens each anchor component without following symlinks, checks exact `F_GETPATH` bytes, and matches the current root descriptor against the private identity. It retains that descriptor and lends a second, independently opened descriptor for the shared scanner's cursor. Blood wraps it only for the synchronous call and relinquishes the wrapper with `into_raw`; Swift closes both native descriptors even if Blood returns a trap sentinel. Swift checks the generated trap ABI and requires an explicit nonzero success result. It reopens the namespace binding from the sandbox anchors and rechecks identity and root mtime/ctime before returning the scan result.
- Two narrow entry points in `replica/tree_scan.blood` share the existing walker, stamp verification, relative path checks and no-follow file reopen with the original pathname APIs. An inventoried file is read by the existing `scan_file` with the existing iOS CryptoKit and pinned libunistring providers. The file is re-opened and checked after content scanning. No alternative tree walk, hashing/crypto provider, or sync engine is used. The fixture matches the exact paths, file size, SHA-256, executable flag, chunk count, chunk ID and decrypted chunk content before reporting success. It seeds the NFC filename using POSIX UTF-8 bytes, because a Foundation file URL can decompose it; the shared scanner separately rejects a deliberately decomposed filename.
- The lease keeps reads on the authorized directory object, not whatever happens to be named at the old path. It is not a namespace lock, an atomic filesystem snapshot, authorization for async work or write access, or proof that every concurrent change is detected. Restoring the original object to its canonical name can make the handle usable again; substituting a lookalike cannot. Nothing in this slice publishes chunks or performs replica writes. External bookmarks/security scopes, Files picker and editor coordination, migration, crash/power-loss recovery, physical-device/minimum-iOS behavior, background operation and production apply remain separate gates.

## Reproduction

Apple Silicon Darwin, macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), Xcode 27.3 (`27C47`) and iOS simulator runtime 27.2 (`24B8117`). Use the locally supplied libunistring 1.4.2 source archive; the reused Unicode build checks its existing flat pin `sha256-6CZksXAGTmIzGWISayWdRS1Tsie7SpOrIAQNhG/sAdg=`. Neither proof script fetches it. The scratch workspace is opt-in and no tracked workspace or pin changes.

From the checkout root:

```bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
archive=${LIBUNISTRING_ARCHIVE:?provide a local archive matching the pin above}
out=$(mktemp -d /private/tmp/nanosync-folder-proof.XXXXXXXX)
trap 'rm -rf -- "$out"; test ! -e "$out"' EXIT
bash -n blood-client/mobile/ios/folder/{build,accept}.sh
shellcheck blood-client/mobile/ios/folder/{build,accept}.sh
plutil -lint blood-client/mobile/ios/folder/Info.plist
bash blood-client/mobile/ios/folder/build.sh "$out" "$archive"
xcrun nm -gU "$out/NanosyncFolderProof.app/NanosyncFolderProof" | grep -E 'nanosync_ios_folder_scan|nanosync_unicode_name_key'
bash blood-client/mobile/ios/folder/accept.sh "$out"
(cd blood-client
 nix develop --offline path:. --no-write-lock-file --command bash -ec '
   for name in "descriptor tree scan" "tree scan walks" "tree scan rejects non-UTF-8" "inventory files reopen"; do
     blood --db "$1" test replica/tree_scan_tests.blood --engine native -k "$name"
   done
   blood --db "$1" lint replica/tree_scan.blood replica/tree_scan_tests.blood' test "$out/host-db")
git diff --check
```

The four selected host invocations passed (`picked=1 executed=1 passed=1 refused=0` each), as did the two-file lint. The non-UTF-8 test is Linux-only internally and returns immediately on macOS; three other specified host tests exercise behavior. The new regression holds the original descriptor, renames the directory, substitutes another directory at the old name, and proves the shared scan and file opener use the original descriptor or reject the replacement stamp without depending on timing. No whole-workspace test pass is claimed.

The build performed scratch Blood check/lint and built an `ios-sim-arm64` static library. The installed executable is a Mach-O arm64 `IOSSIMULATOR` build, minimum 18.0, SDK 27.3. Libunistring is static; CryptoKit, Foundation, SwiftUI and the system Swift/runtime libraries resolve from the simulator. The generated native-only ABI is `int32_t nanosync_ios_folder_scan(int32_t fd)` with the prefixed `thread_enter`, `last_trap_code` and `thread_leave` calls. Status `4` means the exact fixture passed, `1` is the shared walker's unsafe-entry rejection, and other statuses, including the trap sentinel, cannot be accepted.

## Native sandbox result and cleanup

The final `build.sh` and `accept.sh` run returned 0 on an installed app, not `simctl spawn --standalone`. The disposable iPhone 17 was `D85AA1A9-CA2D-49F0-9A7E-09590A6480EC` in its own private device set. Only the phase flag crossed argv; the new PID reopened the private consumer binding and then used that same opaque UUID without echoing it. Exact result:

```text
PASS register pid=62404 checks=exclusive-create,overlap
SCAN rows=3 paths=[root,docs,docs/Étage.txt] bytes=21 executable=false chunks=1 sha256=da1c79a7d07629ae57dd97b5dfab62b162c57ac147338a5bb27b205b920e7025 object=824e2c4eee04e4ee77686fc05498fed2449dd653d893247df97e45d267bed17d
PASS reopen pid=62463 checks=unknown-handle,containment,entry-symlink,non-NFC,missing-root,replaced-root,root-symlink,noncanonical,restored
SCAN rows=3 paths=[root,docs,docs/Étage.txt] bytes=21 executable=false chunks=1 sha256=da1c79a7d07629ae57dd97b5dfab62b162c57ac147338a5bb27b205b920e7025 object=824e2c4eee04e4ee77686fc05498fed2449dd653d893247df97e45d267bed17d
```

The 1206×2622 screenshot showed “Shared replica scan verified (reopen)” with no handle or path. The runner terminated and uninstalled the app, verified its data container disappeared, and deleted only its owned simulator. The private device set was empty afterward. Build scratch and iteration scratch were removed; the caller-supplied archive was left to its owner. No physical device, production bundle, account, signing configuration, pins or credentials changed.

Independent review rebuilt and ran the app on simulator `2811254D-074A-4B02-8FC4-DCA4D5B9A775`.
Registration (PID 62400) and private reopen (PID 62451) reported the same exact
scan and all rejection checks. The screenshot showed the reopen pass without
handle or path. App data, simulator, build scratch and caller-supplied archive
were removed. Local evidence: `.cache/mobile-platform/ios-folder-final-review.log`
and `.cache/mobile-platform/ios-folder-review.png`.

A clean Linux checkout with the reviewed shared patch and SQLite proof-source
isolation fix passed `blood check`, `blood lint replica`, and
`blood test protocol http sync replica --engine native` (113 tests, including
the Linux malformed-filename case). Local log:
`.cache/mobile-platform/ios-folder-linux-review.log`.

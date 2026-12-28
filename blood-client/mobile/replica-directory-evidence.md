# Descriptor-based replica directory checks

The shared replica now uses Blood's raw `DirCursor` on the already-open directory
at both former `/proc/self/fd` reads. The scanner decodes every non-dot name
before applying ignores and sorts the decoded names. A nonempty stage is refused
even if its first entry is not UTF-8. Directory stamps, inode checks, and no-follow
opens remain in place. Cursor failures surface as `std.os.Errno`; they are not
interpreted as end of directory.

## Linux regression

An independent disposable checkout on `minibox-one`, with the patch applied,
ran these commands from `blood-client` in the pinned Nix shell:

```sh
blood test replica/tree_scan_tests.blood replica/directory_install_tests.blood --engine native
blood test protocol http sync replica mobile --engine native
blood check
blood lint replica/tree_scan.blood replica/directory_install.blood replica/tree_scan_tests.blood replica/directory_install_tests.blood
```

All 6 focused tests and 122 combined tests passed. The Linux-only regressions
prove a raw non-UTF-8 name cannot bypass an ignore rule and an invalid raw child
prevents staged installation without moving or removing the stage. Workspace
check and touched lint passed. On the Mac, replica check/lint passed, but the
six full-package native tests were refused at existing `http/http.c:40` (`POLLRDHUP`).

## Mobile feasibility probes

The standalone scratch descriptor probe compiled with Blood 0.0.23 for arm64
`ios-sim-arm64` and `aarch64-linux-android`. On an owned iOS 27.2 simulator, it
counted the ASCII and Unicode leaves through the same descriptor (2 entries,
trap 0). APFS refused the invalid-byte filename with `EILSEQ`; Linux provided
that coverage instead. Android was a link check only.

A separate C preflight compiled against both iOS SDKs and ran on another owned
simulator. `renameatx_np` with `RENAME_EXCL` refused an occupied destination
without changing either inode and moved to an absent destination. `RENAME_SWAP`
then exchanged the two inodes. The probe did not change the replica install
adapter. Both simulators and scratch trees were removed; local probe scripts
and logs are in `.cache/mobile-platform/` (`dir-cursor-probe`, `rename-ios-probe`).

Neither probe ran the mobile replica, accessed a security-scoped folder,
or proved file sync, physical-device filesystem behavior, or durability.

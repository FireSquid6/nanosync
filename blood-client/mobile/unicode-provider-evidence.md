# Optional mobile Unicode names

`nanosync_unicode_mobile.Unistring` provides only `nanosync_sync.UnicodeNames`.
An opt-in Blood consumer depends on `nanosync_unicode_mobile` with
`allow_ffi: true, caps: [.Random]` (the shared package requires the capability;
the adapter does not use randomness) and uses
`provide { nanosync_unicode_mobile.Unistring }` around shared sync calls. Its
native host must link **the unchanged** `sync-native/unicode.c` with the pinned
libunistring headers and archive. The workspace membership alone links nothing;
no app opts in. No OS Unicode API, desktop-provider dependency or replacement
algorithm is used. The proof compiles the desktop shim, not the desktop Blood
package; the latter is resolved only as the shared package's test dependency.

## Source and scope

The existing `blood-client/flake.lock` pins nixpkgs at
`c59305bab2065cfecc4944690d9eedbb56f3a9fa`. Evaluating
`legacyPackages.aarch64-darwin.libunistring` gives version `1.4.2`, no patches,
and `mirror://gnu/libunistring/libunistring-1.4.2.tar.gz` with flat hash
`sha256-6CZksXAGTmIzGWISayWdRS1Tsie7SpOrIAQNhG/sAdg=`. The exact source was not
realized locally. The proof used that GNU release archive fetched **at build
setup** into scratch, then verified the same flat hash before unpacking. The
build script itself neither fetches source nor runs any package downloads. The
upstream `NEWS` and runtime version constants identify the tables as Unicode
17.0. Build-time source, archives and guest state are disposable. **Static
LGPL linkage here is for internal proof only. Distribution and licensing
requirements remain unresolved; do not ship either executable or the `.so`.**

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), Xcode 27.3 (`27C47`), existing iOS simulator runtime 27.2
(`24B8117`), existing Android NDK `28.2.13676358`, and the installed Android
37 Google APIs arm64 image. Use GNU make and the existing `ANDROID_NDK_HOME`,
`ANDROID_HOME`, and `JAVA_HOME` from the pinned mobile tooling. From the repository root:

```bash
(
  set -euo pipefail
  export BLOOD_OFFLINE=1
  out=$(mktemp -d /private/tmp/nanosync-unicode.XXXXXXXX)
  sim=
  simctl() { xcrun simctl --set "$out/devices" "$@"; }
  cleanup() {
    if [[ -n $sim ]]; then
      simctl delete "$sim" && simctl list devices || return 1
    fi
    rm -rf -- "$out"
    test ! -e "$out"
  }
  trap cleanup EXIT
  curl --proto '=https' -fLsS https://ftp.gnu.org/gnu/libunistring/libunistring-1.4.2.tar.gz \
    -o "$out/libunistring.tar.gz"
  (cd blood-client; blood --db "$out/host-db" check; blood --db "$out/host-db" lint
    nix develop --offline path:. --no-write-lock-file --command \
      blood --db "$out/host-db" test protocol http sync --engine native) | tee "$out/host.log"
  for target in ios android; do
    bash blood-client/mobile/unicode/build.sh "$out" "$out/libunistring.tar.gz" "$target" \
      > "$out/$target.log" 2>&1 || { tail -50 "$out/$target.log"; exit 1; }
  done
  ios=$(awk '/^Unicode proof executable: / { sub(/^Unicode proof executable: /, ""); print }' "$out/ios.log")
  xcrun vtool -show-build "$ios"
  xcrun otool -L "$ios"
  mkdir "$out/devices"
  sim=$(simctl create 'Nanosync Unicode' com.apple.CoreSimulator.SimDeviceType.iPhone-17 \
    com.apple.CoreSimulator.SimRuntime.iOS-27-2)
  simctl boot "$sim"
  simctl bootstatus "$sim" -b
  simctl spawn "$sim" "$ios" > "$out/probe.stdout" 2> "$out/probe.stderr"
  grep -Fx 'Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)' "$out/probe.stdout"
  if [[ -s $out/probe.stderr ]]; then
    awk 1 "$out/probe.stderr" >&2
    exit 1
  fi
  android=$(awk '/^Unicode proof executable: / { sub(/^Unicode proof executable: /, ""); print }' "$out/android.log")
  TMPDIR="$out" bash blood-client/mobile/unicode/accept-android.sh "${android%/*}" 5570 15073 |
    tee "$out/android-accept.log"
)
```

The shared proof uses `unicode_name_key`, `decode_manifest` and
`encode_manifest`. It checks composed acceptance, decomposed rejection,
compatibility characters left unnormalized, default full lowercase (not case
folding), medial and final Greek sigma (including a case-ignorable apostrophe),
dotted I and plain I, a Unicode 17 case pair, distinct stored names, exact
manifest bytes, and the `DuplicateName` rejection for two sibling keys. Raw
malformed UTF-8 goes through the real `UnicodeNames` C ABI (overlong, surrogate,
above U+10FFFF, truncated, and stray continuation). Inputs are compared before
and after. The ABI cap test expands a 255-byte name to 382 bytes, accepts an
exact 382-byte buffer with canaries, rejects a 381-byte buffer without writing
past it, and rejects a 256-byte input. A too-short buffer may receive a prefix
before libunistring allocates a larger buffer and the unchanged shim rejects it;
callers must discard output on failure. The shared helper still uses its
unchanged 1024-byte scratch buffer.

## Results

- Host: workspace `check` and `lint` passed; pinned native regression output:
  `ok listed=0 picked=64 executed=64 passed=64 failed=0 skipped=0 refused=0`.
  Both isolated proof workspaces also logged `ok: check`, `ok: 0 lint findings`,
  and a successful Blood build. `sync-native/unicode.c` compared byte-for-byte
  equal to `97e2c82`. `bash -n`, ShellCheck 0.11.0 and `git diff --check` passed.
  Codehygiene passed the runner; its naming warning on the version predicate
  refers to libunistring's fixed external symbols, which were left intact.
- **iOS arm64 simulator: passed.** Mach-O `IOSSIMULATOR`, minimum 18.0, SDK 27.3,
  linked only `libSystem.B.dylib`. Owned iPhone 17 simulator
  `57572125-B678-4E02-B1D5-FD52113A5809` ran the actual proof, status 0, with
  `Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)` on stdout and
  empty stderr. Deleted the simulator, verified the private set was empty,
  and removed the scratch build and logs after recording these excerpts.
- **Android arm64 emulator: passed.** Blood 0.0.23 rejects `--emit staticlib`
  for `aarch64-unknown-linux-android28`; the proof uses its supported `cdylib`
  mode instead, linking libunistring statically *into* that library. NDK API 28
  produced an AArch64 PIE (`/system/bin/linker64`) and
  `libnanosync_unicode_proof.so`, both with `0x4000` LOAD alignment. The PIE uses
  `$ORIGIN` and needs the adjacent proof library, `libdl.so` and `libc.so`;
  the library itself needs only `libdl.so` and `libc.so`. There are no dynamic
  Unicode, curl or crypto imports. No APK or signing needed.
- Android emulator `37.2.13.0` (`16740729`), owned AVD
  `NanosyncUnicode_DrvpHkOq`, reported `arm64-v8a` and SDK 37. The runner pushed
  only the two ELF files and executed the same proof as iOS under the guest's
  shell. It returned status 0, exact stdout `Shared Unicode proof passed
  (libunistring 1.4.2, Unicode 17.0)` and empty stderr. The isolated emulator and
  ADB were sandboxed to loopback from startup; all observed TCP listeners were
  loopback, and guest Wi-Fi and cellular data were disabled before execution.
  The runner confirmed removal of the guest files, terminated and reaped its
  emulator and ADB, removed the private AVD/home, and logged
  `CLEANUP NanosyncUnicode_DrvpHkOq: private scratch and control sockets removed (status 0)`.
  The enclosing build scratch and logs were also removed after recording these
  excerpts.

Independent verification repeated workspace check, lint, and all 64 host tests.
The first iOS probe printed the pass line but failed the empty-stderr check;
that run removed stderr before it could be inspected. A fresh iOS simulator
`9E3859C2-3B0B-465F-8FDD-C9D88F02BB49` passed with exact stdout, empty stderr,
and status 0. The Android rebuild independently passed those same checks on
`NanosyncUnicode_W9GahE1i` (arm64, SDK 37). Both guests and scratch directories
were removed, and all observed Android control ports were verified closed.
Local logs: `.cache/mobile-platform/{mobile-unicode,ios-unicode,android-unicode}-review.log`.

Only emulator/ADB loopback control sockets were used, with no app/fixture/public
network listener, reverse mapping, or non-loopback guest egress. No physical
device, SDK/license changes, release artifact, or production routing was involved.

# Shared SQLite and replica journal on mobile guests

Both the **typed SQLite slice** and **real replica journal initialization/reopen**
passed on iOS arm64 simulator and Android arm64 emulator. Each reopen was a
separate process using the same private directory after the writer exited.
No app, sync pass, network provider, device, crash/power-loss test, or OS reboot
was involved. This does not establish sandboxed app storage or minimum-OS runtime
compatibility.

## What ran

- `typed`: unchanged `nanosync_sqlite` linear handles and `sqlite.c`. In a
  private precreated file, it creates a STRICT table, binds and commits a signed
  64-bit integer beyond JS's exact range, Unicode text with an embedded NUL and
  apostrophe, a binary blob with NUL and non-UTF-8 bytes, NULL, and an empty
  non-NULL blob. It rolls back a DELETE, checks exact values and end-of-cursor
  behavior, then repeats the checks from a read-only connection in the next
  process and checks `SQLITE_READONLY` on attempted mutation. It also checks
  wrong type/index/state, blob size limit, NUL in SQL, trailing SQL, invalid
  UTF-8 returned as TEXT, and refusal to open missing and symlink DB paths.
- `replica`: unchanged `nanosync_replica.open_replica` behind an exclusive
  fixture lock, with real Blood `std.sys.Fs`/`std.os.Libc` and the same SQLite
  provider. This runs private-path, file and sidecar checks, WAL/FULL settings
  validation, schema/ledger/integrity checks, and identity binding. The first
  process initializes schema version 7 and commits observed, accepted and
  applied heads through `record_head`. The second rejects a wrong device
  identity, opens with the right identity, and checks the exact heads.
  Both reject journal head rollback and accept the correct head afterward.
  All replica package sources resolve; only the initialization/head paths are
  reached. No stubs, alternate journal, or desktop provider linked into either
  probe. The scratch-only manifests change native link inputs, not behavior.
  The `.blood.in` sources become `.blood` only in the generated package, so
  workspace discovery does not treat the proofs as part of `nanosync_mobile`.

## Build and run

Apple Silicon Darwin, macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), Xcode 27.3 (`27C47`), existing iOS runtime 27.2 (`24B8117`), Android
NDK `28.2.13676358` and emulator `37.2.13.0` (`16740729`). Android uses the existing
`blood-client/flake.lock` nixpkgs revision `c59305bab2065cfecc4944690d9eedbb56f3a9fa`:
`sqlite-src-3530300.zip`, SQLite 3.53.3, flat hash
`sha256-u4C/ijv/wZJBzoq6WkvHTpw5gAE8sLXw8JdqmVFpQq8=`. This is the pinned upstream
source archive, not a build of the Nix derivation (the native derivation's two
patches concern its test suite). The proof generates the amalgamation with the
host tools, cross-compiles it once into each probe with `SQLITE_THREADSAFE=1`
and `SQLITE_OMIT_LOAD_EXTENSION`, and statically supplies it to the Blood
cdylib. No Android private OS SQLite and no second engine. The build scripts
run offline; only the source acquisition below uses HTTPS on the host.

From the repo root, with the installed tools available:

```bash
set -euo pipefail
umask 077
export BLOOD_OFFLINE=1
out=$(mktemp -d /private/tmp/nanosync-sqlite.XXXXXXXX)
trap 'rm -rf -- "$out"; test ! -e "$out"' EXIT
runtime=$(nix eval --offline --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath)
shell="path:$runtime#devShells.aarch64-darwin.default"
ANDROID_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.ANDROID_HOME")
JAVA_HOME=$(nix eval --offline --no-write-lock-file --raw "$shell.JAVA_HOME")
export ANDROID_HOME JAVA_HOME ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
ndk_bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"

nix eval --offline --json \
  'github:NixOS/nixpkgs/c59305bab2065cfecc4944690d9eedbb56f3a9fa#legacyPackages.aarch64-darwin.sqlite' \
  --apply 'p: { inherit (p) version; urls = p.src.urls; hash = p.src.outputHash; mode = p.src.outputHashMode; }'
curl --proto '=https' -fLsS https://sqlite.org/2026/sqlite-src-3530300.zip -o "$out/sqlite.zip"
nix hash file --type sha256 "$out/sqlite.zip"
(cd blood-client; nix develop --offline path:. --no-write-lock-file --command \
  blood --db "$out/host-db" test sqlite --engine native)

for platform in ios android; do
  for scope in typed replica; do
    bash blood-client/mobile/sqlite/build.sh "$out" "$platform" "$scope" "$out/sqlite.zip" \
      > "$out/$platform-$scope.log" 2>&1 || { tail -20 "$out/$platform-$scope.log"; exit 1; }
  done
  dir() { awk '/^SQLite proof build: / {print $4}' "$out/$platform-$1.log"; }
  for scope in typed replica; do
    proof=$(dir "$scope")
    if [[ $platform == ios ]]; then
      file "$proof/sqlite-check"
      xcrun vtool -show-build "$proof/sqlite-check"
      xcrun otool -L "$proof/sqlite-check"
    else
      "$ndk_bin/llvm-readelf" -h -l -d -n "$proof/sqlite-check" "$proof/libnanosync_sqlite_proof.so"
      "$ndk_bin/llvm-nm" "$proof/workspace/sqlite/native/libsqlite3.a" |
        grep -E ' T sqlite3_(libversion_number|open_v2)$'
      if "$ndk_bin/llvm-nm" -D -u "$proof/libnanosync_sqlite_proof.so" | grep -E 'sqlite3_|curl_|SSL_'; then
        exit 1
      fi
    fi
  done
  bash blood-client/mobile/sqlite/accept.sh "$out" "$platform" "$(dir typed)" "$(dir replica)"
done

# Regression for the unchanged standalone CLI of the reused Android runner.
curl --proto '=https' -fLsS https://ftp.gnu.org/gnu/libunistring/libunistring-1.4.2.tar.gz \
  -o "$out/libunistring.tar.gz"
bash blood-client/mobile/unicode/build.sh "$out" "$out/libunistring.tar.gz" android \
  > "$out/unicode-build.log" 2>&1
unicode=$(awk '/^Unicode proof executable: / { print $4 }' "$out/unicode-build.log")
TMPDIR="$out" bash blood-client/mobile/unicode/accept-android.sh "${unicode%/*}" 5572 15072
```

All four scratch `blood check`, `blood lint proof`, and `blood build` runs passed.
The pinned host SQLite regression passed (`picked=1 executed=1 passed=1 refused=0`).
`bash -n`, ShellCheck 0.11.0, Codehygiene on `probe.c`, and `git diff --check` passed.
`git diff --exit-code e27e247 -- blood-client/sqlite blood-client/replica
blood-client/workspace.blood blood-client/flake.lock` was clean.

## Guest output and cleanup

**iOS arm64:** Mach-O `IOSSIMULATOR`, minimum 18.0, SDK 27.3; links only
`/usr/lib/libsqlite3.dylib` and `/usr/lib/libSystem.B.dylib`. Owned iPhone 17
simulator `5B8E9265-C879-42B3-9E15-CAA7629F7AB5` ran via `simctl spawn
--standalone` without booting the device OS/UI. `sandbox-exec` denied IP binding
and outbound IP; the probe required an inherited denial on a loopback bind
before opening any database (it never listens or connects). Each command
returned 0 and empty stderr. The private simulator set listed no devices
after deletion.

```text
Shared SQLite typed write passed (sqlite 3.54.0, pid 48676)
Shared SQLite typed reopen passed (sqlite 3.54.0, pid 48704)
Shared SQLite replica write passed (sqlite 3.54.0, pid 48835)
Shared SQLite replica reopen passed (sqlite 3.54.0, pid 48919)
```

**Android arm64:** API-28 NDK ELF64 AArch64 PIE plus adjacent
`libnanosync_sqlite_proof.so`, both with Android notes and `0x4000` load alignment.
The PIE interpreter is `/system/bin/linker64`, `RUNPATH=$ORIGIN`, dependencies
are `libnanosync_sqlite_proof.so`, `libdl.so`, `libc.so`. The `.so` needs only
`libdl.so` and `libc.so`, with no undefined SQLite, curl or SSL symbols. The archive
used to link it defines `sqlite3_open_v2` and `sqlite3_libversion_number`.
The owned Google APIs AVD reported `arm64-v8a` and SDK 37. The sourced Unicode
runner's payload seam leaves its standalone CLI, owned PID and AVD checks,
startup loopback-only network sandbox, listener check and pre-probe guest radio
shutdown in place. SQLite uses two separate `adb shell -T` invocations per
probe. All returned 0 and empty stderr. Guest files were verified removed; the
runner killed/reaped its emulator and ADB and removed its private AVD/home.
The separate standalone Unicode regression passed with exact output
`Shared Unicode proof passed (libunistring 1.4.2, Unicode 17.0)`, status 0,
empty stderr, and successful cleanup of `NanosyncUnicode_oJAlSm8f`.

```text
AVD NanosyncUnicode_L8mSCb2z: arm64-v8a SDK 37
Shared SQLite typed write passed (sqlite 3.53.3, pid 2172)
Shared SQLite typed reopen passed (sqlite 3.53.3, pid 2196)
Shared SQLite replica write passed (sqlite 3.53.3, pid 2281)
Shared SQLite replica reopen passed (sqlite 3.53.3, pid 2328)
CLEANUP NanosyncUnicode_L8mSCb2z: private scratch and control sockets removed (status 0)
```

The independent rebuild reran all four proofs. The standalone iOS simulator
`EB69024F-29E3-4B85-BE88-AC082D9B808B` and Android AVD `NanosyncUnicode_FngqRNQp`
both passed writes and fresh-process reopens. The pinned host SQLite test
passed again. The guests and scratch directories were removed, and Android
ports `5566`, `5567`, `15067`, `61620`, `61621`, and `61624` were verified closed.
Local output: `.cache/mobile-platform/mobile-sqlite-review.log`.

All observed Android ports were loopback: SQLite `5570`, `5571`, `15073`,
`61508`, `61509`, `61512`; Unicode `5572`, `5573`, `15072`, `61442`, `61443`,
`61446`. `lsof` found none still listening after cleanup. Only disposable
private data was used; the enclosing build scratch, source downloads and logs
were removed. No reverse forwarding, live sync endpoint, physical device,
signing, licenses, toolchain change, app, pin, or production default changed.

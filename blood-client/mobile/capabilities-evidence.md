# Shared capability decoder: mobile link smoke

`nanosync_protocol.decode_capabilities(bytes)` is FFI-free. Its deterministic fixture matches the [headless Blood Linux preview response](mac-server-evidence.md#linux-fallback-for-the-test-fixture-only) as serialized by [the server route](../server-storage/server.blood). It is not a new live capture. The caller still owns response-body bounds; the decoder does not grant authority or return an admin URL. `nanosync_http` still performs the same bounded request and translates failures as before. Blood 0.0.23 rejected both `pub type Compat = alias_source.Model` (`unsupported_type`, refinement rule required) and `pub use alias_source.Model as Compat` (`unsupported item`) in a scratch cross-package test, so explicitly typed callers now name `nanosync_protocol.Capabilities`.

## Host checks

On Darwin arm64, Blood `0.0.23` (`d1b78d0b`, store `ce5d0f30`), from `blood-client` with `scratch` a fresh absolute temporary directory:

```sh
blood pkg fetch --offline
nix develop --offline path:. --no-write-lock-file --command bash -euc '
  blood --db "$1/host-db" test protocol --engine native
  blood --db "$1/host-db" test http -k "HTTP capability" --engine vm
  blood --db "$1/host-db" check protocol http sync replica interop daemon desktop
  blood --db "$1/host-db" lint protocol/capabilities.blood protocol/capabilities_tests.blood http/capabilities.blood http/capabilities_tests.blood
' _ "$scratch"
```

13 verified dependencies; 14 native protocol tests and one VM HTTP mapping test passed; check passed; zero targeted lint findings. `git diff --check` passed. No pinned inputs changed. The broader `nix develop --offline path:. --no-write-lock-file --command blood --db "$scratch/host-db" test protocol http` ran the protocol tests but refused native HTTP tests at the existing Darwin `http.c:40` `POLLRDHUP` compile error. No transport workaround was applied. `.blood` files are outside `codehygiene`'s supported languages; the scratch C consumer passed `codehygiene` 0.5.0.

The independent rerun reproduced the Mac host checks and both scratch links.
On `minibox-one`, a disposable checkout with the reviewed patch applied passed
23 native protocol/HTTP tests and 90 sync/replica tests. `blood check protocol
http sync replica interop daemon desktop` also passed there. This did not change
the Linux agent's checkout or run a live server.

## Reproduce the scratch links

From the repository root, with the existing Xcode simulator SDK and pinned, already-realized Android NDK. No mobile app package changes, installs, or licenses are needed.

```sh
(
  set -eu
  scratch=$(mktemp -d /private/tmp/nanosync-caps.XXXXXXXX)
  trap 'rm -rf -- "$scratch"' EXIT
  runtime=$(nix eval --offline --no-write-lock-file --raw path:./blood-client/mobile#lib.runtimeSource.outPath)
  ANDROID_HOME=$(nix eval --offline --no-write-lock-file --raw "path:$runtime#devShells.aarch64-darwin.default.ANDROID_HOME")
  export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME" ANDROID_NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
  ndk_bin="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin"

  mkdir -p "$scratch/mobile/smoke"
  cp -R blood-client/protocol "$scratch/mobile/protocol"
  cd "$scratch/mobile"
  printf '%s\n' 'Workspace { members: ["protocol", "smoke"], toolchain: "0.0.23" }' > workspace.blood
  printf '%s\n' 'Package { name: "capability_smoke", caps: [], deps: [Dep { name: "nanosync_protocol", source: .Path { path: "../protocol" }, caps: [] }], ffi: Ffi { symbols: ["capability_smoke"] } }' > smoke/package.blood
  cat > smoke/main.blood <<'BLOOD'
namespace capability_smoke
@export("capability_smoke")
pub fn decode(bytes: [u8]) -> u64 {
    let caps = nanosync_protocol.decode_capabilities(bytes) ?? return 0
    caps.object_bytes
}
BLOOD
  for abi in ios android; do
    printf '#include "%s.h"\n#include <string.h>\n\nint main(int argc, char **argv) {\n    if (argc != 2) return 2;\n    return capability_smoke((const uint8_t *)argv[1], strlen(argv[1])) == 8388608 ? 0 : 1;\n}\n' "$abi" > "$abi.c"
  done
  blood --db "$scratch/mobile-db" build capability_smoke --target ios-sim-arm64 --emit staticlib --emit-header ios.h -o libcapability_smoke.a
  blood --db "$scratch/mobile-db" build capability_smoke --target aarch64-linux-android --emit cdylib --emit-header android.h -o libcapability_smoke.so
  xcrun --sdk iphonesimulator clang -target arm64-apple-ios18.0-simulator -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" -std=c11 -Wall -Wextra -Werror ios.c libcapability_smoke.a -o ios-link
  xcrun vtool -show-build ios-link
  xcrun lipo -archs ios-link
  xcrun otool -L ios-link
  xcrun nm -gU ios-link | grep ' _capability_smoke$'
  "$ndk_bin/aarch64-linux-android28-clang" -std=c11 -Wall -Wextra -Werror -Wl,--no-undefined android.c -L. -lcapability_smoke -o android-link
  "$ndk_bin/llvm-readelf" -h -d android-link libcapability_smoke.so | grep -E 'File:|Class:|Machine:|NEEDED'
  "$ndk_bin/llvm-readelf" --dyn-syms libcapability_smoke.so | grep ' capability_smoke$'
)
```

Both links passed with the parser rooted via a C-visible scratch function. iOS is arm64; load commands show `IOSSIMULATOR`, minimum 18.0, SDK 27.3, with only `libSystem.B.dylib`; Android consumer and library are ELF64/AArch64 (NDK `28.2.13676358`, API 28), with only `libc.so` and `libdl.so` besides the smoke library itself. Neither links libcurl. This is link evidence only: neither binary was launched, and no live networking, authentication, or sync was tested.

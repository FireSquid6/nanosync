# Shared sync provider seam

`nanosync_sync.NativeCrypto` and `UnicodeNames` are shareable Blood services with no default provider. `nanosync_sync_native.OpenSsl` and `.Unistring` adapt them to the existing C functions. Shared code still owns the streaming `Sha256` handle until `close`, uses the provider for constant-time comparison, and retains its existing validation and wipes. Both C sources moved byte-for-byte. The standard Random wiring and the server's separate OpenSSL entropy source were not changed. There is no mobile crypto or Unicode runtime in this slice.

Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`) requires both an empty `ffi: Ffi {}` in `sync` and `allow_ffi: true` on `sync-native`'s dependency on `sync` for the existing native tests to provide the adapter through `test_deps`. Removing either caused `service_wiring` (`package does not declare capability .Ffi`). The test dependency also needs `allow_ffi: true`. No production C sources, symbols or link flags are declared by `sync`. The compiler still resolves local `test_deps` at workspace load time: omitting the `sync-native` workspace member entirely is refused even for `build`. A normal consumer can build without the adapter C sources or libraries present.

## macOS checks

From `blood-client`:

```sh
export BLOOD_OFFLINE=1
db=$(mktemp -d)
blood --db "$db" check
blood --db "$db" lint
nix develop --offline path:. --no-write-lock-file --command blood --db "$db" test sync --engine native
git diff --check
for unit in crypto_native unicode; do
  git show "HEAD:blood-client/sync/$unit.c" | cmp - "sync-native/$unit.c" || exit 1
done
```

Workspace check and lint passed; 45/45 sync tests passed with the actual native adapter. That includes existing Web Crypto and TypeScript vectors, streaming SHA-256, native Unicode behavior, and the new deterministic Unicode dispatch/bounds test. A scratch workspace of `protocol`, `http`, `sync` and `sync-native` also passed all 64 tests selected by `blood test protocol http sync --engine native` under the same pinned shell. Codehygiene does not support Blood, and the C contents were unchanged.

## Isolated mobile link checks

A fresh scratch workspace contained those four packages, plus a `sync_probe` consumer with only a normal `Dep` on `nanosync_sync` with `caps: [.Random]` and no `allow_ffi`. Its `@export("sync_probe")` returned 1 if the `FixtureNames` layer from `sync/provider_tests.blood` successfully dispatched `unicode_name_key("x")` and rejected `unicode_name_key("oversize")`. Both adapter C sources were removed from the scratch package before rebuilding in a fresh store. With the existing Xcode SDK and the pinned Blood Mobile Android NDK (28.2.13676358), the following passed:

```sh
blood --db "$scratch/without-c" build sync_probe --target ios-sim-arm64 --emit staticlib --emit-header probe.h -o probe.a
blood --db "$scratch/without-c" build sync_probe --target aarch64-linux-android --emit cdylib -o probe.so
xcrun --sdk iphonesimulator clang -target arm64-apple-ios18.0-simulator \
  -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" probe.c probe.a -o probe-ios
xcrun otool -L probe-ios
"$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/darwin-x86_64/bin/llvm-readelf" -h -d probe.so
```

The arm64 iOS simulator executable imported only `libSystem.B.dylib`; the AArch64 Android library needed only `libdl.so` and `libc.so`. Neither required OpenSSL or libunistring. This was link-only, not execution on either mobile target.

## Independent Linux regression

In a disposable checkout of `57adc89` on `minibox-one`, with the reviewed patch applied, the pinned Blood 0.0.23 shell ran from `blood-client`:

```sh
blood check
blood lint
blood test protocol http http-curl sync replica daemon server-storage cli mobile --engine native
blood build nanosync_interop.main -o "$OUT/nanosync-interop"
blood build nanosync_daemon_preview.main -o "$OUT/nanosync-daemon-preview"
blood build nanosync_server_preview.main -o "$OUT/nanosync-server-preview"
blood build nanosync_cli.main -o "$OUT/nanosync-cli"
```

Check and lint were clean, 251 tests passed, and all four x86-64 Linux builds linked.
From the repo root, `bun blood-client/interop/real-server.ts "$OUT/nanosync-interop"`
passed the replica-only Linux loopback oracle: live convergence with conflicts,
durable import and restore replay, and interrupted apply, upload, acceptance, and
stale-branch recovery. The oracle finished and its disposable checkout and patch
were removed. Output: `.cache/mobile-platform/sync-provider-linux-review.log`.
This does not verify mobile sync.

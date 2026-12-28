# Optional iOS sync crypto

An iOS Blood root can depend on `nanosync_sync_ios` with `allow_ffi: true` and
`caps: [.Random]` (required by its shared sync dependency, not used by this
provider). `provide { nanosync_sync_ios.IOS }` around the existing sync calls.
Compile `mobile/ios/sync-crypto/SyncCrypto.swift` in the native host and link the
caller's Blood archive with the Swift linker. The proof package is not a host
API. Neither preview nor legacy app opts in, and this does not provide
`UnicodeNames` or replace the separate recovery provider.

The bridge borrows byte spans synchronously; the caller supplies real live
storage and disjoint mutable output. The bridge checks representable lengths,
null/nonempty spans, address wrap, and operation-specific bounds, but cannot
validate the allocation behind a raw pointer. Each `Sha256.start()` owns one
retained CryptoKit context. `finish()` ends updates but does not release it;
use `defer digest.close()` immediately after `start()` to release exactly once
on normal return or Blood failure. Malformed calls do not consume the handle.
Do not reuse a closed handle or use the same handle concurrently. A Blood trap
is not guaranteed to run defers; this proof checks the prefixed trap code
immediately on the entering thread, and does not certify trap unwinding.

AES-GCM uses a 32-byte key, 12-byte nonce, AAD and `ciphertext || 16-byte tag`.
The bridge also rejects payloads over the shared 4 MiB cap (desktop C by itself
allows larger payloads, but the shared helpers do not). Malformed spans leave
output untouched. If a span-valid AES operation fails, the output span is
zeroed, as in desktop C; decryption copies plaintext to the caller only after
CryptoKit authenticates it. Likewise, HKDF's 32,768-byte info limit was verified
against the pinned desktop OpenSSL 3.5.8; the iOS bridge clears the valid output
on that rejection just as desktop does, but leaves it alone for malformed
arguments. Comparison checks both spans and delegates byte comparison to
Darwin `timingsafe_bcmp`; malformed spans compare unequal. The adapter wipes
its mutable decrypted staging buffer with `memset_s`. CryptoKit's opaque
keys and digest state and framework/compiler copies are not directly wipeable
by this bridge. Erasure of caller-owned input and successful output remains
with the caller. The provider emits no diagnostics or secret data.

## Reproduce

Apple Silicon, Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), Xcode 27.3 (`27C47`),
iOS 27.3 SDKs, iPhone 17 simulator with iOS 27.2 runtime (`24B8117`). From the
repository root:

```bash
(
  set -euo pipefail
  export BLOOD_OFFLINE=1
  out=$(mktemp -d /private/tmp/nanosync-ios-sync-crypto.XXXXXXXX)
  sim=
  simctl() { xcrun simctl --set "$out/devices" "$@"; }
  cleanup() {
    if [ -n "$sim" ]; then simctl delete "$sim" && simctl list devices || return 20; fi
    rm -rf -- "$out"
  }
  trap cleanup EXIT
  (cd blood-client && blood --db "$out/gates-db" check &&
    blood --db "$out/gates-db" lint mobile/ios/sync-crypto &&
    nix develop --offline path:. --no-write-lock-file --command \
      blood --db "$out/gates-db" test protocol http sync --engine native)
  bash -x blood-client/mobile/ios/sync-crypto/build.sh "$out"
  (cd "$out/proof-workspace" && blood --db "$out/blood-db" check &&
    blood --db "$out/blood-db" lint mobile/ios/sync-crypto)
  executable="$out/ios-sim-arm64/sync-crypto-check"
  xcrun otool -L "$executable"
  xcrun nm -u "$executable" > "$out/sim-undefined.txt"
  grep -E '_(timingsafe_bcmp|memset_s)$' "$out/sim-undefined.txt"
  if grep -Ei 'curl|openssl|ssl_|crypto_memcmp|unistring|u8_normalize' "$out/sim-undefined.txt"; then exit 1; fi
  xcrun otool -l "$out/ios-arm64/sync-crypto-check" > "$out/device-load-commands.txt"
  if grep LC_CODE_SIGNATURE "$out/device-load-commands.txt"; then exit 1; fi
  mkdir "$out/devices"
  sim=$(simctl create 'Nanosync Sync Crypto' com.apple.CoreSimulator.SimDeviceType.iPhone-17 \
    com.apple.CoreSimulator.SimRuntime.iOS-27-2)
  simctl bootstatus "$sim" -b
  xcrun simctl --set "$out/devices" spawn "$sim" "$executable" > "$out/probe.stdout" 2> "$out/probe.stderr"
  cmp -s "$out/probe.stdout" <(printf 'iOS sync crypto proof passed\n')
  test ! -s "$out/probe.stderr"
  git diff --check
)
```

The host passed 64/64 protocol/HTTP/sync tests; workspace and proof Blood check
and lint passed. ShellCheck 0.11.0 passed on `build.sh`. The proof links only
the exercised Blood services; its scratch workspace contains no desktop crypto
or Unicode C sources. Both optimized probes linked for arm64 and minimum iOS
18.0; `vtool` showed `IOSSIMULATOR` and `IOS` respectively. Apple comparison and
wipe symbols were present, and the device executable had no code signature.

The simulator passed the exact shared Web Crypto and TypeScript chunk fixtures,
interleaved owned digests (including an empty update, post-final rejection and
close), empty HMAC/HKDF/AES, HKDF and AES limits, constant-time comparison
routing and length bounds, malformed lengths and pointers, bad AAD and bad
tag. It verified output canaries, zeroed output on rejected tags or over-limit
HKDF info, and untouched output for malformed calls. Stdout contained only the
fixed pass line; stderr was empty. The final owned simulator
`0BE93D33-C930-4795-BA03-4C898E26B7CE` was deleted and the private set was listed
empty before removal.

Sanitized local logs under `/private/tmp/nanosync-ios-sync-crypto.bHKgfcen/`:
`gates.log`, `final-build.log`, `final-simulator.log`, `pinned-limit.log`,
`probe.stdout`, and `probe.stderr`. The independent rerun reproduced the 64 host passes, both arm64 links, the
unsigned-device check and the successful probe with empty stderr. It deleted
simulator `0928BA00-B297-488C-963D-ABA4C5F3ED55`, verified the private device set
was empty, and removed the scratch directory. Log:
`.cache/mobile-platform/ios-sync-crypto-review.log`.

No device was installed or run; no app integration, live sync, test of runtime
memory erasure, or signing/trust change.

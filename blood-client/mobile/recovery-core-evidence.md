# Vault-recovery core extraction

Blood 0.0.23 (`d1b78d0b`, store `ce5d0f30`), Apple Silicon macOS. This is verification of the shared core and desktop adapter in isolation, not mobile or full desktop integration evidence.

- `protocol/recovery.blood` owns recovery display/checksum, canonical AAD and wrap/unwrap, and the shared vault HKDF inputs. `RecoveryCrypto` supplies only SHA-256, constant-time checksum equality, HKDF-SHA256, and authenticated AES-256-GCM. It needs no native library, platform entropy, or HTTP capability. `RecoveryNonce` is separate so wrap still requests entropy only after master-size checking and vault/key derivation. Production nonce generation remains with the existing random provider; the fixed fixture nonce is available only to the test. The existing wire parser/encoder in `protocol/recovery_wrap.blood` is unchanged.
- `sync/recovery.blood` retains the public signatures and error types, maps provider failures, and supplies existing OpenSSL FFI and `std.sys.Random`. The core retains checksum-input and derived-key wipes, and wipes the output buffer if authentication fails. `sync/object_crypto.blood` routes only its shared vault HKDF helper through the core; the chunk-specific derivation stays in place.
- `sync/recovery_tests.blood` still checks the existing TypeScript display and wrap, fresh roundtrip, wrong key/vault, and invalid encodings. With the nonce from the existing fixture it now also requires the shared core and OpenSSL provider to reproduce all 48 legacy ciphertext/tag bytes exactly.

## Verification

Run from `blood-client`:

```sh
blood check
blood lint protocol/recovery.blood sync/recovery.blood sync/recovery_tests.blood sync/object_crypto.blood
blood test protocol
nix develop path:. --no-write-lock-file --command blood test \
  sync/recovery_tests.blood sync/object_crypto_tests.blood sync/crypto_native_tests.blood
```

Full workspace typecheck passed, touched-file lint reported zero findings, and all 14 protocol tests passed. Codehygiene does not support `.blood`. The last command refused all six selected tests on macOS before execution: `http/http.c:40:36: error: use of undeclared identifier 'POLLRDHUP'`, also reproduced on the recovery tests before extraction. No HTTP or package changes were made to work around this in the checkout.

The disposable test below ran 20/20 tests: all 14 protocol tests and all six selected native recovery/object/crypto tests. It copies the real core, desktop adapter, C crypto backend and test sources without editing any of those sources. The temporary manifest excludes HTTP and Unicode to avoid linking unrelated native units on macOS; the scratch directory is removed on exit.

```sh
nix develop path:. --no-write-lock-file --command sh -eu -c '
  scratch=$(mktemp -d)
  trap '\''rm -rf -- "$scratch"'\'' EXIT
  cp -R protocol "$scratch/protocol"
  mkdir "$scratch/sync"
  for file in crypto_native.blood crypto_native.c crypto_native_tests.blood recovery.blood recovery_tests.blood object_crypto.blood object_crypto_tests.blood; do
    cp "sync/$file" "$scratch/sync/"
  done
  grep -v nanosync_http sync/package.blood | perl -pe '\''s/"nanosync_unicode_name_key", //; s/"unicode.c", //; s/"unistring", //;'\'' > "$scratch/sync/package.blood"
  printf '\''Workspace { members: ["protocol", "sync"] }\n'\'' > "$scratch/workspace.blood"
  cd "$scratch"
  blood test
'
```

An independent run on `minibox-one` applied the reviewed patch in a disposable
checkout and ran `blood test protocol http sync replica --engine native` under
the pinned shell: 113 passed, none refused. Workspace check and touched lint
also passed. The Mac rerun passed workspace check, all 14 native protocol tests,
and touched lint.

A separate Linux-only live rehearsal at `e647cac` confirmed that the Blood CLI
can create a disposable vault with `server vaults create --recovery-output`,
produce a private mode-0600 recovery file, and serve the v1 recovery wrap only
after enrollment approval. It used a private loopback listener and deleted the
scratch state after clean shutdown and lease release. This checked fixture
provisioning and authorization, not mobile key handling.

No mobile provider, mobile link, or native live recovery workflow was exercised.

# Standalone iOS vault recovery

This slice extends the opt-in [iOS enrollment check](ios-enrollment-evidence.md) and links the existing [Blood + CryptoKit unlock ABI](ios-recovery-evidence.md). It does not change preview, legacy, release, default synthetic, or `--live-port` enrollment-only targets. There is no vault picker, sync integration, credential refresh, or public bearer/key export.

The worker loads its existing private enrollment item and makes a bodyless `GET /v1/recovery-wrap` with the exact canonical `X-Nanosync-Vault-Id`. It uses the same canonical origin, ephemeral no-cookie/no-redirect session, TLS defaults, and DEBUG simulator-only exact IPv4 loopback opt-in as enrollment. The [server](../server-storage/auth_routes.blood) authenticates the bearer against active devices before reading the wrap. A local approval marker cannot authorize the GET. The worker accepts only HTTP 200 JSON, caps the reply at 4096 bytes, checks the version-1 envelope, and passes a bounded wrap and borrowed 70-byte display to `nanosync_ios_recovery_unlock`.

Only authenticated, trap-free success reaches `SecItemAdd`. A separate non-synchronizing `AfterFirstUnlockThisDeviceOnly` item is scoped to canonical origin and vault UUID. A duplicate item succeeds only for a 32-byte match via Darwin `timingsafe_bcmp`; malformed or different values fail without replacement. The caller's recovery buffer and the native output/read buffers are wiped best effort. Foundation/Security/Swift/CryptoKit and filesystem copies are not guaranteed erasable. No recovery display or master key is emitted in frames, stdout, logs, argv, or environment.

## Driver protocol

The parent owns a disposable server, a newly generated vault and recovery key, owner approval, and any loopback forward. The runner only contacts the exact supplied loopback port. With the existing Apple Silicon / Xcode / iOS 27.2 simulator setup and pinned Blood toolchain on `PATH`, start with private stdin/stdout pipes, not a terminal:

```sh
python3 blood-client/mobile/ios/enrollment/check.py --live-port PORT --vault-id VAULT_UUID
```

`PORT` is canonical decimal (1–65535); `VAULT_UUID` is the exact lowercase wire UUID. Keep the input pipe open through the handshake. Read stdout by line, ignoring build and simulator progress:

1. On `READY: send disposable password`, write and flush 1–1024 UTF-8 password bytes plus LF. No NUL, CR, or embedded LF. Deadline: 60 seconds.
2. On `PENDING <device-uuid>`, verify the pending iOS enrollment in the fixture and approve that exact UUID through the owner operation. Before emitting `PENDING`, the worker already required the pending server GET to return 401 and checked that the vault slot is absent.
3. After owner approval succeeds, write and flush `APPROVED <device-uuid>\n` verbatim within 300 seconds of `PENDING`. Require `APPROVED <device-uuid>` back from the runner; this observes the fresh native process's approved enrollment replay, not merely the driver's confirmation.
4. Wait for `READY: send recovery key`. An approved fresh process has tried the existing synthetic zero recovery key, observed ABI rejection, and required the slot still be absent. Use only a newly generated fixture key (not that synthetic key). Write and flush the exact 70 ASCII display bytes plus LF within 60 seconds. Do not pass master bytes. The native process consumes the display once and refuses to start with a preexisting key.
5. Require `RECOVERED <vault-uuid>` and runner exit 0. The marker comes from a separate native launch that makes no HTTP requests and checks the Keychain value is 32 bytes in the expected slot and absent under another origin and another vault. Simulator deletion and private device-set verification must also pass.

The driver pipe is not inherited by simulator commands. Password and recovery lines use two separate exclusively created mode-0600 files inside the owned simulator's app sandbox. The native test checks type, uid, mode and link count, then unlinks before reading. App console output is captured, not relayed; only exact markers are emitted. This is a simulator handoff, not guaranteed secure erase on disk; use disposable secrets. The harness deletes its simulator and scratch directory on normal or handled failure. A hard kill/host crash can interrupt cleanup. There is no retry or polling for owner action.

## Local verification

On Xcode 27.3 (`27C47`), Blood 0.0.23 (`d1b78d0b`), arm64 iOS 18.0 deployment target and iOS 27.2 simulator:

- `python3 blood-client/mobile/ios/enrollment/check.py`: default simulator release and DEBUG regression passed, including existing device DEBUG typecheck (not installation), scope/redirect/size checks, and exact Keychain-authenticated enrollment POST replay.
- The command above with a private Python loopback mock used the pre-existing synthetic C recovery vector without printing it. The mock required the exact `Host`, bearer and vault header; checked no cookie/GET body, one password POST, two byte-identical enrollment POSTs, one pending GET (401), and two approved GETs. Verified the wrong-key/no-store check, `RECOVERED` from the offline native launch, runner exit 0 and empty private simulator set. A separate `--live-port`-only mock run saw the same enrollment replay and no recovery GETs. Neither run used a real server.
- `bash blood-client/mobile/ios/recovery/build.sh "$out" --simulator-only` with an existing private scratch directory, followed by Swift 6/warnings-as-errors linkage (the runner's `recovery_flags`), built the arm64 simulator app against the same ABI archive. `xcrun nm -u "$out/check" | grep '_timingsafe_bcmp$'` on the direct Swift link confirmed the Darwin reference.
- `uv run --offline --with numpy "$HOME/.pi/agent/skills/codehygiene/__init__.py" blood-client/mobile/ios/enrollment/check.py --json`; consolidated one-shot input cleanup. The remaining duplicate-block hint covers the distinct recovery-marker flow and is left as-is. Swift and shell are outside the scanner's scope. `git diff --check` and `bash -n blood-client/mobile/ios/recovery/build.sh` passed.

## Live Blood verification

The parent ran the optional mode twice against freshly provisioned, disposable
Blood servers at `1200c88` on `minibox-one`. Each Linux fixture was initialized
with `--disposable-init`, configured through `--disposable-owner` stdin, and
provisioned with the Blood CLI `server vaults create --recovery-output` command.
The generated recovery file was verified private and single-link, then unlinked
and consumed over the existing strict-host-key-checked SSH connection into the
driver's private pipe. No recovery or bearer bytes were printed. The server and
forward listened only on their respective IPv4 loopbacks.

The final run used Mac port `56538`, Linux port `37229`, and owned iPhone 17
simulator `A2DD725C-5C8B-4E86-87FC-7F172B6A8ED8` (iOS 27.2). The native check
required a pending GET to fail without saving a key, succeeded after private
owner approval of the exact pending UUID, rejected the wrong recovery display
without saving a key, then unlocked the live wrap. A separate offline process
verified the scoped Keychain slot. The check exited 0 and was repeated after
the worker and harness reached their final form. The ordinary synthetic
enrollment runner also passed independently.

The runner deleted the simulator and verified its private set empty. The parent
closed the SSH forward and stopped the Linux fixture; it exited 0, released
its lease, and its scratch state was removed. Neither port remained open.
Sanitized log: `.cache/mobile-platform/live-ios-vault-final.log`.

This proves scoped native persistence across process launches, not power-loss
durability. No corrupted/prepopulated Keychain item, production TLS endpoint,
physical device, signing identity, license change, or file sync was tested.

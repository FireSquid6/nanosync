# Standalone Android vault recovery

`--vault` builds a separate test-only target (`org.nanosync.blood.vault.android`
and `.test`). It combines the [Android enrollment worker](android-enrollment-evidence.md)
and [shared Blood + JCA recovery](android-recovery-evidence.md). Preview,
discovery, enrollment-only, recovery-only, pins and release routing are unchanged.

The worker reads its existing private session under the enrollment file lock.
Only a bodyless `GET /v1/recovery-wrap` with the exact canonical lowercase
`X-Nanosync-Vault-Id` is sent. The request uses platform TLS defaults, no
redirects, no cookies and the existing exact debug-only IPv4 loopback option.
The [server](../server-storage/auth_routes.blood) authorizes against active
credentials, not the harness's approval marker. HTTP 200 JSON is required,
with a 4096-byte limit and the exact v1 envelope. The shared ABI verifies the
wrap and authenticates the 70-byte display.

Only ABI success can save the 32-byte master. The separate Keystore-backed
slot is scoped to canonical origin and vault. Under the same worker lock, an
existing canonical 32-byte value must match via `MessageDigest.isEqual`;
conflicting and malformed records are not replaced. The pinned service's
empty result counts as absence only if its private entry also does not exist.
The lock covers cooperating worker processes; it is not a defense against
other code running under the app UID. Mutable caller buffers are wiped best
effort; platform/JVM/JCA and filesystem copies are not guaranteed erasable.

## Driver protocol

The parent owns the disposable Blood server, generated vault recovery key,
owner approval and exact Mac IPv4 loopback listener. This harness provisions
none of those. Use private stdin/stdout pipes, never a terminal or secrets in
arguments/environment:

```sh
bash blood-client/mobile/android/build.sh --vault --offline
# Use the APK path printed by this build; select unused console and adb ports.
bash blood-client/mobile/android/accept.sh --vault --live-loopback-port "$PORT" \
  --vault-id "$VAULT_UUID" "$APK" 5584 15064
```

1. On `READY: send disposable password`, write 1–1024 UTF-8 password bytes
   followed by LF (no NUL, CR or embedded LF) and flush within 60 seconds.
2. On `PENDING <device-uuid>`, match the exact UUID and Android platform in the
   fixture and complete private owner approval. Before emitting this marker
   the worker required the pending GET to return 401 and the slot to stay absent.
3. Within 300 seconds, write `APPROVED <device-uuid>\n` verbatim, and require
   the same marker back. The marker is from a fresh target process that
   replayed the saved enrollment, tried the known synthetic wrong display,
   and checked that the slot remained absent.
4. On `READY: send recovery key`, write the exact 70 ASCII display bytes plus
   LF and flush within 60 seconds. Use a newly generated fixture key, not the
   synthetic all-zero key. The test-only `run-as` helper receives bytes via
   non-PTY stdin and writes a separate mode-0600 one-shot file in the target
   sandbox. The native reader checks type, UID, link count, mode and length,
   unlinks before reading, and refuses to unlock over a preexisting slot.
5. Require `RECOVERED <vault-uuid>` and exit 0. The runner removes and verifies
   the adb reverse mapping, force-stops the target and checks that it is gone,
   then runs the offline phase. This separate process only checks Keystore
   presence in the expected slot and absence for another origin and vault.

Only validated IDs and process markers are retained from live instrumentation.
Cleanup verifies one-shot file absence, uninstalls the APKs and deletes the
owned AVD/adb home; hard kill or host failure can interrupt cleanup. The parent
owns teardown of its fixture and forward.

## Local verification

Apple Silicon macOS, Blood 0.0.23 (`d1b78d0b`), API 37 arm64 emulator, pinned
already-realized SDK/NDK. No new tools or SDK license steps were used.

- The `--vault` build above passed (`vault-build.UwlvV543`). Signed APKs and
  AArch64 `librecovery.so` / `librecovery_jni.so` exports were checked by the build.
- The acceptance command above ran with `PORT=56792`, `VAULT_UUID=123e4567-e89b-42d3-a456-426614174000`,
  and that build's `build/outputs/apk/debug/NanosyncDiscovery-debug.apk`.
  A private Python HTTP mock used the pre-existing `RecoveryCheck.kt` vector
  and synthetic password/session. It required the exact host, bearer and vault
  header; no cookies or GET body; one password POST; two byte-identical
  enrollment POSTs; one pending GET (401); and two approved GETs. The expected
  handshake, wrong-key/no-slot check, mapping removal, and offline verification
  all passed (PIDs 2778 → 3088 → 3443 → 3729; exit 0). The mock checked runner
  output and retained logs for secret non-echo. Sanitized records:
  `.cache/mobile-android/vault-mock.log` and `accept.pVLsNFNO/` under that directory.
- Rebuilt the four baselines with `bash blood-client/mobile/android/build.sh --offline`
  and with `--discovery`, `--enrollment`, `--recovery` before `--offline`.
  Ran `bash blood-client/mobile/android/accept.sh [MODE] "$APK" 5576 15076`
  using each matching mode and freshly built APK. All exited 0 and verified
  cleanup: preview `accept.0f48SnED`, discovery `accept.rrMGUm3a`, enrollment
  `accept.J7ux8yoO`, and recovery `accept.giyWz2Qp` under `.cache/mobile-android/`.
- `for file in blood-client/mobile/android/{build,accept,discovery/build}.sh; do bash -n "$file"; done`
  and `git diff --check` passed. Kotlin and shell are outside Codehygiene's scope.

## Live Blood verification

The independent run rebuilt the same APK hashes under `vault-build.8wjbrcyr`.
A fresh disposable Blood server at `6eb39b9` on `minibox-one` created the test
vault via `server vaults create --recovery-output`. The driver used a generated
owner password and consumed the private recovery file over the existing
strict-host-key-checked SSH connection into a private pipe. It did not print
credentials or pass them in arguments. The server bound Linux loopback `58103`,
forwarded only to Mac loopback `56993` and the owned emulator's adb reverse.

On the owned API 37 arm64 emulator, the native phases used distinct PIDs
`2743 → 3199 → 3666 → 3811`. The check required pending recovery-wrap access
to fail with 401 and leave no key, approved the exact enrollment UUID via
private owner stdin, and verified wrong-display rejection before the correct
display unlocked the live wrap. The runner verified the reverse mapping absent
before the last offline process reloaded the scoped Keystore-backed key. The
runner exited 0. The standalone synthetic enrollment regression also passed
after the transport changes.

Logs: `.cache/mobile-android/accept.GvarE0VY/` and
`.cache/mobile-android/live-vault-review.log`. The generic driver's key-reload
message uses the iOS term “Keychain”; the Android check uses the pinned
Keystore-backed store. The test APKs were uninstalled, the emulator and private
adb were reaped, their private AVD removed, and the tunnel closed. The Linux
fixture exited cleanly, released its lease, and its scratch state was removed.
All owned loopback ports were free afterward.

This is live vault recovery plus offline key reload, not file sync. No physical
device, production TLS endpoint, power-loss recovery, release, or deliberately
prepopulated vault-slot conflict/corruption was tested.

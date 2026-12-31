# Standalone Android enrollment worker — owned arm64 AVD

[`android/enrollment`](android/enrollment/) is a native Kotlin worker, not a UI
or production integration. The default Blood preview and legacy Android app
are unchanged. Reviewed the [macOS handoff](../MACOS-HANDOFF.md),
[mobile inventory](inventory.md), [iOS worker and evidence](ios-enrollment-evidence.md),
[legacy Android storage](../../apps/android/app/src/main/java/org/nanosync/mobile/AppStore.java)
and [enrollment/transport](../../apps/android/app/src/main/java/org/nanosync/mobile/SyncCoordinator.java),
and the Blood [auth wire](../server-storage/auth_wire.blood),
[password](../server-storage/password.blood) and [enrollment](../server-storage/enrollment.blood).

## Contract

- Native `start(password, deviceName)` or passwordless `resume()` returns only
  the device UUID and pending/approved/denied/expired status. There is no frame,
  ordinary-preference, logging or argv path for password, bearer or fingerprint.
- Origin-scoped platform HTTP/TLS sends only `POST /v1/auth/password` (no bearer)
  and `POST /v1/auth/enrollments` (saved bearer). No caller-defined paths or
  redirects. Requests use fixed-length streaming, no proxy or cache, and refuse
  a process-wide cookie handler. Without cellular opt-in, HTTPS requires an
  active Wi-Fi network (no cellular/VPN) and binds the connection to it; the
  embedding app needs `INTERNET` and, for this policy, `ACCESS_NETWORK_STATE`.
  The only cleartext exception is exact `http://127.0.0.1:<explicit-port>` in
  a debuggable app with the platform network policy also permitting it. The
  exception is used only by the opt-in test build; no release config changed.
- Requests are capped at 2 KiB, success bodies at 4 KiB even without a declared
  length. Password requires HTTP 200, JSON v1, `authenticated`, a canonical
  32-byte base64url token and a safe nonnegative integer expiry. Enrollment
  requires JSON v1, the exact saved UUID and HTTP 200 for approved or 202 for
  the other known statuses. HTTP 401 is a failure, not a password refresh or
  inferred approval.
- [Pinned Blood Mobile `Services.kt`](https://github.com/FireSquid6/blood-mobile/blob/3a38d458aedd8ffe67a973c8a4335eb111914897/platforms/android/src/main/java/dev/blood/mobile/Services.kt)
  `secure.put/get` stores one record keyed by canonical origin. The service
  uses Android Keystore AES-GCM with key-bound associated data and atomically
  moves an encrypted, synced staging file into the app's no-backup directory.
  A nonblocking app-private file lock plus an in-process guard make the worker's
  read-before-put add-only across worker instances and cooperating app processes.
  The record holds the origin, session and **encoded request bytes**. Save must
  complete before the worker sends the first enrollment POST. Resume validates
  the record and sends those exact bytes without regenerating identity or
  refreshing the session. An unreadable record is not treated as missing.

## Observed verification

From this checkout on Apple Silicon macOS with the existing pinned SDK/NDK and
Blood 0.0.23, ran:

```sh
bash blood-client/mobile/android/build.sh --enrollment --offline
bash blood-client/mobile/android/accept.sh --enrollment \
  "$PWD/.cache/mobile-android/discovery-build.wfKthbUF/build/outputs/apk/debug/NanosyncDiscovery-debug.apk"
```

For a rerun, use the new APK path printed by the build. Both commands exited 0.
The APKs were signed with the existing debug path; packaged native libraries
were checked as AArch64. SDK API 37 on emulator 37.2.13.0 (`16740729`); private
`NanosyncEnrollment_cr59Ts2I` / `emulator-5580`, private adb port `15059`.

- **Start process (guest PID 2410):** validated scope (including a non-debug
  context, missing/mismatched port and lookalike origins), input bounds,
  bad auth version/expiry, concurrent and duplicate starts, and a real
  `secure.put` failure created after the password response was requested.
  The guest fixture saw exactly four password POSTs and one enrollment POST;
  the latter arrived after an encrypted record was present and the fixture
  closed the connection without sending any reply. No resume ran before
  process termination.
- **Fresh OS process (guest PID 2843):** `am force-stop` and a process-list
  check separated instrumentation invocations without clearing app data.
  The re-bound guest fixture checked the SHA-256 of the complete POST body
  against phase one's digest (including the exact UUID) and compared the
  bearer to the same synthetic session. It saw 16 replays, zero password POSTs,
  no cookies and no redirect follow. The worker rejected wrong origin, a
  duplicate start, truncated response, wrong UUID/version/status or HTTP
  pairing, redirect, oversized declared and undeclared bodies, wrong MIME,
  invalid UTF-8 and HTTP 401. It accepted pending, approved, denied and expired,
  including a 4 KiB reply with no declared length. One additional **worker
  instance in this second process** performed the final pending replay; this
  instance check is distinct from the process restart. A corrupted ciphertext
  failed closed on `start` and `resume` and was not replaced.
- **Cleanup:** both listeners closed and their threads joined; owned APKs
  uninstalled, emulator PID `23452` and isolated adb PID `23446` reaped, private
  AVD/adb home deleted, and console/ADB ports `5580`, `5581`, `15059` no longer
  listening. Sanitized logs: `.cache/mobile-android/accept.cr59Ts2I/`
  (`enrollment-start.log`, `process.log`, `enrollment-resume.log`, `cleanup.log`).
  No host fixture, SSH or adb reverse participated. `bash -n` on all changed
  scripts and `git diff --check` passed; Codehygiene does not support Kotlin or
  shell.

The independent rerun (`discovery-build.Pn1gY6Kq`, `accept.1qQ57S5w`)
reproduced both APK hashes, the lost reply followed by passwordless replay in a
different PID (`2384` → `2599`), corruption rejection, and clean removal of both
packages and the private AVD. Ports `5576`, `5577`, and `15077` were free again.
The default and discovery-only APKs also rebuilt offline with the same hashes
as their pre-enrollment builds.

## Optional live enrollment and approval handshake

Use the APK built by `build.sh --enrollment --offline`. From the checkout,
spawn this command with stdin and stdout pipes (no TTY). Use a free even
emulator console port and a separate free private adb server port:

```sh
bash blood-client/mobile/android/accept.sh --enrollment --live-loopback-port "$PORT" \
  "$APK" 5584 15063
```

`PORT` must be canonical decimal (1–65535); the driver already owns the
exact `127.0.0.1:PORT` listener and knows that it leads only to its private,
disposable Blood fixture. The harness does not provision or authenticate the
forward, administer the server, or approve requests. Never use personal or
reusable credentials or a shared listener. The reverse mapping is created
with `--no-rebind` on the owned arm64 AVD and the instrumented worker gets
only that exact debug loopback port.

1. On `READY: send disposable password`, write and flush the generated
   fixture password followed by LF (1–1024 UTF-8 bytes, no NUL, CR, or embedded
   LF; deadline 60 seconds). Android receives it via non-PTY `adb shell -T
   run-as` as stdin data, not shell source, arguments, or environment. An
   entry point in the installed test APK creates a mode-0600 one-shot file in
   the instrumented target's private sandbox with `O_EXCL | O_NOFOLLOW`.
   Instrumentation opens without following links, validates regular file,
   UID, link count, mode and length, removes the path before reading, and
   calls `start` once. No credential or bearer is emitted in instrumentation
   output, logcat, or frames.
2. On `PENDING <uuid>`, require the only pending request in the isolated Blood
   fixture to match that exact lowercase v4 UUID and platform `android`.
   Complete **private owner approval** of that request on the server before
   replying. The target has already been force-stopped and checked absent;
   the harness exports no verification code.
3. Within 300 seconds after `PENDING`, write and flush `APPROVED <uuid>` plus
   LF with exactly that UUID. This is only a driver confirmation. A fresh
   target process calls passwordless `resume()` once. Require stdout
   `APPROVED <uuid>` with the same UUID, `PASS: live Android enrollment
   (fresh process; cleanup verified)`, and exit status 0. No polling or
   automatic retry.

Only validated UUID/PID markers are saved from live instrumentation. The
runner checks consumption on success and removes any leftover file on
failure. `cleanup.log` verifies adb reverse removal, uninstalls the two APKs,
reaps the owned emulator and private adb, deletes their private home, and
checks their listener ports. Closing the driver pipe aborts the handshake;
forced kill or host failure can interrupt cleanup. The driver owns teardown
of its fixture and forward.

### Local handshake rehearsal

Rebuilt offline (`discovery-build.MreWpg4x`) and reran synthetic enrollment
(`accept.9fd7Zuhy`, guest PID 2502 → 2812, exit 0). A local HTTP mock, not Blood
or a tunnel, verified one password POST with a generated UTF-8 and shell
metacharacter input, then two byte-identical enrollment POSTs with the same
bearer. It returned 202 pending, then 200 approved after the driver's exact
confirmation (guest PID 2770 → 2994, `accept.HU12Hisa`, exit 0). A wrong UUID
produced no resume POST (`accept.4zwb8bUN`); NUL input produced no traffic
(`accept.C4wCItQY`) and verified the one-shot file absent. Both negative runs
exited 1; all three verified reverse and private AVD/adb cleanup. The driver
checked that the generated credentials did not appear in runner output or
retained logs. Noncanonical/out-of-range ports and non-pipe stdin were rejected
before AVD creation. Evidence paths are under `.cache/mobile-android/`.

### Verified live Blood approval and restart

Built and initialized the disposable server at `bc7358e` on `minibox-one` with
Blood 0.0.23 and the [pinned Linux fixture commands](mac-server-evidence.md#linux-fallback-for-the-test-fixture-only).
The driver generated a disposable password and sent setup through
`--disposable-owner` stdin. It forwarded Mac loopback port `54454` to Linux
loopback `58243` over the authorized private SSH peer with strict host-key
checking and confirmed health before starting the test. The owned API 37 arm64
AVD used `adb reverse --no-rebind tcp:54454 tcp:54454`.

With the APKs rebuilt offline at `discovery-build.YCleBgDe`, guest PID `2861`
enrolled and returned a pending UUID. The driver matched the fixture's sole
pending request by UUID and platform, approved it through private local owner
stdin, and returned the exact confirmation. After force-stop, fresh guest PID
`3220` used the Keystore-backed record to resume without a password and received
`approved` for the same UUID. The run exited 0. Sanitized markers and guest PIDs
are in `.cache/mobile-android/accept.QWnFo1v5/`; the driver's log is
`.cache/mobile-android/live-enrollment-review.log`.

Cleanup verified the reverse mapping absent, uninstalled both test packages,
reaped the emulator and private adb server, and removed their scratch home.
Closed the SSH tunnel; the Linux server exited cleanly and released its lease,
then the private fixture was deleted. The mapped and server ports no longer
listened. Only disposable input was used; no verification-code UI was exercised.

This is emulator process-restart evidence, not power-loss evidence. No TLS
endpoint, release APK, physical device, app UI, approved credential handoff to
sync, migration, explicit remove/re-enroll or vault work was tested.

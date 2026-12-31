# iOS native enrollment worker — isolated restart check

Scope: a standalone Swift worker and simulator fixture under
[`ios/enrollment/`](ios/enrollment/). Nothing links the worker into the Blood
preview or the legacy app yet. No pins, app targets or release defaults changed.

## Contract

- Native callers construct `EnrollmentWorker` with a user-selected origin and
  call `start(password:deviceName:)` once or `resume()` without credentials.
  Only the device UUID and reply status leave the worker. No password, session,
  fingerprint or token is returned in a frame, stored in ordinary preferences,
  logged, or passed via argv. A verification-code UI is not part of this slice.
- The only requests are `POST /v1/auth/password` (no bearer) and
  `POST /v1/auth/enrollments` with the bearer for that same origin. The worker
  builds URLs itself and accepts no caller-supplied path, arbitrary HTTP effect,
  response-supplied destination or custom headers. HTTPS uses platform TLS/ATS;
  no trust override, cookies, stored HTTP credentials, or redirects. An explicit
  IPv4 loopback port permits exactly `http://127.0.0.1:<port>` only in a DEBUG
  simulator build. No ATS exception was added to the worker or the fixture.
- Password replies require HTTP 200, JSON, version 1, `authenticated`, a safe
  integer expiry and a canonical 32-byte base64url session token. Enrollment
  replies require JSON, version 1 and the exact device ID: HTTP 202 for pending
  (or a replay reporting denied/expired), HTTP 200 for approved, as in the Blood
  and legacy server implementations. An observed status is not approval
  integration. In particular, 401 is reported, not presumed approved or retried
  with a new password. Request bodies are capped at 2 KiB; success responses at
  4 KiB, including an incremental cap when Content-Length is absent.
- One add-only, non-synchronizing `AfterFirstUnlockThisDeviceOnly` Keychain item
  per canonical origin holds the session, origin, and exact encoded enrollment
  request (UUID, fingerprint, display name, and wire version/platform fields).
  If the write fails, no enrollment POST is sent. A new process reads the same
  item and sends the saved bytes; it does not generate a new identity or refresh
  a session. An existing item prevents a new password exchange on that worker.
  This is a process-restart claim, not a power-loss guarantee.

Reviewed the [macOS handoff](../MACOS-HANDOFF.md), [mobile inventory](inventory.md),
[live discovery evidence](live-discovery-evidence.md), legacy
[`Client.swift`](../../apps/ios/Sources/Client.swift) enrollment/Secrets and
[`Transport.swift`](../../apps/ios/Sources/Transport.swift), the
[daemon ordering](../daemon/enrollment.blood),
[Blood enrollment](../server-storage/enrollment.blood) and
[password replies](../server-storage/password.blood), and the
[legacy response contracts](../../packages/protocol/src/auth.ts). The pinned
Blood Mobile revision `3a38d458aedd8ffe67a973c8a4335eb111914897` supplies generic
Swift HTTP/secure effects. This worker uses narrow `URLSession`/Keychain calls
instead: it can check the exact response URL, MIME and length, and make a single
add-only Keychain write without routing credentials through generic effects.
The standalone app fixture follows upstream `tests/services/ios.sh`'s
simulator-only application-identifier entitlement and local ad-hoc signing
(`codesign -s -`, no signing identity).

## Rerun and observed result

From the repository root on Apple Silicon with Xcode and an installed iOS 27.2
simulator runtime:

```sh
python3 blood-client/mobile/ios/enrollment/check.py
uv run --offline --with numpy "$HOME/.pi/agent/skills/codehygiene/__init__.py" \
  blood-client/mobile/ios/enrollment/check.py --check --no-color
```

Passed on Xcode 27.3 (`27C47`) with arm64 iOS 18 deployment target / iOS 27.2
runtime on a privately created iPhone 17 simulator
(`118BF941-CDC1-4329-BD8E-E194AFB11488`). The runner compiled Swift 6 with
warnings as errors: device DEBUG **typecheck only**, plus optimized non-DEBUG
and DEBUG simulator apps. The non-DEBUG app refused the opted-in HTTP origin
without touching the fixture. DEBUG rejected lookalikes, mismatched opt-ins,
userinfo, paths, query and fragment. A private ephemeral `127.0.0.1` fixture
checked method/path/headers, synthetic credential shape, and replay bytes.

The fixture received the first complete enrollment POST, terminated that app
with `simctl terminate` **without replying**, and only then allowed the next
launch. The second process used genuine simulator Keychain with the same bundle
ID; a wrong origin found nothing and a duplicate `start` did not reauthenticate.
The fixture saw exactly six password POSTs (including negative cases, all in
process one) and twelve byte-identical enrollment POSTs with the same bearer.
The retries rejected a truncated response, wrong device ID, wrong version,
unrecognized status, wrong HTTP/status pairing, redirect, both declared and
undeclared oversized responses, wrong MIME, and HTTP 401; the final 202 was
accepted. The fixture saw no cookie, password-route bearer, or redirect follow.
It closed its listener; the runner deleted its simulator and verified its
private device set empty before removing scratch files. Codehygiene 0.5.0
reported no squiggles on the Python runner after readability cleanup; Swift is
not covered by that tool.

The independent Mac rerun passed with a different owned iPhone 17 simulator
(`EE787900-2B84-4A35-8D9C-AD5C6A1D74AE`), verified the same process boundary and
replay results, closed the listener, and removed the private device set.

For the next native check, a separate **Linux-host-only** rehearsal used the
pinned Blood preview at `ee5b55e` on `minibox-one`. In a fresh private loopback
fixture, setup took a generated disposable password via `--disposable-owner`
stdin. The host verified password exchange, exact enrollment replay while pending
and after local approval, status, and `/v1/vaults` rejection before approval and
authorization afterward. It then stopped the fixture, verified lease release, and
removed scratch. No secrets were printed or passed in argv. No simulator or
tunnel participated in that rehearsal.

## Optional disposable Blood fixture run

On the same Mac/Xcode setup, start the runner from an external driver with
`python3 blood-client/mobile/ios/enrollment/check.py --live-port PORT`. Use a
canonical decimal port (1–65535, no leading zeroes). The driver must already
control the authorized disposable Blood fixture and know that the exact
`127.0.0.1:PORT` listener leads only to that fixture. The runner does not
provision or authenticate a forward, select a server, or send owner approvals.
Do not use reusable credentials or a shared listener.

Use a child process with stdin and stdout pipes (no TTY, file redirection, or
credential arguments/environment). Read stdout by line and keep stdin open:

1. On `READY: send disposable password`, write and flush the generated fixture
   password as 1–1024 UTF-8 bytes followed by LF (no NUL, CR, or embedded LF).
   The runner waits up to 60 seconds for this line.
2. Wait for `PENDING <uuid>` with the canonical lowercase v4 enrollment UUID.
   The first app process has called `start` once and exited. The driver must
   identify this exact pending request on its isolated fixture and complete
   owner approval there. No verification code is exported by this harness.
3. Only after the owner operation succeeds, write and flush the ASCII line
   `APPROVED <uuid>\n` with that exact UUID (within 300 seconds after `PENDING`).
   This line does not approve anything on the server. The runner launches a
   fresh process, which calls `resume()` once without a password and checks
   for an approved reply with the same UUID. Require `APPROVED <uuid>` on
   stdout **and a zero runner exit status**; a cleanup failure is not a pass.

Live mode installs only the standalone DEBUG simulator app in a newly created
private device set. The runner exclusively creates a mode-0600 password file
inside the new app data container; native Check opens it without following
links, checks owner/type/mode/link count, and unlinks it before reading. No
app console stream is forwarded; only validated enrollment UUID markers are
emitted. There is no polling or automatic retry and deadlines only bound hangs.
The runner removes leftover input on failure, deletes the simulator, and
checks the private device set is empty. A forced kill or host crash can interrupt
cleanup; the driver owns any follow-up cleanup of the fixture and its listener.

Rechecked on Xcode 27.3 (`27C47`) / iOS 27.2: the default synthetic suite
passed. A local two-phase HTTP mock saw one password POST followed by two
byte-identical enrollment POSTs with the same bearer, returning 202 pending
then 200 approved after the driver's explicit confirmation. A separate run
sent a different UUID and got no resume POST; both runs verified the private
simulator set empty. Malformed port/options and non-pipe stdin were rejected
before simulator creation. No real Blood fixture or tunnel was used in these
checks.

## Verified live approval and restart

On `minibox-one`, built the disposable Blood server from `3bd1c8e` with the
[pinned Linux fixture commands](mac-server-evidence.md#linux-fallback-for-the-test-fixture-only).
Set the generated password using `--disposable-owner` with `setup` on stdin,
started the fixture on Linux loopback port `52445`, and forwarded Mac loopback
port `52864` through the strict-host-key-checked private SSH peer. A Mac health
probe confirmed the tunnel before starting the standalone iOS runner.

The runner passed the generated password via the private one-shot input path.
The first process returned a pending UUID. The external driver queried the
fixture with `--disposable-owner` `pending`, required its only pending request
to match the simulator UUID and `ios` platform, and approved that exact UUID
with `decide` on stdin. A fresh iOS process resumed from Keychain without a
password and returned `approved` for the same UUID. This automation was scoped
to a one-client disposable fixture; it did not test user verification-code UI.

The run exited 0, consumed its password input, deleted the private simulator and
verified its device set was empty. The owned tunnel was closed and the Linux
fixture exited 0, released `.sync-owner`, and was deleted with its private state.
Neither port was still listening. Sanitized local log:
`.cache/mobile-platform/live-ios-enrollment.log`.

## Still open

The live-mode handshake is a standalone acceptance path, not app integration.
Runtime TLS, signing identity and license changes, physical device checks, and
production work remain outside this slice. Native credential entry, approval
polling and approved-session handoff, explicit cleanup/re-enrollment, and vault
recovery remain open.
Legacy Keychain migration, app network-policy parity, and mobile shared-engine
sync remain separate work.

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

## Still open

No live **mobile** authentication, runtime TLS, signing identity or license changes,
personal device checks, or production work. Next: connect the native worker to a
disposable live fixture; integrate native credential entry, approval polling and
approved-session handoff, explicit cleanup/re-enrollment, and vault recovery.
Legacy Keychain migration, app network-policy parity, and mobile shared-engine
sync remain separate work.

# t41 — Android bridge native secure entry

Opt-in after `32420bd`. This is the installed debug bridge on an owned arm64
AVD, not a preview/default, production, or physical-device change. The pinned
Compose renderer, reducer, `mobile_dispatch` ABI and iOS template are
unchanged. `--bridge-sync` still runs the original private-input bridge proof;
standalone onboarding still uses its original one-shot worker input.

## Boundary

- The validated empty-argument effect opens a native `AlertDialog` and password
  `EditText` only for enrollment and recovery. The native field always masks
  its contents, disables view saving, undo, autofill, content capture, text
  selection/clipboard actions, suggestions and IME readback. The dialog uses
  `FLAG_SECURE`. Accessibility keeps the nonsecret prompt, field label and
  buttons; field node text/selection and text-change echo are suppressed.
- Submit checks the visible native bounds and the input bounds (printable
  ASCII, at most 1,024 password or 70 recovery characters). The field clears,
  loses focus and detaches before an active Activity can hand the mutable
  input directly to the off-main native worker. Cancel or pause dismisses and
  discards the field; pause cancels the submitted job. This does not undo a
  request already in flight. The shared worker retains its bounded requests.
  Mutable buffers are cleared best effort; Android/managed/HTTP copies are
  transient, not a secure-memory or erasure guarantee.
- The worker reuses scoped enrollment, Android Keystore recovery, the private
  replica lock/binding, and the shared live sync pass. Only fixed results cross
  the bridge. Neither input goes into the Blood event, frame, effect args or
  snapshot, Compose state, prefs or replica binding. Transport and audit
  patterns go over stdin, never via argv or environment. The guest checks
  the input path is absent after each phase. The app-private scan uses the
  transport as a positive control, then scans regular data in place after the
  app stops. It and the captured instrumentation/guest PID log checks found
  neither input in raw or base64 form. No secure-store files were exported.
- **Native value injection is not the gesture.** Instrumentation consumes and
  unlinks the existing private driver file, fills only the `EditText` on the
  UI thread and checks mask/accessibility and that the worker has not run.
  It then separately injects touchscreen DOWN/UP at the visible native submit
  button, not a programmatic click. The existing Compose Run button uses the
  same UiAutomation tap. No keyboard gesture was simulated or claimed.

## Reproduce

Apple Silicon macOS 27.2.1 (`26B131`), Blood 0.0.23 (`d1b78d0b`, store
`ce5d0f30`), Blood Mobile `3a38d458aedd8ffe67a973c8a4335eb111914897`, Gradle
9.8.2, SDK/AVD API 37, Build Tools 36.0.0, NDK 28.2.13676358. Use the supplied
archives and private Linux binaries built from `32420bd`. The existing runner
requires strict IPv4 loopback SSH and a single owned `adb reverse --no-rebind`
mapping. No SDK, license, account, or signing configuration changes.

```sh
umask 077
export NIX_CONFIG='experimental-features = nix-command flakes'
android=blood-client/mobile/android
mkdir -p .cache/mobile-platform
out=$(mktemp -d /private/tmp/android-secure-build.XXXXXXXX)
trap 'rm -rf -- "$out"' EXIT
bash "$android/live-sync/build.sh" "$out" "$LIBUNISTRING_ARCHIVE" \
  "$SQLITE_ARCHIVE" "$HOME/.gradle/caches" --bridge-sync
python3 -B "$android/onboarding-sync/accept.py" "$out" "$ANDROID_LIVE_TOOLS" \
  5568 15072 --secure-entry .cache/mobile-platform/android-secure-t41.png
# Use --bridge-sync with a different capture path for the original route.
```

| Input or APK | SHA-256 |
|---|---|
| libunistring 1.4.2 | `e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8` |
| SQLite 3.53.3 | `bb80bf8a3bffc19241ce8aba5a4bc74e9c3980013cb0b5f0f0976a99516942af` |
| Linux `server` | `fd34cec0efdec2a2f0172280112c211fdad1a9e71176849e5021a3efccb08279` |
| Linux `nanosync` | `06a64b665f988cc7d64c88be0d91f6d5cc3e25f85a50851ad5a008af57745024` |
| Installed bridge app APK | `ac67cccd9594d4f56a5556d47bd39cff8c2f1eb975a9d4084f7ea942af8f6e68` |
| Installed bridge test APK | `2422544839ed6a99587f3e26c0a0fe6695dee5080e29580267589ce8eb620605` |

## Installed results

Owned `NanosyncUnicode_nNATnL3J` (`emulator-5568`, adb `15072`), API 37
`arm64-v8a`. Each row was a fresh guest process with three accepted JNI
packets (initial, start, completion).

| PID | Observed result |
|---:|---|
| 2669 | Empty submit refused: worker not invoked, no binding, no session, enrollment or noninitial device, and unchanged sequence-1 server head. |
| 3660 | Native password submit: pending; Keystore readback before POST; unapproved recovery refused (401), no key. |
| 4144 | Passwordless approved replay; correctly shaped wrong recovery rejected, no key. |
| 4243 | Native recovery submit unlocked the live wrap and stored the scoped key. |
| 4338 | No input supplied: scoped Keystore session/master published through the shared sync pass. |

Live/head/journal/server checks matched `2/17ba30c9-a7e4-4788-96a6-52c57155a865`
with sequence-1 parent/observed head `eb67c508-ce13-4deb-8f61-34780ab6f453`.
Read-only server SQLite proved one Android session, approved enrollment and
publication by the same device, with exact manifest/chunk references. The
shared pass verified ordered chunks `a4ed9bcbc5bb387993654500d572f96501e7d791cabd445499c3708844d41886`
and `63d9a1a6825c8c3d0bdd56542f1bc14219651814d850f5b7628b4526b76d8fae`
(4,194,304 and 12,345 bytes). The clean journal matched all 4,206,649 fixture
bytes, SHA-256 `a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.
The inspected 320×640 screenshot shows only the published Compose frame; no
entry screen was captured. SHA-256:
`527a5299e0ced5d9e3d3309b386b24f97de1998416ee4c011b510d936b3fcfd0`.

The build passed the scratch reducer test, Blood check/lint, arm64 cross-build,
offline Gradle APK assembly/signature and ELF checks; the installed build has
the same verified native libraries and byte-identical pinned `MobileScreen.kt`.
Host mobile tests (7 VM, 7 native), check/lint and `check_host.py` with a freshly
built host cdylib passed. Bash syntax, ShellCheck `-x`, Python AST, scoped
Codehygiene and `git diff --check` passed. Original `--bridge-sync` reran all
four phases with the final APKs. Standalone `--onboarding` built and ran all
five phases, including its fresh unchanged reopen. The unchanged default
read-only route and iOS were not rebuilt or rerun in this slice.

Cleanup verified reverse `tcp:61340` absent, uninstalled the app/test and
private guest state, reaped emulator `21286`/adb `21281` and removed the private
AVD, snapshots and SSH control scratch. Mac `61340` and Linux `56505` closed;
server `926979` exited 0, released its lease, and its fixture copy was removed.
A second secure run on `NanosyncUnicode_HXlIwy43` reproduced the refusal,
both native submits, non-leak scans and publication on a fresh fixture, and
closed Mac/Linux ports `61914/48851`. The bridge regression and standalone run
independently cleaned up and closed their port pairs `61651/53857` and
`60550/53969`. Build scratch was removed and supplied inputs were left
untouched. Ignored artifacts are in `.cache/mobile-platform/`:
`android-secure-t41-run.log`, `android-secure-t41.png`, and
`android-secure-t41-{repeat,regression,standalone,build,final-build,host}.log`.

Independent source rebuild and installed rerun on `NanosyncUnicode_Y3CIv9Ws`
(`emulator-5562`, private adb `15069`) reproduced the refusal, both native
submissions, the wrong-key rejection, the non-leak scans, and the exact live
publication with a clean journal. The inspected capture showed only the redacted
published frame. Reverse, guest, local scratch and server fixture were removed;
Mac/Linux ports `62248/59431` and the guest control ports were closed. Artifacts:
`.cache/mobile-platform/android-secure-independent.{log,png}`.

Not certified: physical touch or keyboard entry, backgrounding on actual
hardware, full OS/IME telemetry, external folders, or production integration.

# Opt-in iOS simulator live shared replica proof

`ios/live-sync` calls the real `nanosync_replica.sync_replica` in a native
SwiftUI simulator app, from a synchronous non-main worker. It links the existing
iOS HTTP and CryptoKit providers, pinned libunistring 1.4.2, SDK SQLite via the
unchanged shim, and the shared Darwin no-replace/exchange install adapter. The
scratch Blood workspace only changes where native shims are linked. No shared
behavior, production route, defaults, or pins change.

The app uses two app-private, app-managed roots under its private Library. There
is no exported folder selector, file sharing, external writer, or callback
that can mutate the namespace during a pass. The worker takes an exclusive
nonblocking lease on its existing Library anchor before any proof writes and
checks that a second descriptor cannot acquire the lease. It opens components
without following symlinks, checks canonical descriptor paths and the current
relative bindings, and persists only nonsecret UUID handles, device/inode/birth
identities and route/device metadata. The opaque handles stay in the native
private records. Only this trusted worker lends the verified root/journal paths
and a same-volume borrowed stage descriptor to Blood. This is not a claim about
path-based writes into security-scoped, provider-managed, shared, or externally
modifiable folders.

The driver creates a random disposable server password and approves two real,
distinct device sessions by exact ID through the owner stdin operation. The
provisioned recovery display is unlinked on the server before being read over
the strict SSH connection. Each new app process consumes and unlinks a freshly
created private mode-0600, single-link bootstrap file in its owned simulator
container. It checks owner/type/mode/link count, then uses the existing native
Blood/CryptoKit recovery ABI to obtain the master; scoped bearer and recovery
material are never persisted in the binding and never passed in arguments,
environment, UI or logs. Owned mutable buffers are wiped best effort; Python,
Foundation, Swift, Blood and filesystem copies are not guaranteed erasable.
This is disposable synthetic bootstrap, **not** app-integrated enrollment or
Keychain retention. Those standalone workflows were verified separately in
[iOS live vault recovery](ios-live-vault-evidence.md).

## Reproduce

From the checkout root on Apple Silicon with Blood 0.0.23, Xcode 27.3,
iOS 27.2 simulator runtime, the locally available hash-verified pinned
libunistring source archive, and the approved strict SSH config. The tools
directory holds the clean `a71ee5b` Linux `nanosync_server_preview` and
`nanosync_cli` binaries (named `server` and `nanosync`, respectively). It is
read-only input to the proof; the runner copies into its own mktemp fixture.

```sh
umask 077
python3 -B blood-client/mobile/ios/live-sync/accept.py \
  "${LIBUNISTRING_ARCHIVE:?provide the pinned local source archive}" \
  "${IOS_LIVE_TOOLS:?provide the private minibox-one binaries directory}"
bash -n blood-client/mobile/ios/live-sync/build.sh
git diff --check
```

The driver uses `--disposable-init`, `--disposable-owner` (stdin),
`server vaults create --recovery-output`, and `--disposable-existing --port 0`
on `minibox-one`. The Mac connection is a temporary IPv4 loopback `ssh -F
~/.ssh/herdr-onboard/config -o StrictHostKeyChecking=yes` forward to the Linux
IPv4 loopback only, with no reverse tunnel. The driver owns a new private
`simctl --set` and three independent native launches. It requires the shared
authenticated manifest to contain exactly one file, two ordered distinct
chunks of 4,194,304 and 12,345 bytes, and the exact revision and content hash.
It checks native file bytes independently, both applied/accepted journals,
expected observed heads, absence of pending proposal/apply work, rejection of
head rollback and a same-sequence fork, and wrong-device refusal on reopen.
A writer's observed head initially remains at genesis after accepting and
applying its own publication; its next unchanged pass records the new head.

## Live result and cleanup

Clean run: Blood 0.0.23 `d1b78d0b`, Xcode 27.3 `27C47`, Mach-O arm64
`IOSSIMULATOR`, minimum 18.0, SDK 27.3. Scratch `blood check`, Blood lint
(0 findings), and static build passed. `vtool`, `otool`, and `nm` verified the
simulator target, SDK `libsqlite3.dylib`, CryptoKit, and the actual HTTP,
Unicode, install, recovery, and prefixed Blood runtime symbols; no curl or
OpenSSL imports. The command ran a native app on owned iPhone 17 simulator
`64ED81D0-F9A6-4A2D-86F4-2AD0F46768E2`, runtime iOS 27.2.

- PID `1196` uploaded `Étage.bin` from the writer, PID `3421` applied it to
  the empty reader, and fresh PID `4015` reopened both and returned `Unchanged`.
- Head stayed at sequence `2`, revision `17ba30c9-a7e4-4788-96a6-52c57155a865`.
  Both roots verified 4,206,649 bytes, SHA-256
  `a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567`.
  This vault's two ordered chunk IDs were
  `abeb8f9dc4b07c3b66af31af672552ba50b18573ad54c6976b3fa2b170c37f71` and
  `37ca6b2e0cee919bea94bd361de14da94731b86faa9b0fe5de2e3818fb4b5344`
  (IDs vary by disposable vault/key). Journal checks passed in all three
  phases, including wrong-device refusal on reopen.
- Closed Mac port `63831`; Linux port `52221` also checked closed. The owned
  `minibox-one/t22f` server PID `838186` received SIGTERM through a PID-bound
  descriptor after checking `/proc/<pid>/exe`, exited 0, and released the
  service lease. Its terminal and `/tmp/nanosync-ios-sync.sJSlv7au` were removed.
  The simulator was shut down and deleted, its device set confirmed empty,
  and the app/data and `/private/tmp/ios-live-sync-8x_pto_p` removed.
  Sanitized log: `.cache/mobile-platform/ios-live-sync-final.log`.

Independent verification rebuilt and ran the app on simulator
`C1E6D992-574C-4A36-9F7E-FBD5A0BD2688`. PIDs 35554, 35589 and 35617
reproduced upload, download and unchanged reopen. The journal guards and exact
byte/hash checks passed. The app, simulator, local scratch, remote fixture, and
server terminal were removed; Mac port 64095 and Linux port 51787 were closed.
Log: `.cache/mobile-platform/ios-live-sync-independent.log`.

Static libunistring linkage is for internal testing only; see the
[Unicode evidence](unicode-provider-evidence.md) for the distribution gate.
No interruption/power-loss durability, scheduler skip behavior, external
folder writes, physical device, real TLS endpoint, or native enrollment UI is
certified by this bounded slice. No signing identities, licenses, or
production configurations are touched.

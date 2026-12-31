# Opt-in iOS live conflict and process-recovery proof

This extends the [existing iOS live sync proof](ios-live-sync-evidence.md) after
`f2d4c0cf5048223d60f04b80e466cf3c731c4dee`. The simulator app uses the same two
app-private roots, descriptor and namespace checks, exclusive Library lease,
one-shot private bootstrap, shared Blood replica/HTTP code, and native providers.
Only the opt-in iOS proof links the additional Blood scenario and checkpoint.
The Android scratch consumer's `pass.blood` and `package.blood` are byte-for-byte
unchanged. No production/default routing or shared engine safeguards changed.

## Reproduce

On Apple Silicon with the existing Blood and Xcode toolchains, the verified
pinned GNU source archive, and disposable Linux server/CLI tools built from
`f2d4c0c` (not a second fixture build):

```sh
umask 077
export PATH="$HOME/.nix-profile/bin:$HOME/.local/bin:/nix/var/nix/profiles/default/bin:$PATH"
python3 -B blood-client/mobile/ios/live-sync/accept.py --conflict-recovery \
  "${LIBUNISTRING_ARCHIVE:?provide the pinned local source archive}" \
  "${IOS_LIVE_TOOLS:?provide the private minibox-one binaries directory}"
bash -n blood-client/mobile/ios/live-sync/build.sh
python3 -B -c 'import ast,pathlib; [ast.parse(pathlib.Path(path).read_bytes()) for path in ("blood-client/mobile/ios/live-sync/accept.py", "blood-client/mobile/android/live-sync/accept.py")]'
git diff --check
```

The archive and remote tools paths above were parent-owned, read-only run inputs.
The runner copied the tools into a new private server fixture. It used its existing
strict IPv4 loopback SSH forward to `minibox-one`, with no reverse or other public
listener. The source archive SHA-256 was
`e82664b170064e62331962126b259d452d53b227bb4a93ab20040d846fec01d8`.
Both Linux inputs were dynamically linked ELF x86-64 PIE executables:

- `server`: `fb02b4a0ccfebb9a5be4c0f82ec9aea3e7e8a8961d5036effbe98f8de0eaffe5`
- `nanosync`: `c1acb9639d3e17532fad5077ae59926f7e3b179665af4fb7859f0b9265772d2f`

The driver and checks above exited 0. Scratch Blood check, zero-findings lint,
and `ios-sim-arm64` static build passed with Blood 0.0.23 `d1b78d0b`. Swift/C
linked under Xcode 27.3 `27C47`; `file`, `vtool`, `otool`, and `nm` confirmed
Mach-O arm64 `IOSSIMULATOR`, min 18.0, SDK 27.3, SDK SQLite, CryptoKit, and
the shared-proof, checkpoint, install, recovery, and iOS HTTP symbols. No curl
or OpenSSL imports. App executable SHA-256 for this run:
`2d083545afbf8399dff098e5cf325e484f7a2d3efd0b02444049802808c1ef17`.

## Live result

Owned iPhone 17 simulator `11DC829F-9148-4D74-A5F8-1B2CD7394ED9`, iOS 27.2:

| Phase | PID | Result |
|---|---:|---|
| 0 / 1 / 2 | 61449 / 61470 / 61490 | Upload, download, unchanged reopen at `2/17ba30c9-a7e4-4788-96a6-52c57155a865`; exact original 4,206,649 bytes and existing journal guards. |
| 3 | 61519 | Both replicas made different four-byte binary edits at offset 128, from the same synced base. Writer self-`SIGKILL` at the typed `/v1/head/advance` boundary, after the shared SQLite freeze and object upload, before forwarding the advance to native HTTP. The checkpoint marker was flushed, the app PID no longer existed (`simctl` returned 0), and both the real server head and writer journal heads stayed at sequence 2. |
| 4 | 61539 | Another process replayed the exact frozen request with a different candidate revision ID supplied to the pass. Server accepted `3/ddc9a878-bdeb-43b3-a971-d70def61769e` with the exact frozen revision envelope; the writer's proposal was cleared, the writer kept its exact bytes, and the reader still had the unsynced edit. |
| 5 / 6 | 61560 / 61595 | Reader reported one preserve-both conflict, zero text auto-merges. The server advanced once to `4/29cdcb15-a179-83f1-a5b0-859d90c6c785` with both the writer and unaccepted reader branch (`b9c72cf4-36eb-43c0-b2e3-cf53f9eae941`) as parents; the writer then applied it. |
| 7 | 61611 | Fresh process returned `Unchanged` for both replicas. Exactly two visible files on each, identical applied/accepted/observed heads, matching file inventory and a single open conflict linked to the original reader branch. No proposals, reconciliation intent, pending apply/transfer, restore, or hydration work; no extra publication. |

Before phase 4, a read-only SQLite reopen verified one `prepared` proposal,
no accepted sequence, the original expected head and writer identity, and the
request/manifest digest against the journal and frozen reference. The raw
advance SHA-256 before the kill and on replay was
`e7207e0d5d52da81fe27a66007bc3a30845d18dc7d46ac2834c3e423ac863233`.
The frozen encrypted manifest SHA-256 was
`b7b6f5ed2d4c6d0ea43d054c75fb083caada388865bc719b50eb65c76eda5e81`.
The Python driver compared entire files against the expected binary variants,
not just their lengths or against each other:

- `Étage.bin` (writer): `56b13d133fd53e6b4385945f501db403326580a6b6f72b8c589888c0fc90c37d`
- `Étage (conflict 1e6a5a3a 20260928T124556000Z b9c72cf4 9cdcfd67-1).bin`
  (reader): `c69d313496b70a1137a8e8fbd623e363281962d82582a9dff4a376d0c48c21cc`

This is **intentional pre-send interruption**, not a response dropped after server
acceptance, and does not certify lost-response or power-loss durability. The
Linux interoperability guides were not used as runtime evidence. No Android
runtime, physical device, background scheduling, or production routing was tested.

## Cleanup

The driver closed Mac port `65516`; checked Linux port `36115` closed; stopped
only server `minibox-one/t22m` PID `846721` via the existing identity-checked
pidfd SIGTERM path (exit 0 and ownership lease gone); removed that terminal and
`/tmp/nanosync-ios-sync.apv1Lxx2`; shut down and deleted its simulator and confirmed
the private device set was empty. The native app, one-shot inputs, private files
and journals, and `/private/tmp/ios-live-sync-ychrvhpv` were removed. The local
run terminal `t8r` exited 0 and was removed. Sanitized run log:
`.cache/mobile-platform/ios-conflict-recovery-run.log`.

Independent verification rebuilt and ran on simulator
`C1788293-7C69-4BAA-BD45-B85F5E67578C`. It reproduced the pre-send interruption,
read-only verification of the frozen record, exact replay to sequence 3, and
one preserve-both conflict at `4/1a3ae9c2-9fb4-8016-b120-4b8c136e78b1`. Both
replicas converged with the same expected variant bytes and no pending work.
Workspace check, ShellCheck and Python syntax also passed. The simulator,
private inputs, Linux fixture and server terminal were removed, and ports
49537 (Mac) and 33965 (Linux) were checked closed. Independent log:
`.cache/mobile-platform/ios-conflict-recovery-independent.log`.

## Post-accept interruption (baseline `d2a683f`)

Run with the same authorized setup and the parent-provided pinned source archive
and Linux tools built from `d2a683f`. Select one interruption mode per run;
`--conflict-recovery` still selects the original pre-send stop.

```sh
python3 -B blood-client/mobile/ios/live-sync/accept.py --post-accept \
  "$LIBUNISTRING_ARCHIVE" "$IOS_LIVE_TOOLS"
```

`ObserveAdvance` holds phase 8 only after the real iOS HTTP provider returns
HTTP 200 and the existing parser confirms first acceptance of the writer edit
at sequence 3. The worker stays in the checkpoint without returning the response
through the shared HTTP layer. The host reads the live head and exact accepted
revision envelope, checks it against the frozen proposal, and verifies the
read-only journal still holds one `prepared` proposal with no accepted sequence
and all three local heads at sequence 2. Only then does it verify the barrier
PID's executable belongs to the owned simulator app and send `SIGKILL`. The
frozen request is verified again before the next launch. The checkpoint emits
only a phase, PID and request digest; it never emits the raw request or reply.
This is **native reply received, not delivered to the replica engine**, not
on-wire loss or power-loss evidence.

Live run on owned iPhone 17 simulator `654359ED-01BC-4BC3-AD99-A60FAE4F51D4`,
iOS 27.2 (Blood 0.0.23 `d1b78d0b`, Xcode 27.3 `27C47`):

| Phase | PID | Result |
|---|---:|---|
| 0 / 1 / 2 | 98481 / 98531 / 98555 | Upload, download and unchanged reopen at the common sequence-2 base. |
| 8 | 98579 | Live accepted head `3/ddc9a878-bdeb-43b3-a971-d70def61769e` matched the frozen revision. The app was still at the barrier with a prepared journal when the host killed it. |
| 9 | 98604 | The fresh process replayed the exact frozen request (matching SHA-256 `73cea7709897f8d9718bfdabdb438132124b600952158289efbda3b8f0242252`). The accepted envelope and head stayed unchanged, the writer journal drained, and the reader kept its unsynced edit. The runner also allows recovery without an advance if the same checks pass. |
| 5 / 6 / 7 | 98627 / 98663 / 98684 | One preserve-both conflict advanced to `4/8b45a194-3710-8615-8b53-d48c67f59aee`. Both replicas kept the two exact byte variants listed above. Fresh reopen was unchanged, with one conflict record, matching inventories and no pending work or extra publication. |

Scratch Blood check, lint (zero findings) and iOS arm64 simulator build passed;
Swift/C linked against SDK 27.3 with deployment target 18.0. The separate
pre-send regression also passed on `55275738-55B2-423B-8A73-803F1BA8E7E1`,
including its unchanged sequence-2 head at interruption and required exact
replay to sequence 3. Both runs deleted their simulator and private scratch,
closed the strict IPv4 SSH forwards, and stopped and removed the disposable
Linux servers and state. Mac/Linux ports `64291/51359` (post-accept) and
`64723/50105` (pre-send) were checked closed. Parent-owned inputs were left
for the independent rerun. No physical device, onboarding or bridge runtime
was exercised.

Independent rebuilds reproduced both modes. Post-accept simulator
`57AB7D39-0CF3-4E57-9467-98A7A056C661` held PID 4964 after the live acceptance;
PID 5007 replayed the frozen digest `f6b7ac0b6dd1e52c254f7a2a1f29c2e13c3f11e9622da3811bdf5a3768c54ca4`
and both replicas converged at `4/cc36ba6b-c1f9-83c3-a192-19d19c2ff149`.
Pre-send simulator `78EE96DF-B5B1-436F-A687-F332CEA6743D` also passed frozen
replay, conflict convergence and unchanged reopen. Both cleaned up simulators,
Linux server fixtures and scratch and closed Mac/Linux ports `65137/40103`
and `49195/57073`. Logs: `.cache/mobile-platform/ios-postaccept-independent.log`
and `.cache/mobile-platform/ios-presend-independent.log`.

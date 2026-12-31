# Genuine above-8-MiB staged object prerequisite — clean `2f74b4a`

**Blocked before server build or loopback execution. No size-gap advancement claimed.**
Started with clean `2f74b4a7b964182027c04c9fcaec3d97a3a0a4fd`.
Only this evidence and its checklist link are retained. An unbuilt disposable-overlay
draft was removed before the prerequisite check; no serving, fixture, dependency,
crypto, protocol, ABI or limit changes remain.

## Exact blocker

The requested existing randomized helper cannot produce the requested genuine object:

- `packages/sync-core/src/index.ts:19`: `MAX_IN_MEMORY_OBJECT_PLAINTEXT = CHUNK_SIZE`
  (4,194,304). `encryptRandomized` checks it at line 157, before key derivation,
  random ID/nonce generation or encryption. Its private `frameHeader` independently
  checks that same limit at line 134.
- `blood-client/sync/object_crypto.blood:23–24,65–66`: `encrypt_randomized` first
  calls `check_plaintext`, which also rejects above `nanosync_protocol.CHUNK_SIZE`.
- Non-chunk overhead is 80-byte header + 12-byte nonce + 16-byte tag. Thus these
  helpers produce at most **4,194,412-byte genuine frames**, below even normal 8 MiB.
  A 9 MiB plaintext would require a 9,437,292-byte frame, but is rejected first.
- Both existing decrypt helpers also enforce the 4 MiB plaintext/frame bounds.
  This is a helper prerequisite, **not** a claim that the protocol header grammar
  intrinsically forbids a 9 MiB object: `protocol/object_frame.blood` permits larger
  non-chunk framing.

The historical `interop/server-large-read.ts:335` `opaque` fixture does not solve
this: it encrypts one byte, pads that frame, rewrites its payload lengths and
recomputes SHA-256. Its explicit provenance is framing/checksum, **not decryption**.
Reusing it would not meet genuine encryption and would mislabel the size evidence.
No padding, synthetic ciphertext, replacement encryption implementation, helper-limit
change or relaxed frame validation was used.

## One isolated prerequisite check

One execution with pinned Bun **1.4.2** at
`/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`.
Private bwrap network/PID/tmp namespaces, read-only checkout/root, hidden host home,
private proc/dev and empty sys; only owned scratch writable. Positive namespace
identity and tmpfs assertions passed. A 30-second outer guard was failure containment,
not a test assertion. No listener/server was launched, no fetch/install or tool update.

The check imported the unchanged `encryptRandomized` and protocol
`parseObjectFrameHeader`, and used a synthetic zero 32-byte master and valid UUID:

1. Asserted the exported plaintext ceiling equals 4,194,304.
2. Successfully encrypted a one-byte manifest; checked its parsed complete length
   (109), actual frame/reference length, kind, ID, vault and SHA-256 agreement.
3. `assert.rejects` on **4,194,305** and **9,437,184** plaintext bytes required exact
   `Error: randomized object exceeds bounded limit` for each. No large frame existed.

Credential-free retained output:

```text
PRIVATE_NET_PID_TMP_PASS
EXISTING_RANDOMIZED_HELPER_SMALL_FRAME_REFERENCE_PASS
EXISTING_RANDOMIZED_HELPER_REFUSED_4194305_PLAINTEXT_PASS
EXISTING_RANDOMIZED_HELPER_REFUSED_9437184_PLAINTEXT_PASS
PRIVATE_TMP_CLEAN_PASS
OWNED_PREREQUISITE_SCRATCH_REMOVED_PASS
```

Local artifacts: `.cache/server-size-gap-2f74b4a/{prerequisite.log,source.sha256,cleanup.log}`.
Digests cover the unchanged TS/Blood helpers, protocol parser, opaque fixture and
normal transport/upload sources. Private scratch `/tmp/ns-size-gap-prereq.*` was
removed after child exit; no binary, server state, stage, key or frame retained.

## Scope/risk and t41 handoff

The normal CLI/preview, advertised 8,388,608-byte limit, `BODY_LIMIT`, two receive
slots/body heap bound, GET ceiling and existing owned overlay remain byte-identical
to the clean base. There is **no new oversize admission or fallback buffering path**.
No claim of staged receipt >8 MiB, committed 201 or authorized large readback/EOF,
nor a same-large-frame default rejection: the genuine frame prerequisite failed.
No native-layer impossibility is inferred from this helper result.

The coordinator independently verified the protected source hashes and reran the small-frame control and both exact Bun refusals once in a fresh private net/PID/tmp namespace. The namespace exited with no retained frame or state. No server replay is needed to establish this helper prerequisite.
A genuine end-to-end test requires an existing compatible larger-object producer or a valid authorized fixture produced outside these bounded helpers. A separate transport-only opaque-frame test would need to be labeled as such and cannot establish client round-trip parity. Do not substitute the opaque read fixture or infer success from stage capacity.

Not run: offline Blood build/typecheck/check/lint/ABI, loopback server proof or broad
suites, because there was no viable compliant large-object fixture to build/run.
No agents, commits/push, goals, mobile, host changes or 64 GiB qualification.

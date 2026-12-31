# Private oversized opaque manifest transport — clean `9e42db7`

**One implementing run and one independent coordinator replay passed this bounded transport observation.**
Not genuine ciphertext, decryptability, or a general large-object upload path.
Started with an empty working-tree diff at
`9e42db7a93a9d9da5f48f959eae1def5ba254860`. No agents, goals, commits,
pushes, dependency/crypto/host/mobile changes or broad suites.

## Exact scope

- Existing `interop/server-large-read.ts` gains an exclusive
  `NS_TEST_LARGE_MANIFEST=true` mode. Its existing `opaque()` helper is
  **unchanged**: ordinary randomized manifest seed, expanded opaque bytes,
  matching two frame length fields and recomputed full-frame SHA-256.
  One frame is **9 MiB + 108 = 9,437,292 bytes**. Bootstrap's existing
  manifest/catalog/idempotency state is preserved, not mistaken for empty state.
- Reuses `server-owned-stage-replay.sh`, the archived source overlay, native
  owner, Blood composition, ABI check and bounded-secondary lifecycle proof.
  The native owner and Blood composition templates are byte-identical to base.
  No shipping source, package manifest, parser, crypto helper, protocol, GET
  ceiling, advertised capability or production upload cap is edited.
- Only the archived opt-in overlay admits this oversized PUT: canonical
  manifest object path, PUT, exact canonical length `9437292`, and fixture key
  `large-stage-opaque`. Ordinary framing checks still run, followed by the
  existing Blood authorization/target/header policy and fresh finalizer
  authorization, replay, frame/checksum validation and publication transaction.
- Private upper bound **10,485,760 bytes**, not 64 GiB. Length stays `uint64_t`
  until explicitly checked before narrowing; static assertions include header
  budget headroom. Only this selected stream uses a private total-byte budget
  of exact frame length + 32,768, with subtraction-before-add overflow guards.
  Shared parser budgeting and default/secondary headers remain unchanged.
  Oversized buffered fallback explicitly refuses before allocating.
- Body limit **8,388,608**, receive heap cap **16,889,256**, receive scratch,
  secondary buffering and **67,108,864-byte GET ceiling** remain unchanged.
  Native self-check asserts the first two; exercises exact admitted length,
  neighboring/over-bound/u32-overflow/u64-max lengths, ordinary parser refusal,
  and no oversized buffered fallback allocation. This is not a framing matrix.

## Observed real `serve_owned` exchange

The same disposable server directory, credentials, frame and complete PUT
header string are used sequentially; no concurrent storage owners.

1. Ordinary/default preview (no staged flag), advertised cap exactly 8 MiB:
   send **headers only**, receive exact HTTP **413** JSON
   `OBJECT_LIMIT_EXCEEDED` and EOF. No unnecessary request body. Catalog,
   idempotency and other authority tables unchanged; destination absent,
   staging empty; SIGTERM zero and storage lease released.
2. Same binary/directory, explicit `--staged-upload-test`: capabilities exactly
   equal the default response. Hold the final 512 bytes. The actual stage is
   **9,436,780 bytes (>8 MiB)**, one stage, no published destination, no response,
   same authority snapshot. An external `BEGIN IMMEDIATE`/`ROLLBACK` succeeds;
   ordinary health succeeds while the body is held. No sleep-selected barrier.
3. Send final 512 bytes and write-half-close. Exact HTTP **201**, exact stored
   JSON and EOF; one inspection/publication/disposal. Staging empty; exact new
   catalog vault/id/type/SHA/length/version and successful idempotency key/result
   committed, with previous catalog/key rows and other authority preserved.
4. Authenticated GET: exact full response headers, **9,437,292 byte-equal bytes**
   and EOF. Disk readback also byte-equal, regular owned file, 0600, nlink 1,
   exact length. SIGTERM zero, lease released, runtimes reaped, fixture removed.

Authority snapshots omit periodic object integrity timestamps, following the
existing owned-stage fixture; they do not omit upload authority or results.
This is receipt/publication/readback evidence, not authentication of the opaque
payload as genuinely encrypted or decryptable content.

## One focused run and one permitted harness correction

```sh
NS_TEST_LARGE_MANIFEST=true bash blood-client/interop/server-owned-stage-replay.sh
```

First attempt stopped in the new native self-check, **before Blood build or
runtime**: `request_new(-1)` returned NULL because it requires peer metadata.
Corrected only the self-check to allocate parser state like the existing parser
fixture. Before retry, source review also corrected assertions to preserve the
bootstrap's existing catalog/key rows and ignore periodic integrity timestamps.
The one permitted retry passed; there was **one server build** and one completed
runtime scenario, not repeated runtime matrices.

Fresh private net/PID/tmp namespaces, only loopback, offline pinned Blood
0.0.23/Bun 1.4.2/Clang 21.1.8; source/host read-only, HOME hidden, only owned
scratch writable. C syntax `-Wall -Wextra -Werror`, all **14 exact opaque-owner
LLVM ABI definitions**, native bounded-secondary proof, focused TypeScript,
Blood check, **0 lint findings**, build and runtime passed. The existing
unoptimized LLVM-emission `_FORTIFY_SOURCE` warning is not a runtime/build
failure. No broader tests were run. Timeout is hang protection only.

Exact redacted runtime stdout (compared in full; stderr empty):

```text
OPAQUE_MANIFEST_DEFAULT_8MIB_SAME_HEADERS_413_EOF_NO_BODY_NO_AUTHORITY_PASS
OPAQUE_MANIFEST_9436780_STAGED_PREFIX_UNPUBLISHED_NO_AUTHORITY_NO_TRANSACTION_PASS
OPAQUE_MANIFEST_EXACT_201_EOF_CATALOG_IDEMPOTENCY_COMMITTED_PASS
OPAQUE_MANIFEST_AUTHENTICATED_EXACT_GET_9437292_READBACK_EOF_PASS
OPAQUE_MANIFEST_SIGTERM_ZERO_LEASE_RELEASED_PASS
owned scratch removed; fixture runtimes stopped/reaped
```

Artifacts (ignored): `.cache/server-large-manifest-9e42db7/` contains
`focused.log`, `attempt-1-harness-defect.log`, `bridge-abi.txt`, `binary-abi.txt`,
`overlay.diff`, `fixture-source.diff`, `source.sha256`, `cleanup.log`, exact
`runtime.stdout`, empty `runtime.stderr`, and `hygiene.json`. No credentials,
frames, databases, ELFs or build/package caches retained. Final binary SHA-256
was `724b151dde8284afb133430c55800e03b2b7d76f193a4f97932d76d8a5058e1f`;
embedded scratch paths mean fresh builds need not match that binary digest.
Owned build scratch `/tmp/ns-owned-stage.CGTZ4v` is absent; exact owned executable
argv probe found no surviving runtime. Both attempts' build scratch was trapped
and removed. Namespace tmp cleanup passed.

Bash syntax, `git diff --check`, and unchanged shipping-source/dependency/crypto
comparisons passed. Offline hygiene 0.5.0 reviewed touched TS/Python ranges using
an existing Nix Python+NumPy environment after plain Python lacked NumPy.
Retained findings concern literal wire/SQL/source replacement strings and direct
fixture layout; no speculative refactor or further runtime attempt. Hygiene
advertises 0.8.0; no update installed.

## Independent coordinator replay

Run the same checked-in command once with a separate artifact directory:

```sh
NS_TEST_LARGE_MANIFEST=true bash blood-client/interop/server-owned-stage-replay.sh \
  "$PWD/.cache/server-large-manifest-9e42db7/t41"
```

It rebuilds only the selected preview offline, checks/lints/ABI and executes this
single default-rejection → opt-in-staged exchange, then removes its own scratch.
The coordinator ran this command once with a separate temporary output directory. Native bounds, exact default 413, real unpublished stage above 8 MiB, exact committed 201, authenticated byte-exact readback/EOF, empty stderr and teardown passed. Coordinator scratch was removed. This does not authorize shipping cap
changes, general/decryptable uploads, a deployment/release claim or parity closure.

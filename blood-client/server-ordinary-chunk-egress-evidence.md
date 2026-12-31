# Ordinary authorized chunk queued egress — c0dec72

Started clean at `c0dec72`. Unstaged handoff for **t41 integration**; no commit/push, agent, goal, mobile or release work. The coordinator reviewed the corrected mapping, checked the final preview digest and ran the retained focused preview fixture once. The real nonwritable event, health/capabilities before resume, exact EOF and cleanup labels matched. No coordinator rebuild or broader rerun.

## Checklist / scope

- [x] `objects.blood:download` reuses `download_existing` for **Chunk catalog lengths 97–4,194,400 inclusive**, exactly the ordinary chunk interval (4 MiB plaintext + 96 framing bytes). Existing >8 MiB through 64 MiB handling is unchanged.
- [x] Native verifier and file cursor admit that same additional interval, not all small lengths. Zero/negative, 1–96, the gap 4,194,401–8,388,608, and ordinary manifest/revision-private dispatch retain their previous behavior. No new frame/header validation, invalid-catalog success rule, or blanket relaxation.
- [x] Catalog checksum, complete-file size/SHA verification, private/no-follow open and re-stat, same verified fd, digest-mismatch closure, range validation order, headers/status and missing/corrupt classification are retained. Ordinary unsafe-open errors remain `Error.Storage` without integrity mutation; actual files above the old 8 MiB buffer cap return native `-EFBIG` and retain that mapping. Historical >8 MiB file-backed error mapping is unchanged. A valid range still verifies the entire file before success headers. Unsupported positive ranges still return 416 before disk inspection.
- [x] Serial owner, one queued file, bounded header/64 KiB cursor, original absolute deadline, receive slots and small-route bypass policy are unchanged. Verification and regular-file reads can still block storage; this is **not concurrent handlers** or a general responsiveness/load guarantee.
- [x] Auth/crypto, schema, declarations/FFI allowlist, upload/advertised 8 MiB cap, 64 MiB existing-read ceiling and pinned dependencies are unchanged.

Production diff: only `server-storage/{objects.blood,disk.c,transport.c}`. Tests: `server-storage/read_tests.blood`, `interop/{server-read-test.c,server-large-read.ts,server-queued-health.ts}`.

## Focused evidence

- **7/7 native Blood tests**, zero skipped/refused: `read_tests.blood` + `server_tests.blood`. New dispatch cases cover lengths 0, 1, 96, 97, 4,194,400 and 4,194,401; full/suffix headers and fd/body selection, missing/corrupt/negative classifications, positive out-of-range rejection without integrity mutation. The isolated test database explicitly disables CHECK enforcement and drops its metadata-immutable trigger to represent otherwise inadmissible catalog states; production schema is untouched. Initial test attempt failed on that schema boundary; the corrected fixture passes.
- Existing native read and queued fixtures pass. Added ordinary lower/upper endpoint same-fd full/suffix transfers retain the verified seek position and close descriptors; native zero/tiny/gap/ceiling refusals remain. Existing verification/cursor/queued ownership, deferred routing and cleanup assertions also pass. No new sanitizer/full matrix run.
- Initial preview entry `blood check`, scoped objects/read-tests lint (**0 findings**), **one fresh preview build**, and focused strict TypeScript check passed. Final compatibility-correction validation is recorded below. No CLI/mobile build.
- **One successful initial opt-in ordinary-chunk live invocation**, followed by the same focused live runner once after the compatibility correction, using existing fixture bootstrap/enrollment and the unchanged passive `server-egress-observer.c` plus owned Python paused reader. Setup uses the existing baseline bootstrap workflow solely to create a genuine approved device/vault/token; the generated 4 MiB chunk is uploaded by an ordinary authorized **Blood PUT**, with normal frame parsing and catalog insertion. No injected catalog or opaque large manifest in this mode; it returns before the historical large-read matrix.
- Client receives normal success header/body prefix, pauses socket reads and arms observer. Observer calls actual send/poll/fortified `__poll_chk` unchanged and reports **real file-socket POLLOUT requested with no returned readiness** while body remains unsent. It does not constrain buffers, fake readiness, block the owner, or alter bytes.
- Before explicit resume: existing Blood health status 200, content type and **exact text** `{"protocolVersion":1,"status":"ok"}`; exact public capabilities body/headers with 8,388,608 cap; observer confirms those responses while file remains pending. Reader stays paused with unchanged received-byte count.
- Resume -> **exact 4,194,400-byte chunk through socket EOF**, owned reader exit 0/reaped; normal capabilities barrier -> SIGTERM exit 0/reaped, exact preview streams, listener refused, ownership lease absent. Fixture scratch removed. No sleeps or wall-clock performance assertion; outer timeout is only failure containment.

Live log, pathless and credential-free:

```text
observer client received normal header/body prefix; reader paused; observer armed
observer reported real file-socket nonwritable poll
health and exact capabilities 200 (8 MiB limit) complete while reader paused/pending; reader resumed
resumed reader reached EOF; owned Python reader reaped
observer loopback: normal header/body prefix -> owned reader paused -> real poll nonwritable -> Blood health and exact capabilities 200 while paused/pending -> reader resumed -> exact 4194400-byte chunk/EOF -> capabilities 200 -> SIGTERM 0/reaped/listener refused
ORDINARY_CHUNK_EXACT_EOF_LEASE_RELEASED
owned scratch removed; fixture runtimes stopped/reaped
```

## Commands / retained t41 handoff

Private mode-0700 scratch **`/tmp/ns-ordinary-chunk.YLVfYs`** is retained with `verify.sh`, `inside.sh`, `correction.sh`, final `server-preview`, native helpers, observer `.so`, store and logs. No worker remains running. Do not remove until t41's single verification; then remove this owned directory.

The runner uses cached `nix develop --offline path:.` under `blood-client`, `BLOOD_OFFLINE=1 BLOOD_DAEMON=0`, and bwrap private network/PID/tmp, read-only host/checkout, owned OUT writable, proc/dev mounts and failure-only outer timeout. Runtime clears the environment and uses disposable HOME; host home is read-only, not hidden. No external network access in builds or execution. The initial nested runtime bwrap was refused by the host namespace policy before launching the fixture; the successful runtime uses the already isolated outer namespace instead.

Core commands (inside the runner's namespace/project shell):

```sh
blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood
blood --db "$OUT/store" check nanosync_server_preview.main
blood --db "$OUT/store" lint server-storage/objects.blood server-storage/read_tests.blood
blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview"
# Each of server-read-test and server-queued-test, then execute once:
clang -std=gnu11 -Wall -Wextra -Werror -Wno-trigraphs -Wno-unused-command-line-argument interop/NAME.c -lcrypto -lllhttp -o "$OUT/NAME"
clang -std=gnu11 -Wall -Wextra -Werror -shared -fPIC interop/server-egress-observer.c -ldl -o "$OUT/server-egress-observer.so"
# From repository root:
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
# env -i plus disposable HOME/PATH in runner:
NS_TEST_ORDINARY_CHUNK=true NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
```

`gnu11 -Wno-trigraphs` is needed for the existing generated `assets.c` string: strict c11 warnings-as-errors rejected its trigraphs before execution. GNU mode leaves bytes unchanged; only that generated-string warning is suppressed. No production source workaround.

**t41 single runtime verification, without rebuilding or repeating matrices:**

```sh
NS_VERIFY_CONTINUE=true NS_VERIFY_RUNTIME_ONLY=true bash /tmp/ns-ordinary-chunk.YLVfYs/verify.sh
# Inspect runtime.log and runtime-phases.log/exit status; after t41 verification:
rm -rf -- /tmp/ns-ordinary-chunk.YLVfYs
```

Full runner/default performs the focused build/test sequence; continuation switches were used only to avoid repeating completed gates after harness/compile-command corrections. `phases.log`, `continued-phases.log`, `runtime-phases.log` record those stages. Current `runtime.log` records the successful final corrected-binary run; `runtime-initial.log` preserves the initial run.

## ABI / final checks

Linux x86_64; Blood **0.0.23 #304e45c1**, store **ce5d0f30**; Clang **21.1.8**, Bun **1.4.2**, Python **3.14.7**. No FFI signatures added/changed. Offline warnings-as-errors object compiles and `nm -g --defined-only` symbol lists for disk/transport against c0dec72 compare equal (`symbol-check.log`).

Preview: stripped dynamic ELF64 PIE; Linux ABI note **3.10.0**; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Linked llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. `file`, `readelf -h -l -n`, `ldd`, `sha256sum` captured in `abi.log`. Preview SHA-256:

`6ea147e2237110a7c3820e1c653710b8ec986167b3493c4b307a6e36de4194f9`

`git diff --check`, unchanged pins/Native declarations/allowlist/packages, and empty index checks pass. Scoped offline hygiene finds only statement-wall layout flags in the new fixture setup; retained the direct setup/upload/shutdown flow rather than unrelated refactoring. Other reported findings are outside touched lines. Installed hygiene 0.5.0 advertises 0.8.0; no update performed.

## t41 compatibility correction (before integration)

Review correctly identified a difference from the buffered ordinary path: unsafe opens previously returned `Error.Storage` without changing integrity, as did actual files above its 8 MiB read buffer. The initial file-backed reuse instead classified some unsafe errors and all positive length mismatches as corrupt.

Final correction, without unverified fallback:

- `file_verify_begin` recognizes an ordinary-length initial stat mismatch **above 8 MiB** and preserves `-EFBIG` before closing the fd. Other supported-length mismatches still become `-EBADMSG`. Historical expected lengths >8 MiB do not enter this branch.
- `download_existing` preserves `Error.Storage` for ordinary-length errors other than `-ENOENT`/`-EBADMSG`, before any integrity update. The historical large-file branch and its errno disposition are unchanged.
- Native endpoint regressions now check actual size **8,388,610**, no inspection reads/hash/output publication on oversize refusal, exact `-EFBIG`, ELOOP/EPERM and fd/hash cleanup; historical expected size 8,388,609 against that same file remains `-EBADMSG`.
- New Blood regression uses production-valid catalogs (no CHECK/trigger overrides): ordinary expected length 97, actual size 8,388,610, then an owned symlink. Both requests yield `Error.Storage` with `verified`/NULL integrity fields unchanged and no file/success headers. Equivalent historical manifest expected length 8,388,609 still yields 503/corrupt with a timestamp. The symlink target is an owned scratch sentinel and remains unchanged.

**Final bounded validation:** `correction.sh` ran `blood test --engine native server-storage/read_tests.blood` (**4/4**, zero skipped/refused), the native read fixture once, preview entry check, scoped lint (**0 findings**), **one final preview build**, then the unchanged retained live runner in runtime-only mode. All passed. No queued/TS/full-matrix reruns. Final live result again includes real positive nonwritable observation, exact health/capabilities before resume, exact 4,194,400-byte chunk/EOF and complete cleanup. Logs: `correction-{phases,test,native,check,lint,build}.log`, final `runtime.log`, refreshed `abi.log`. Final disk symbol comparison and scoped offline hygiene also pass (`correction-symbol-hygiene.log`); other ABI details above remain unchanged.

For reproduction of only this bounded correction sequence: `bash /tmp/ns-ordinary-chunk.YLVfYs/correction.sh`. For t41's single verification, prefer the **runtime-only command above**, retaining the exact final binary; then clean up the owned scratch. No integration/commit performed here.

Not checked/claimed: broad load, 64 GiB, baseline/legacy parity, general/concurrent handlers, adversarial network inputs, concurrent local authority mutation, mobile, deployment or release. Only owned deterministic oversized/private-path fixtures were added for compatibility review. Existing preverification/storage blocking and bounded-slot/deadline limits still apply.

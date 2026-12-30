# Server large-object read gap at 2cc91e1

## Scope and provenance

Started clean at `2cc91e17ac68aab4cd2cb7894b576aa2a4c219ac`; locally recorded `origin/blood-rewrite` matched and `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. **t41 independently rebuilt the preview and reran the fixture and strict TypeScript successfully.** Only this evidence and `interop/server-large-read.ts` are added. No production, dependencies, pins, tooling, host/service, public-network, upload/default/distribution changes; no agents, goals, staging, commit or push. No parity checklist is closed or relabelled.

Read preview caps/limits, all of `interop/server-storage.ts`, the `server-admin.ts` oversized maintenance case, legacy `ObjectService.get`/`LocalFilesystem`, and Blood download, scanner, disk, reply and transport seams. The two legacy source files have no diff from `fe20891`; current source therefore also describes that baseline. The broad storage/admin fixtures include negative/security cases outside this task and **were not run**.

The new fixture reuses their small runtime lifetime/bootstrap patterns, not their broad test scenarios. It provisions a new private disposable server, then uses the existing `bootstrapWorkflow`: independent bootstrap proof, real password login/session, first-device enrollment, and persisted enrolled-client credentials. Subsequent PUT/GET requests use that ordinary enrolled bearer and selected-vault header. There are no direct catalog/credential SQL writes, owner approvals, auth overrides or metadata dumps. `credentials()` reads only the fixture's normal client registration; no deployment/private-state inspection beyond that supported client path and object/ownership existence/stat assertions. No real secrets are used. Disposable credentials remain only in memory and normal transient private deployment/client files, never argv, environment, output or retained evidence. Errors suppress exception payloads; raw server output is drained but never printed or saved.

**Large frame provenance is deliberately limited:** client `encryptRandomized` accepts at most 4,194,304 plaintext bytes and `HttpRemote.upload` accepts at most 4,194,412 frame bytes, despite the legacy server's larger cap. Do not call this a normal decryptable large client manifest. Reuse exactly the explicitly labelled `server-admin.ts` opaque-frame construction: encrypt the one-byte manifest seed `[7]`, copy its frame into `9 * 1024 * 1024 + 108` zero-initialized bytes, set the two big-endian length fields at offsets 64/72 to `frame.length - 108`, and compute the full SHA-256 checksum. This is valid server framing/identity/length/checksum material, **not AEAD/decryption or semantic manifest evidence**. It is not a malformed-request case: ordinary authorized legacy HTTP PUT returns **201 / stored**, using unchanged protocol/format/checksum/idempotency headers. The normal legacy storage writer publishes the object and catalog; no manual object publication or catalog insertion occurs. It is never published as a revision/head. The small control is a genuine encrypted three-byte chunk `[1,2,3]`, uploaded by unchanged `HttpRemote.upload`.

Both published files are asserted owned by effective UID, regular, mode exactly 0600, nlink 1 and exact frame size. The layout is the legacy singleton `objects/objects/v1/{type}/{prefix}/{id}` inside the disposable server. No object file contents, metadata DB, tokens, keys or identifiers are dumped to artifacts. The source frame stays in memory for equality checks.

## Exact caps and observed read results

- Legacy default server/storage maximum ciphertext: **68,719,476,736 bytes (64 GiB)**. Blood advertised maximum: **8,388,608 bytes (8 MiB)**; all other capabilities compare equal.
- Both advertise JSON metadata **8,388,608**, chunk plaintext **4,194,304**, references/revision **20,000**, parents **2**, presence **1,000**, page **1,000**, idempotency key length **128**, protocol/revision/object format version **1**, and chunk/manifest/revision-private types. Browser administration disabled.
- Blood `OBJECT_LIMIT` and native request `BODY_LIMIT` are 8,388,608. `Disk.read` allocates that buffer; native read refuses a larger file. This task changes none of them.
- Blood preview remains serial HTTP/1.1, connection-close, bounded headers and 10-second transport deadlines, loopback-only here, without TLS.

One final passing execution checked the same stored object/session across a stopped legacy -> Blood handoff, with **ordinary GET** and **`Range: bytes=80-95`** (16 bytes). No cap negotiation is bypassed in `HttpRemote`: raw authorized HTTP is necessary to observe the server's large-object GET response rather than a client-local limit failure.

| Runtime / object | Request | Status | Actual body bytes | Wire Content-Length | Content-Range | Body check |
| --- | --- | ---: | ---: | --- | --- | --- |
| Legacy / large manifest frame | full | 200 | 9,437,292 | absent | absent | exact whole-frame equality |
| Legacy / same frame | bytes=80-95 | 206 | 16 | absent | bytes 80-95/9437292 | exact slice equality |
| Blood / same frame | full | 503 | 69 | 69 | absent | exact UNAVAILABLE JSON |
| Blood / same frame | bytes=80-95 | 503 | 69 | 69 | absent | exact UNAVAILABLE JSON |
| Legacy / 99-byte chunk control | full | 200 | 99 | absent | absent | exact whole-frame equality |
| Legacy / same control | bytes=80-95 | 206 | 16 | absent | bytes 80-95/99 | exact slice equality |
| Blood / same control | full | 200 | 99 | 99 | absent | exact whole-frame equality |
| Blood / same control | bytes=80-95 | 206 | 16 | 16 | bytes 80-95/99 | exact slice equality |

The exact error body is `{"protocolVersion":1,"code":"UNAVAILABLE","message":"Request failed"}`. Success also checks Accept-Ranges and the catalog checksum response header. Legacy `ObjectService.get` sets Content-Length, but pinned Bun's streaming response omits it on the wire (the existing `remote.ts` documents Bun's chunked streaming behavior). Actual decoded response byte counts and every byte are checked independently; no invented wire Content-Length claim. No large Blood ciphertext is emitted, even for the small valid range.

Both runtime health endpoints return **200 / protocolVersion 1 / status ok**. Legacy stops normally before Blood takes the compatible ownership lease. Blood prints exactly one loopback URL, terminates on SIGTERM with exit **0**, and has empty stderr. `.sync-owner` is absent after each stop. Finally all fixture-owned runtime work is awaited, scratch is removed and absence asserted. The successful final log ends:

```text
healthy legacy/Blood handoff; ordinary legacy uploads; Blood SIGTERM exit 0; ownership released
owned scratch removed; fixture runtimes stopped/reaped
```

## Source-level gap and guards preserved today

- Blood `objects.blood:download` queries the authorized selected-vault catalog row, then returns **503 before disk read or range parsing** when catalog length exceeds `OBJECT_LIMIT`. Thus a valid 16-byte range does not make a large frame readable. This cap refusal does not mark a sound object corrupt/missing.
- For in-bound reads, `Disk.read` uses real `disk.c`: descriptor-relative validated private parent directories, `openat` with `O_NOFOLLOW | O_CLOEXEC | O_NONBLOCK`, `private_stat` requiring owned regular mode-0600 nlink-1 file, exact size/accounted read and EOF, and descriptor closure. Blood checks catalog length and **full-frame SHA-256 before constructing any successful response**, including ranges. Missing/corrupt marking and failure behavior remain unchanged. It does not currently parse/validate the full frame header again in `download`; that additional check belongs to the scanner. Do not overstate this guard.
- `byte_range` preserves one closed/open-ended/suffix byte range, inclusive wire end / exclusive internal end, end clipping, JS-safe integer limits and 416 with `Content-Range: bytes */length`. Only the ordinary closed range above was executed here; other semantics were source-read, not newly runtime-tested.
- Legacy `ObjectService.get` parses a range against catalog length, uses `LocalFilesystem.open`, rechecks vault availability and actual file size, then streams a 200/206 response. `LocalFilesystem` validates paths, opens no-follow, validates the descriptor, and streams bounded **65,536-byte** positioned reads from that same handle, closing on end/cancel/error. It **does not hash the whole file before GET**; its upload hashes before immutable publication. Matching legacy output must not justify deleting Blood's stronger pre-response digest guard.
- Existing `server-admin.ts:maintenanceObjects` uses directly stored/cataloged opaque frame provenance and expects verified integrity aggregates plus a large full GET 503. It does not compare legacy full/range reads. The new fixture adds precisely that ordinary HTTP-written/read comparison, not a replacement label for the earlier test.
- `disk.c:nanosync_server_inspect` already reads/hash-checks with a **65,536-byte stack buffer**, capturing **80 header bytes + 32 digest bytes = 112 bytes**. `maintenance.blood:inspect_catalog` checks actual/catalog length, full checksum, parsed frame identity/type/vault/complete length and version. It handles large objects independently of the download cap, but **closes the file before returning**. Reopening by key after that inspection would not be the same verified descriptor.
- `Reply` currently owns `Vec<u8>`; `write_reply` emits headers with `reply.body.len()` and then the full body through `Native.reply`. `nanosync_server_reply` already loops over partial sends/EINTR/EAGAIN using poll, MSG_DONTWAIT/MSG_NOSIGNAL and one 10-second deadline **per call**. It is a bounded-send primitive, not a retained-file streaming API.

### Smallest proposed read-only streaming seam (not implemented)

Retain one private verified object descriptor across full verification and response. Factor the existing descriptor-opening/private checks and chunked inspector so an internal owned handle can be returned **only after** full catalog length/checksum/header validation, without path reopen. Keep storage lease/authorized vault lifetime, no-follow directory/file rules, regular ownership/mode/link validation and immutable cooperative-writer assumptions. Close exactly once on all preflight failures, EOF, send failures, shutdown and cancellation. This is not protection against arbitrary concurrent same-UID file mutation; such mutation remains outside the private immutable storage contract.

Use a narrow file-backed reply alternative beside the current small buffered reply, holding that handle plus total size and selected `[start,end)` span. Validate the existing range rules and prepare all success/error headers **before any response bytes**. Hash the entire object even for a tiny range; never stream unverified bytes while hashing, never verify one open then send another. Preserve pre-header missing/corrupt 503 handling and 416 headers, catalog/vault checks and current checksum/type/version headers. After verification, seek/pread the same descriptor and send only the selected span using the existing 64 KiB buffer/verifier machinery and transport send loop, with checked lengths/offsets and bounded allocation independent of total object size. An I/O failure after headers must close the connection, not append JSON or claim a complete response.

Carry **one response deadline across headers and all chunks**: calling today's `Native.reply` independently per chunk would reset the deadline and silently broaden existing transport behavior. Prefer factoring its existing send loop into an internal deadline-aware primitive, not introducing another transport stack. Existing C ABI today is `int64_t read(void*, const char*, unsigned char*, uint64_t)`, `int64_t inspect(void*, const char*, uint64_t, unsigned char*, uint64_t)` (capacity exactly 112), and `int32_t reply(int32_t, const unsigned char*, uint64_t)`; Blood slices expand to pointer/length. None returns a verified retained descriptor today. Any later minimal internal handle ABI needs explicit ownership/error cleanup tests, not an 8 MiB constant increase. Keep upload/request/JSON/chunk caps, formats, dependencies, discovery/defaults and existing small replies unchanged in this design slice; any future advertised download-limit semantics need separate review. Serial full-file verification remains a latency/availability limit, not solved by bounded memory.

## Commands, ABI and cleanup

Repository root, cached pinned offline tooling only, no CPU/target override. Actual owned output root: `/tmp/ns-server-large-read.XOaah4`; removed after inspection. Runtime roots are created beneath namespace-private `/tmp`, never a real deployment. Sandbox clears inherited environment, hides home, mounts checkout/host read-only, isolates network/PIDs and supplies disposable `/tmp`; only the owned build/output root is additionally writable. Network namespace contains only real loopback runtime traffic. Timeout is a safety guard, not test timing or a boundary selector. No sleeps or wall-clock correctness assertions.

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
git diff fe20891 -- packages/server-core/src/object-service.ts packages/server-object-storage/src/index.ts
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-large-read.XXXXXX)
export OUT
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview") > "$OUT/build.log" 2>&1
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
  "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/runtime.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts > "$OUT/tscheck.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/interop/server-large-read.ts" --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview"; readelf -l "$OUT/server-preview" | grep interpreter; ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview"; } > "$OUT/abi.txt" 2>&1
(cd blood-client && nix develop --offline path:. --command clang --version) > "$OUT/clang.txt" 2>&1
git diff --exit-code -- packages blood-client/server-storage blood-client/server-preview blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-server-large-read-current
```

Final runtime, strict TypeScript, fresh preview build and scoped hygiene all pass; hygiene has no squiggles. Codehygiene 0.5.0 advertises 0.8.0; no install/update. No Blood source changed, so no new Blood check/lint/test claims or broader suites.

Fixture-development corrections, not product results: initial legacy startup failed because `runServer` rejects port 0; the initial successful run used the existing loopback-port allocator. For the independent rerun t41 switched to a fixed loopback port inside the fresh namespace to avoid a reservation/rebind race. Next startup needed the normal private pepper provisioning and URL normalization. Attempted large `encryptRandomized` exposed its documented 4 MiB bound; switched to explicitly labelled existing opaque-frame provenance and ordinary legacy HTTP upload. A first 80-143 range clipped against the 99-byte control; final common range is 80-95. TypeScript required the existing branded checksum parser. Every failed attempt removed its scratch/stopped runtimes; the final table is solely the corrected passing run. Failed runtime logs contain only a fixed stage label, not exception/state payloads. Hygiene edits only wrapped dense lines.

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Nix Clang **21.1.8**, unchanged flake nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`. Preview: stripped dynamic ELF64 PIE, SYSV x86-64, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Links glibc **2.44-25** (including libm/dl/pthread), OpenSSL **3.5.8**, SQLite **3.53.3**, llhttp **9.4.3**, libunistring **1.4.2**, zlib **1.3.2**. Preview SHA-256 `a4f8f85dc814e3ad05071185930e961930534ed6d61a743ac4448a70f7afc66a`. No ABI/export/allowlist change, portable/support-floor or installed-service claim.

No malformed/security-attack cases, cryptanalysis, hostile mutation, external-root object access, production secrets, broad harness, browser/mobile/CLI launch, uploads to Blood, large decryptability, power-loss durability, distribution parity or streaming implementation is claimed. **The current 8 MiB download gap remains open.**

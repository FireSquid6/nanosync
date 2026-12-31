# Bounded HTTPS ordinary chunk smoke — clean `ddf9182`

## Result / scope

**PASS:** one fresh offline generic **normal CLI** build, copied outside checkout, one actual focused runtime in a fresh bwrap network/PID namespace and private tmpfs. Normal local init/vault creation, HTTPS password login/enrollment, local exact-device owner approval, authorized encrypted **4 MiB plaintext / 4,194,400-byte frame** PUT and exact GET, authenticated decryption and fixture equality, normal shutdown and private-state removal passed.

Started with clean worktree/index at `ddf9182`. Only `interop/server-deployment.ts`, the small fixture relay and its test, this evidence and the parity-checklist link change. No production code, routes, assets, dependency/default/pin changes, agents, goals, commits/push, deployment, signing, public service or mobile work. The coordinator independently ran the retained hash-checking runtime once; exact transfer/decryption and cleanup labels, empty outer stderr and both exit-0 labels passed. No independent rebuild or broader rerun. Owned scratch and pointer were removed; the local ignored `.cache/server-deployment-chunk-ddf9182/` archive retains only the runner, hashes, ABI and safe labels.

Read the existing six-request fixture and deployment evidence, ordinary chunk evidence/fixture, normal CLI provisioning and enrollment sources, `HttpRemote` framing/download checks, operations/security docs and README. Reused existing `encryptChunk`, `decodeRecoverySecret`, `unwrapMasterKey`, `decryptObject` and the normal HTTP ABI. Used exact framed Node-compatible HTTPS rather than adapting Fetch/HttpRemote to a fixture-specific CA. No legacy server/bootstrap or database injection.

## Opt-in and realized assertions

Append **`--ordinary-chunk`** after the existing four fixture arguments. Omitting it retains the six-request route set, small-body buffering, checks and shutdown; no vault or device is created. The successful opt-in runtime also executes all six original requests/checks before chunk setup. A separate no-flag runtime was not repeated.

1. Pinned Bun **1.4.2** and exact argv; new network/PID identities; namespace-local `/proc/net/dev` only `lo`; initially empty TCP/TCP6/UDP/UDP6 tables; completed private-loopback request then closed preflight listener.
2. umask 077; mode-0700 private tmpfs scratch and copied CLI, private HOME/TMPDIR/cwd, CLI PATH only its copied bin and `TERM=dumb`. No inherited proxy/CA/credential environment or helper/legacy executable in CLI PATH.
3. Normal `server init --server-dir ROOT --password-file FILE --json --non-interactive`, random disposable password, private file removed after successful initialization. No static password/token or metadata injection.
4. Before runtime, normal `server vaults create --server-dir ROOT --name 'TLS chunk fixture' --recovery-output FILE --json --non-interactive`. Existing supported receipt/recovery delivery and genesis publication, not fixture-generated server state.
5. Disposable one-day local CA and localhost SAN leaf via existing OpenSSL commands. Explicit per-request CA, `rejectUnauthorized: true`, SNI and standard `checkServerIdentity('localhost', cert)`; authorized TLS socket and exact loopback peer/port asserted on **every** request. No trust-store/environment installation or verification bypass. CA/leaf keys exist only in private tmpfs.
6. Normal copied CLI `server run --server-dir ROOT --web-ui --external-origin https://localhost:TLS_PORT --trusted-proxy 127.0.0.1 --host 127.0.0.1 --port BACKEND_PORT --json --non-interactive`. Listening-line/early-exit event barrier, live `.sync-owner`, exactly two private IPv4 loopback listeners. Existing capabilities/admin/session/logout checks pass unchanged, with six completed relays.
7. HTTPS `POST /v1/auth/password` `{protocolVersion:1,password}` -> 200, fresh sessionToken in memory; `POST /v1/auth/enrollments` with random UUID/fingerprint and normal device fields -> 202/pending. Copied CLI `server devices approve --server-dir ROOT --device-id UUID --json --non-interactive` -> success. HTTPS `GET /v1/auth/enrollments/status` -> 200/approved. No device-admin/static credential shortcut.
8. Authenticated `GET /v1/recovery-wrap` with `X-Nanosync-Vault-Id` -> 200/no-store. Decode normally delivered recovery file, unlink it, unwrap master using existing client crypto; clear recovery bytes and finally master bytes. No exported recovery/token/master, or retained client credential file.
9. Deterministic plaintext `byte[index] = index % 251`, exactly 4 MiB. Existing `encryptChunk` produces ordinary chunk frame of exactly **4,194,400 bytes**. Only this generated exact object path is admitted by the relay.
10. HTTPS `PUT /v1/objects/chunk/OBJECT_ID`: Bearer token, vault UUID, explicit **Content-Length 4194400**, protocol/object-format version **1**, frame SHA-256 and fresh random **Idempotency-Key**. Exact ordinary frame body -> **201**, exact `{"protocolVersion":1,"status":"stored"}`, no-store.
11. HTTPS authorized GET of the same object -> **200**, octet-stream, protocol/object-format **1**, type **chunk**, exact checksum, no-store. Content-Length, if supplied on the TLS wire, must equal the reference (same allowance as existing HttpRemote for Bun streaming framing). Read only up to reference length, await response end, compare all bytes to the uploaded frame, then existing `decryptObject` authenticates frame/checksum/GCM/keyed chunk identity; compare every decrypted byte to the original fixture.
12. Exactly **10 small requests + 2 object requests**, no relay error. SIGTERM exit 0, exact normal stopped JSON, no password in server streams, `.sync-owner` absent, backend listener closed, awaited TLS stop and zero listeners. Owned scratch recursively removed with absence assertion; namespace exit also destroys remaining namespace PIDs/tmpfs.

Only fixed labels escaped the runtime wrapper; stderr was captured in memory, never emitted. No request/server raw traces, password/cookie/CSRF/token, UUID/object identifiers, key/certificate, database, recovery or ciphertext retained. The retained ABI log is ordinary `ldd` output only. Host build log and build store were removed after success; the retained build/runner directory contains no runtime state or credentials.

## Streaming relay: precise claim and limits

`interop/server-deployment-relay.ts` passes **`incoming.body` directly to Fetch**, `redirect:'error'`, `duplex:'half'`, then **`response.body` directly to Response**, retaining status and all upstream response headers at the Fetch boundary. There is no arrayBuffer/text/Blob/concat/clone/tee, body-sized allocation, producer loop, or independent queue in the object branch. Backpressure/cancellation are delegated to Bun's Fetch/ReadableStream implementation, not a custom pump. The caller validates exact TLS origin/Host, no query, exact generated object path, GET/PUT, and no Forwarded/X-Forwarded-* headers; target is the fixed owned backend origin. Redirects are errors, so authorization cannot be redirected to another origin. Only explicit header names are copied, including Content-Length, protocol/object-format versions, checksum, Idempotency-Key, vault and authorization. No forwarding header is requested or sent.

The small admin/setup branch still buffers only its small fixture messages. The **endpoint verifier**, not the relay, intentionally collects the bounded frame to compare/decrypt; endpoint buffering is not claimed to be streaming. Bun may choose chunked HTTP response framing despite a copied Content-Length: the fixture does not claim end-to-end preservation of download transfer framing or inspect every transport-generated wire header. It does pass through response headers unchanged in source/test and verifies the listed protocol/cache headers on the real TLS download.

Deterministic unit test replaces request/response `arrayBuffer` with throwing functions, asserts exact request-body stream identity and header equality at upstream entry, status/response header equality, and gates **both streams** on explicit synchronization. Relay returns before the gate opens; endpoint consumption after release yields exact test bytes. This proves the relay does **not collect a whole request or response**. Source inspection plus this test and real round trip passed. It does **not** measure Bun-internal/TLS/kernel buffering, peak RSS, real nonwritable backpressure, slow readers, concurrent transfers, sustained load or production proxy limits. No sleeps or wall-clock correctness assertions.

This is a route-bounded test TLS terminator / compatibility smoke, **not a production/general proxy, load proof, deployment support or release gate**. Existing production cryptography review and server cutover gates remain open.

## Fixed runtime result

```text
PINNED_REPLAY_INPUTS_PASS
PRIVATE_NAMESPACE_LOOPBACK_PASS
HTTPS_CAPABILITY_AND_ADMIN_PASS
HTTPS_OWNER_SESSION_LOGOUT_PASS
HTTPS_ORDINARY_CHUNK_EXACT_DECRYPTED_PASS
CLOSED_SHUTDOWN_PASS
PRIVATE_STATE_REMOVED
FIXTURE_EXIT_0
NAMESPACE_EXIT_0
```

One actual runtime invocation; no blocker or retry. Before runtime, strict TypeScript found and corrected only callback-counter literal narrowing; the existing login response field was checked against client source before execution. No protocol or production workaround.

## Build / ABI

- Host Linux **7.0.0-48-generic**, x86_64 GNU/Linux, host glibc **2.43**; bubblewrap **0.11.1**, readelf **2.46**.
- Blood **0.0.23 #304e45c1**, store vintage **ce5d0f30**, `/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood`; unchanged cached local flake/lock.
- Bun **1.4.2**, `/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun`; OpenSSL `/nix/store/8yv4f7k9phr5nri7z1sb3pm4f40q5wlb-openssl-3.5.8-bin/bin/openssl` (**3.5.8**).
- Fresh CLI **5,470,560 bytes**, stripped ELF64 little-endian x86-64 dynamic PIE/SYSV, Linux ABI note **3.10.0**, GNU property **x86-64-baseline**, direct GLIBC versions through **2.42**. Interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`.
- Resolved Nix libraries: glibc **2.44-25** (m/pthread/c/dl/resolv), llhttp **9.4.3**, OpenSSL **3.5.8** crypto/ssl, SQLite **3.53.3**, curl **8.22.0**, libunistring **1.4.2**, zlib **1.3.2**, nghttp3 **1.17.0**, ngtcp2 **1.23.0** + crypto_ossl, nghttp2 **1.70.0**, libidn2 **2.3.8**, libssh2 **1.11.1**, libpsl **0.21.5**, krb5 **1.22.2**, zstd **1.5.7**, brotli **1.2.0**, keyutils **1.6.3**.
- No FFI/native ABI, pins or product-code change. Nix-dependent artifact; no static/portable/general CPU or libc floor claim.

SHA-256 at the successful runtime (exact inputs retained):

```text
e149c29943d8f37d0b2c0bc670f64b9ec44a24b39a32f1bd461968f451831356  nanosync-generic
eb2dfae474804e76d9648633bb48e22ebffb78cac6625088a35a2315a38080b0  interop/server-deployment.ts
dd4fce701986f774ea146a3f7831ebcbe99938c7a1958ed534ac8b53567140cd  interop/server-deployment-relay.ts
7a0b595c666976b00645d8722e336acbd43383ad247abe6f38fa51000a58a6f3  interop/server-deployment-relay.test.ts
```

## Exact commands / one t41 replay

From repo root, actual OUT **`/tmp/ns-tls-chunk.FJbt5O`**. Fresh build exactly once:

```sh
set -eu
OUT=$(mktemp -d /tmp/ns-tls-chunk.XXXXXX)
chmod 700 "$OUT"
printf '%s\n' "$OUT" > /tmp/ns-tls-chunk-current
chmod 600 /tmp/ns-tls-chunk-current
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
/usr/bin/bwrap --unshare-net --die-with-parent --new-session --bind / / \
 --proc /proc --dev /dev -- /bin/bash -ec '
 cd blood-client
 BLOOD_OFFLINE=1 BLOOD_DAEMON=0 BLOOD_CPU=generic nix develop --offline path:. \
  --command blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync-generic"
' bash "$OUT" >"$OUT/build.log" 2>&1
# Success checked before proceeding; failure would stop without emitting raw log.
rm "$OUT/build.log"
sha256sum "$OUT/nanosync-generic"
file "$OUT/nanosync-generic"
stat -c 'CLI_BYTES_%s' "$OUT/nanosync-generic"
readelf -l "$OUT/nanosync-generic" | grep interpreter
readelf -n "$OUT/nanosync-generic" | grep -E 'ABI:|ISA|x86|Linux'
readelf --version-info "$OUT/nanosync-generic" | grep -oE 'GLIBC_[0-9.]+' | sort -Vu | tail -1
ldd "$OUT/nanosync-generic" > "$OUT/abi.log"
```

Strict focused TS and test (passed):

```sh
node_modules/.bin/tsc --noEmit --strict --noUncheckedIndexedAccess --target ESNext \
 --module ESNext --moduleResolution bundler --allowImportingTsExtensions \
 --skipLibCheck --types bun blood-client/interop/server-deployment.ts \
 blood-client/interop/server-deployment-relay.ts blood-client/interop/server-deployment-relay.test.ts
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun test blood-client/interop/server-deployment-relay.test.ts
```

Actual retained **`verify.sh`** checks SHA-256 of itself, fixture, relay and binary before runtime. It then executes exactly:

```sh
REPO=/home/firesquid/worktrees/nanosync/parity-cli
OUT=/tmp/ns-tls-chunk.FJbt5O
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
 --ro-bind / / --tmpfs /home --ro-bind "$REPO" "$REPO" \
 --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
 --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin \
 --chdir "$REPO" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
 /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun -e '
const child=Bun.spawn([process.execPath,"blood-client/interop/server-deployment.ts",...process.argv.slice(1)],{stdin:"ignore",stdout:"pipe",stderr:"pipe"});
const [code,out,err]=await Promise.all([child.exited,new Response(child.stdout).text(),new Response(child.stderr).text()]);
const labels=["PRIVATE_NAMESPACE_LOOPBACK_PASS","HTTPS_CAPABILITY_AND_ADMIN_PASS","HTTPS_OWNER_SESSION_LOGOUT_PASS","HTTPS_ORDINARY_CHUNK_EXACT_DECRYPTED_PASS","CLOSED_SHUTDOWN_PASS","PRIVATE_STATE_REMOVED"];
for(const line of out.split("\n"))if(labels.includes(line)||/^SMOKE_BLOCKED_[a-z_]+$/.test(line))console.log(line);
if(err.length)console.log("FIXTURE_DIAGNOSTIC_CAPTURED_NOT_EMITTED");
console.log(code===0?"FIXTURE_EXIT_0":"FIXTURE_EXIT_NONZERO");process.exit(code===0?0:1);
' "$OUT/nanosync-generic" \
 /nix/store/8yv4f7k9phr5nri7z1sb3pm4f40q5wlb-openssl-3.5.8-bin/bin/openssl \
 "$(readlink /proc/self/ns/net)" "$(readlink /proc/self/ns/pid)" --ordinary-chunk
```

Timeout is failure containment only, not a performance/readiness check. Namespace failures or runtime failures stop; no privilege escalation or alternate network workflow.

**t41: run once, no rebuild**, while this exact checkout/input digest is available:

```sh
bash /tmp/ns-tls-chunk.FJbt5O/verify.sh
# Then delete only this owned handoff and its locator:
rm -rf -- /tmp/ns-tls-chunk.FJbt5O
rm -- /tmp/ns-tls-chunk-current
test ! -e /tmp/ns-tls-chunk.FJbt5O && test ! -e /tmp/ns-tls-chunk-current
```

No worker/server remains running. Retention is intentionally temporary for this one replay. The build store was already removed and absence checked; binary mode 0700, runner 0700, safe logs/manifest 0600 within owned mode-0700 OUT. `replay.sha256`, `runtime-phases.log` and `abi.log` contain only safe source/artifact digests, fixed labels and dynamic-library metadata.

## Final checks / omissions

- Strict TS, deterministic relay test **1/1**, single fresh offline CLI build and single actual opt-in isolated runtime passed; exact replay digests and `git diff --check` passed, index empty.
- Scoped offline codehygiene **0.5.0**: relay and test clean; existing-file changes report three formatting-only dense-line/layout flags. Kept the exact executed fixture rather than churn it after the single run. Tool advertises 0.8.0; nothing installed/updated.
- No full-workspace/native/browser/other-platform suite, deployment, general proxy, resource/load/slow-client or adversarial matrix. No claim to replace product defaults or close parity/release gates. Download wire Content-Length is optional as above; runtime library buffering/backpressure behavior is not quantified. t41 independent replay/integration still required.

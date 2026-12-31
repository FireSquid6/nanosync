# One authorized interrupted-upload recovery at clean `38723f3`

Started clean at `38723f326e0a45062f117f318043314c4211724a`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **t41 independently checked the tracked snapshots and observer digest, rebuilt, and reran the archived runner with only its archive directory changed to fresh owned scratch. Native/ASan and strict TS passed, and all four runtime modes matched the archived fixed labels and empty diagnostics. Both owned directories were removed.** No agents, goals, staging, commit or push.

Only the two existing upload test/caller files, this evidence and a checklist annotation change. No production/default, pin, dependency, host, mobile or release changes. Existing upload-overlap remains the default of the upload opt-in; other large-read branches are untouched. This is one ordinary client disconnect/retry on each disposable owned fixture, not crafted exploitation, an abuse test or production traffic.

## Source contract and observed lifecycle

Read `transport.c` receive/slot teardown, `server.blood` serving loop, request/error reply encoding, `objects.blood` upload/download, `auth.blood` operation/replay/persist, storage object-key and native disk staging/publication, the existing fixture/caller and prior upload evidence. Native `recv <= 0` takes a refused slot; the serving loop maps its zero classification to 400 `MALFORMED_REQUEST`, before decoding/authorization/upload-handler entry. The usual `error_reply` body is `{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}`. Upload replay ordinarily returns JSON 200; fresh publication returns 201 `stored`. These source expectations were then checked, not substituted for runtime observations.

Each invocation reuses normal bootstrap/login/enrollment in disposable state, stops/reaps legacy, checks the lease, and encrypts a fresh chunk from 4,194,304 deterministic plaintext bytes with the enrolled vault key. The valid frame is 4,194,400 bytes; it was not uploaded during bootstrap. Master bytes are cleared after encryption. No direct fixture credential/catalog/object writes.

New opt-in: `NS_TEST_UPLOAD_EARLY_EOF=true`, requiring `NS_TEST_UPLOAD_INGRESS=/absolute/recv.so`. Unsupported values or missing observer fail assertion. Existing mutually exclusive large-read options remain excluded by the upload observer. Both preview and copied CLI use the same `uploadIngress` helper and test-only observer.

1. No readiness HTTP precedes the PUT. Use the exact ordinary authorized header and stable frame snapshot from the existing fixture: original object target, Host/port, Bearer, vault, Content-Length, protocol/object versions, checksum, idempotency key `authorized-upload-ingress-single-chunk`, connection-close. Send **header plus exactly 65,536 body bytes**; withhold the rest.
2. Await the positive actual native receive-count total **`header.length + 65536`**, with zero observed upload response bytes, no EOF and the client socket still live. The pre-release completion sentinel races startup/receive barriers. Only then release that sentinel and call `socket.end()` with no additional bytes: ordinary write-half-close, retaining the read side.
3. Observe **actual exact HTTP/1.1 400 Response**, exact error body above, Content-Length equal to body length, Connection close, no transfer encoding and actual EOF. Counts remain exactly `header.length + 65536`. No reset-only or silent-close claim; both tested binaries actually replied with this 400.
4. **Before any retry**, perform a normal independent authorized GET of that same object: exact 404, body `{"protocolVersion":1,"code":"NOT_FOUND","message":"Request failed"}`, framing and EOF. Drain its native count, then open the owned server's metadata database **readonly**, selecting only `count(*)`: zero catalog rows for exact vault/object and zero idempotency rows for exact operation `put-object-v1.${vault}` and exact key. The latter covers all principals/devices for that operation/key, hence also this enrolled caller. This fixture uses the new nonlegacy vault layout. No credential, receipt, schema, request digest or result contents are selected or dumped. Also require absence of the exact published `objects/v1/<vault>/<kind>/<first-two-id-bytes>/<id>` path and an empty `objects/.nanosync-tmp` directory. No schema enumeration or direct mutation. The completed refusal/GET and serial handler ownership make this a quiescent selected-state assertion, not a negative wait.
5. Only after all absence checks, create another ordinary connection and send **the identical header buffer and entire original frame**, retaining the SAME idempotency key. Require **exact 201** and `{"protocolVersion":1,"status":"stored"}`, framing and EOF, not 200/replayed or `alreadyPresent`. Require cumulative receive total `header.length + 65536 + getHeader.length + header.length + frame.length`.
6. A further ordinary authorized GET must return 200, exact checksum header, framing/EOF and byte-for-byte equality with the whole original ciphertext. Drain that GET's exact count too. No separate decryption claim.
7. SIGTERM exits 0, exact normal preview URL-only or copied-CLI start/listening/stopped streams, empty stderr, lease absent and listener probe ECONNREFUSED. Destroy peers/reporting streams, await child close/reaping and remove/assert absence of scratch. Outer cleanup checks no owned OUT-prefixed process survived, then removes/asserts absence of OUT. Failure paths kill/reap only owned children too.

The observer is unchanged, SHA-256 `e3f15a535873285cec0524ba332ff4db27e52bc40674f8b00266074d19ed6016`. It preserves recv bytes/result/errno and reports only positive counts through inherited fd 3: native eight-byte little-endian uint64 on this Linux x86_64 ABI, decoded with `readBigUInt64LE`. Counts are <=16 KiB each, cumulative <=9 MiB, continuously drained; no payload/credential/path logging. Because counts lack socket identity, attribution depends on the deliberate one-request-at-a-time ordering. EOF reports no positive count; actual response EOF is its positive completion barrier. No sleeps, negative timeouts, latency or load assertions. Native receive does not prove authorization or upload-handler entry before body completion.

## Verification, exact commands and teardown

All first-run gates passed; no blocker/retry-to-pass. Fresh pinned offline preview and CLI builds, strict TypeScript with `--noUncheckedIndexedAccess`, unchanged native and ASan ingress executions, **both original overlap modes** and **both early-EOF modes**, all exact-byte/stream/teardown checks above. Copied CLI uses the existing private prefix with spaces, cwd outside checkout, private HOME/XDG, absent legacy fallback and namespace port 7341; preview uses its existing port-zero launcher. Each mode gets an independent namespace and bootstrap.

Inactive ignored local archive: `.cache/server-upload-eof-38723f3/`. Contains exact TS snapshots, rerunnable stop-first-failure runner, static/native logs, ABI metadata, hygiene and **fixed safe labels only** from runtime. No runtime raw streams, database, credentials, HOME, store, binaries or scratch retained. Actual owned OUT `/tmp/ns-upload-ingress.qFbyqi` was removed. Archive runner SHA-256 `9f5f95b2bbbcb330c964313f9cb355ef680a72e261007f15d3ac94bf4a8d6e86`; upload helper `d8db0c246ba79b7d9890fb59e5329b81803ffec9fb9dad45fccc48c98bcc831a`; caller `65d2809d0533420ec5c7dc4d60e68e3d16c443c16c374eeb6444b775ccc045f5`.

Exact executed entry commands, repository root:

```sh
bash -n .cache/server-upload-eof-38723f3/run.sh
bash .cache/server-upload-eof-38723f3/run.sh > .cache/server-upload-eof-38723f3/run-safe.log 2>&1
```

Runner checks HEAD/unchanged production, dependency and observer paths, and stops on first failed gate. Cached tools and fresh build (no target/CPU override):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
ROOT=$PWD
OUT=$(mktemp -d /tmp/ns-upload-ingress.XXXXXX)
chmod 700 "$OUT"
cp -a blood-client "$OUT/source"
mkdir -m700 "$OUT/home"
(cd "$OUT/source" && nix develop --offline path:. --command bash -c '
 set -eu
 blood --version; clang --version
 clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$1/recv.so"
 for variant in native asan; do
  flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
  clang -std=c11 -fno-trigraphs -Wall -Wextra -Werror -Wno-trigraphs \
   -Wno-unused-command-line-argument $flags interop/server-ingress-test.c -lcrypto -lllhttp -o "$1/ingress-$variant"
 done
 blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
 blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
sandbox() {
 /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --tmpfs /sys --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
sandbox "$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess \
 --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler \
 --allowImportingTsExtensions --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable \
 blood-client/interop/server-large-read.ts blood-client/interop/server-upload-ingress.ts
sandbox "$OUT/ingress-native"
sandbox "$OUT/ingress-asan"
```

For each `scenario in overlap early-eof` and each `mode in preview cli`, the runner executes the following with `eof=()` for overlap or `eof=(NS_TEST_UPLOAD_EARLY_EOF=true)` for early-eof; `binary=server-preview; args=()` for preview or `binary=nanosync; args=(--cli-server-run)` for CLI:

```sh
sandbox /usr/bin/env NS_TEST_UPLOAD_INGRESS="$OUT/recv.so" "${eof[@]}" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/$binary" "${args[@]}" \
 > "$OUT/runtime.stdout" 2> "$OUT/runtime.stderr"
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene \
 blood-client/interop/server-upload-ingress.ts blood-client/interop/server-large-read.ts --json
```

The archived runner includes exact namespace preflight and capture/cleanup code: different actual kernel net/PID namespace identities, only `lo`, `/tmp` tmpfs, empty private `/sys`, bidirectional real loopback send/recv; hidden home, readonly host/checkout, only owned OUT additionally writable. External timeout is solely a hang guard. It whitelists anchored fixed guest labels and also requires **entire** guest stdout equal the expected ordered labels and stderr empty; raw streams remain in disposable OUT and are deleted. New early-EOF preview labels:

```text
ORDINARY_BOOTSTRAP_COMPLETE_LEGACY_STOPPED
UPLOAD_NATIVE_HEADER_AND_65536_BODY_BYTES_RECEIVED
UPLOAD_WRITE_HALF_CLOSED_EXACT_400_MALFORMED_REQUEST_EOF
BEFORE_RETRY_AUTHORIZED_404_NO_CATALOG_PUBLICATION_STAGE_OR_KEY_RESULT
INDEPENDENT_SAME_KEY_ORIGINAL_FRAME_EXACT_201_STORED
AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF
PREVIEW_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED
UPLOAD_CHILD_REAPED_PEERS_OBSERVER_CLOSED
UPLOAD_SCRATCH_REMOVED_RUNTIMES_REAPED
```

CLI prepends `COPIED_CLI_PORT_ZERO_REFUSED` and substitutes `COPIED_CLI_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED`. Existing overlap labels/order also pass unchanged. Each exit is 0. Outer labels include `EXACT_ORDERED_GUEST_LABELS_STDERR_EMPTY`, `BOUNDED_AUTHORIZED_UPLOAD_EOF_AND_OVERLAP_PASS`, `CLEANUP_NO_OWNED_PROCESSES`, `CLEANUP_OWNED_OUT_REMOVED`.

ABI: Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store `ce5d0f30`), Clang 21.1.8 x86_64-unknown-linux-gnu, Bun 1.4.2, bubblewrap 0.11.1. Both fresh binaries are stripped ELF64 little-endian dynamic PIE, GNU/Linux 3.10.0 note, loader `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; both import `recv@GLIBC_2.2.5`, observer defines `recv`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25 and CLI curl 8.22.0 dependency chain retained. Built SHA-256: preview `1767f25d08f6a98f9f5665a5ab50f68a488a05a34b9851c9f8be382958c709ae`, CLI `e4149939ccb438976a68ba6285019be0d6308122536b13c589e2e469d40be0de`, observer `76c43b3fa2286ea5d0534afee4ec76091bba8222200ab161073e1c1679817ff1`. Coordinator rebuild digests: preview `cb1c348eb80469771f52428b499535a18f8f146806ba49ed8c56d3bdca8a6cfb`, CLI `8f463f2749e85106f851e4f1489e56dddf0b6c046a325b04770385077bb2af60`, observer `ac7bd9e6bd1384396fc092f4cec02d29451a69a5ee5aea721eca1332d822f9e7`. Same observed ELF64 PIE/loader ABI; no byte-identical-build or portable support-floor claim.

Hygiene reports no helper squiggles; three unchanged caller flags remain out of scope. Installed 0.5.0 advertises 0.8.0; no update/install. No full Blood test/check/lint, default large-read matrices, old Python ingress, browser/egress, mobile, release or load suites rerun. One bounded disconnect lifecycle only: no streaming storage/resume offsets, concurrent handler/SQLite work, security/availability, 64 GiB or broad parity claim; all checklist gates remain open.

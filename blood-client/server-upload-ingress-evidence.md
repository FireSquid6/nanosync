# One authorized upload / second health receive proof at clean `1217d8d`

Started clean at `1217d8dc5c4e7caacc5f1a2bcf3eb38be55c00c4`, matching locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **t41 independently checked the two fixture snapshots and unchanged observer digest, then rebuilt and ran the archived runner with only its archive directory redirected. Exact ordered preview/CLI labels and empty stderr matched, including native/ASan, strict TypeScript, shutdown and cleanup.** No agents were launched or contacted.

Only `interop/server-upload-ingress.ts`, an opt-in branch in `interop/server-large-read.ts`, this evidence and the checklist annotation change. No production behavior, dependencies, pins, defaults, host/mobile/release work, staging, commits, push or goals. Read the ingress evidence, unchanged Python recv-barrier fixture and C observer, ordinary large-read bootstrap/copied-CLI setup, `HttpRemote.upload`/download and encryption helpers, and normal Blood routing/authorization. No malformed, unauthorized, oversized or vulnerability traffic.

## What passed, and what exactly the barrier proves

Two independent isolated invocations passed: the normal preview and the ordinary CLI copied to a private prefix with spaces, cwd outside the checkout, private HOME/XDG roots and absent legacy fallback. Each invocation uses the existing ordinary legacy bootstrap/login/enrollment workflow on disposable loopback storage, stops/reaps that bootstrap server, checks lease release, then starts the freshly built Blood binary. **No legacy upload-concurrency result is claimed.** The copied CLI's existing port-zero refusal check runs without the observer, before bootstrap; the tested ordinary `server run` uses fixed namespace port 7341.

The opt-in branch calls the existing `encryptChunk` on 4,194,304 deterministic plaintext bytes (`index % 251`) with the genuinely enrolled vault master key. The resulting valid chunk frame is **4,194,400 bytes**, below the unchanged 8,388,608-byte upload cap. This is ordinary generated ciphertext, not an opaque framing-only object. The master buffer is cleared after encryption. There is exactly **one object upload to each observed Blood process**, with a fresh chunk not uploaded during bootstrap. No direct credential/catalog/object writes or bootstrap-upload bypass in that process.

1. Observe startup streams only. **No health/capability/readiness HTTP request precedes the upload.** The recv counter starts at zero. Copy the frame into a stable local snapshot; build normal PUT request-target, exact Host including port, enrolled Bearer authorization, vault, exact Content-Length, protocol/object format 1, ciphertext SHA-256, idempotency key and connection-close fields. These match the ordinary `HttpRemote.upload` immutable fields; a raw socket is used only to withhold the body. No Origin header is emitted, as with the ordinary non-browser bearer request.
2. Send the complete header and **65,536 frame/body bytes only**. Wait for positive actual native `recv` counts to total **`header.length + 65536`**, not a connect/write callback or a socket's sent-byte counter. `header.length` is the actual encoded Buffer length, including request line, Host/port, authorization and every CRLF through the empty line. Thus no header byte can be mistaken for body-prefix evidence. The body is still missing 4,128,864 bytes.
3. Only after that barrier, create a second peer and send one ordinary health GET. Require status `HTTP/1.1 200 Response`, the exact body `{"protocolVersion":1,"status":"ok"}`, exact Content-Length, no transfer encoding, connection-close and actual EOF. Drain counts to **`header.length + 65536 + healthHeader.length`**. The upload's client state still records only its prefix sent, zero observed response bytes, no EOF and an undestroyed socket. An upload EOF/completion/error also races the barrier/health and fails the fixture. These are event/state assertions, **not a negative timeout** or latency guarantee.
4. Only now send the exact remaining snapshot bytes. Require actual **201**, exact `{"protocolVersion":1,"status":"stored"}`, exact framing/EOF, and cumulative native receive total **`header.length + frame.length + healthHeader.length`**. No alternate already-present success, upload retry or reconstructed body.
5. Perform an ordinary authorized object GET, require 200/framing/EOF, checksum header equality and **byte-for-byte ciphertext equality** with the whole source frame. Drain the exact GET header count too. No later request races any earlier count boundary. No separate decryption assertion is made.
6. SIGTERM exits 0, expected preview URL-only streams or ordinary CLI human start/listening/stopped streams are exact, stderr is empty, `.sync-owner` is absent and reconnection returns ECONNREFUSED. Close/destroy all peers and observer streams, await child `close` (reaping), and remove/assert absence of private scratch. Failure cleanup kills/reaps only its own unfinished child and destroys its sockets/streams too.

The existing `server-ingress-recv.c` is **unchanged** (SHA-256 `e3f15a535873285cec0524ba332ff4db27e52bc40674f8b00266074d19ed6016`). It preserves recv bytes, return value and errno and emits one native uint64 count only after each positive recv. `recv@GLIBC_2.2.5` is imported by both tested binaries; the interposer defines `recv`. ABI here is Linux x86_64, little-endian, eight-byte native uint64, read by `readBigUInt64LE`. Child fd 3 is a fixture-only inherited reporting channel. The parent continuously drains it, including during full upload/readback; it keeps only a cumulative number and up to seven fragmented event bytes between callbacks, not a per-recv history. Each count must be positive and <=16 KiB, aggregate <=9 MiB; equality is checked at every request boundary. Response buffers have explicit fixture bounds. This avoids a blocked reporting channel being confused with production ingress behavior. Counts contain no payload, credential, object ID or path.

Because that observer has no fd identity, its attribution depends deliberately on this isolated process/request ordering. At the first barrier there is only the upload peer. At the health barrier the upload cannot send more; all previously counted bytes are drained. This proves **actual native receive of a valid partial upload**, not entry into the upload handler, authorization before body completion, parsing-before-event at the instant of notification, or handler concurrency. The subsequent ordinary 201/readback establishes the request's normal authorization and storage success.

## Exact verification and safe capture

All first-run gates passed; no blocker/retry-to-pass. Fresh pinned offline preview/CLI builds; C11 warnings-as-errors compilation of the unchanged observer and native ingress fixture; native and ASan ingress executions with no sanitizer diagnostics; strict TypeScript including `--noUncheckedIndexedAccess`; both real-kernel upload invocations and cleanup. No full Blood suite/check/lint, ordinary large-read modes, old Python ingress runtime, egress/browser/assets or load regression was rerun in this bounded slice; their earlier evidence is historical, not relabelled.

Inactive rerunnable archive: `.cache/server-upload-ingress-1217d8d/` (ignored, local). It contains `run.sh`, byte-identical snapshots of the two TS candidates, compiler/static/native logs, ABI metadata, hygiene output and fixed safe guest labels only. No binaries, stores, HOME, credentials, database, runtime raw streams or traces retained. Runner SHA-256: `3f3d6f6fe0ccbbd6d065cb460fae8df80341bfe033934053e1d4cf0945e37335`. TS snapshot digests:

- `server-upload-ingress.ts`: `becb418c4fbd21fdddeb302694a60140280714f1a5fc47fcc9dc62d35e8b199a`
- `server-large-read.ts`: `3cc0ddc505e4885e01d334fc6cf3eb9b42336fd9112facc603bfbe1f6a17560d`

Repository root, exact executed entry commands:

```sh
bash -n .cache/server-upload-ingress-1217d8d/run.sh
bash .cache/server-upload-ingress-1217d8d/run.sh > .cache/server-upload-ingress-1217d8d/run-safe.log 2>&1
```

The runner stops at the first failing gate, checks HEAD and unchanged production/dependency/observer paths, copies the Blood workspace to fresh mode-0700 `OUT/source` and uses disposable `OUT/store`. Its exact cached tools/build commands are:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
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
```

No CPU/target override or downloads. Actual owned OUT was `/tmp/ns-upload-ingress.r6BHSD`, removed after verification. Runtime wrapper and exact principal invocations:

```sh
ROOT=$PWD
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
sandbox /usr/bin/env NS_TEST_UPLOAD_INGRESS="$OUT/recv.so" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox /usr/bin/env NS_TEST_UPLOAD_INGRESS="$OUT/recv.so" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene \
 blood-client/interop/server-upload-ingress.ts blood-client/interop/server-large-read.ts --json
```

Before those runtime gates the archived runner verifies actual net/PID namespace identities differ from the parent, only `lo` exists, `/tmp` is mounted tmpfs, private `/sys` is empty, and real bidirectional private loopback send/recv works. Home is hidden, checkout/host read-only, only owned OUT additionally host-writable. No public networking or human desktop. External timeout is a hang guard, never a success/ordering threshold; no sleeps or clock manipulation.

Raw runtime stdout/stderr stay in disposable OUT. Only an anchored whitelist of fixed labels is copied out; success additionally requires the **entire guest stdout** equal the expected ordered label list and empty stderr. Both modes emit, in order:

```text
ORDINARY_BOOTSTRAP_COMPLETE_LEGACY_STOPPED
UPLOAD_NATIVE_HEADER_AND_65536_BODY_BYTES_RECEIVED
HEALTH_EXACT_200_EOF_WHILE_UPLOAD_PARTIAL_NO_RESPONSE
UPLOAD_REMAINDER_NATIVE_RECEIVED_EXACT_201_STORED
AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF
PREVIEW_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED
UPLOAD_CHILD_REAPED_PEERS_OBSERVER_CLOSED
UPLOAD_SCRATCH_REMOVED_RUNTIMES_REAPED
```

CLI additionally begins with `COPIED_CLI_PORT_ZERO_REFUSED` and substitutes `COPIED_CLI_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED` for the preview stream label. Both guest exits are 0. Outer labels confirm `EXACT_ORDERED_GUEST_LABELS_STDERR_EMPTY`, `BOUNDED_AUTHORIZED_UPLOAD_INGRESS_PASS`, `CLEANUP_NO_OWNED_PROCESSES` and `CLEANUP_OWNED_OUT_REMOVED`. Normal child waits and PID namespace teardown contain/reap runtime processes; outer cleanup additionally checks `/proc/*/cmdline` for exact owned OUT-prefix survivors before deleting OUT and asserting absence.

Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8 `x86_64-unknown-linux-gnu`, Bun 1.4.2, bubblewrap 0.11.1. Both binaries are stripped dynamic ELF64 PIE with GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Recorded dependencies include llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25; CLI also retains its existing curl 8.22.0 chain. No production/FFI/ABI change or portable support-floor claim. Built SHA-256:

- Preview: `79cc1e225ba5e48d7aa54fd7a83ac5d50b5b2a7b388c9b313f931e9fd4a74fca`
- CLI: `b5f62adfca2ae488cb8d51ba1ea14a165e585265c744506a05671a3de4f4361e`
- Receive observer: `ebd1f79eb9d45c269fda030d543203b00d022771d58b30c10e5629c0c5d583dd`

Offline codehygiene found no squiggles in the new helper; the three flags in unchanged large-read lines were left out of scope. Installed 0.5.0 advertises 0.8.0; no update/install.

**Limits:** one valid bounded partial upload plus one health completion per invocation; RECEIVE ONLY. No simultaneous handlers, egress overlap, asynchronous disk work, prolonged upload, 64 GiB, load/availability, broader legacy concurrency, release/deployment/platform or support claim. Existing caps/deadlines/serial owner and all parity gates remain unchanged/open. The coordinator rebuild checked the same ELF64 PIE/loader ABI and reported preview `82723a41c107e79bfdfe8a1d3a5a50f6476d815cc5ba70adbd57b847208c59e8`, CLI `84956c4c178c525dd616bf6e0cc99c2e22eee776599cca03b3d9eec39f6a18ff`, and observer `da013f425b8135e626082545ddf5fc6ea604b0faf4870cfb29f579f0a4a613c9`. No byte-identical rebuild or cause for digest differences is claimed. Owned scratch and verification wrapper were removed.

# Two authorized uploads, opposite-order completion at clean `e55ce41`

Started clean at `e55ce41f24183df3b72840b7119abf123676ae63`, equal to locally recorded `origin/blood-rewrite`. `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. **t41 independently rebuilt and reran the archived runner in fresh owned scratch. All six exact ordered preview/CLI modes, native/ASan, strict TS, empty diagnostics and cleanup passed.** No agents launched/contacted, goals, staging, commits or push.

Only `interop/server-upload-ingress.ts`, its opt-in caller `interop/server-large-read.ts`, this evidence and the checklist annotation change. Read the upload-ingress/EOF evidence, existing helper/caller, unchanged native recv observer, ordinary legacy bootstrap/login/enrollment fixture, `HttpRemote.upload`/download contract and native two-slot transport. Production transport, handlers, caps, deadlines, serial ownership, dependencies, pins and defaults are unchanged. No host/mobile/release changes or crafted adversarial/unauthorized/oversized traffic.

## Bounded proof and attribution

New opt-in: `NS_TEST_DUAL_UPLOAD=true`, requiring `NS_TEST_UPLOAD_INGRESS=/absolute/recv.so` and excluding `NS_TEST_UPLOAD_EARLY_EOF`. Unsupported nonempty values fail assertion. Without the new option the existing overlap/early-EOF behavior remains available; both were rerun below. The same helper supports normal preview and the ordinary CLI copied to the existing private prefix with spaces, cwd outside checkout, private HOME/XDG and absent legacy fallback. The CLI's port-zero refusal check precedes bootstrap without the observer; its tested normal `server run` uses namespace port 7341. Preview retains port zero.

Each invocation has independent disposable storage and genuine ordinary bootstrap/login/approved device enrollment. Legacy is stopped/reaped and its lease released before starting Blood. There is **no paired legacy dual-upload proof or baseline concurrency comparison**. Two fresh valid chunk frames are generated with the enrolled vault master key through existing `encryptChunk`, not opaque framing substitutes. A plaintext is 4,194,304 bytes (`index % 251`); B has the same length with byte zero changed from 0 to 251. Distinct object IDs and unequal full ciphertext are asserted. Each frame is 4,194,400 bytes (existing 96-byte chunk overhead), within the unchanged 8,388,608-byte per-upload cap. Master bytes are cleared after encryption. Neither target chunk was uploaded during bootstrap. No direct fixture credential/catalog/object mutation or bypass upload.

Headers retain the ordinary PUT target, actual Host/port, enrolled Bearer, vault, exact Content-Length, protocol/object versions 1, ciphertext SHA-256 and Connection close. A keeps key `authorized-upload-ingress-single-chunk`; B uses distinct key `authorized-upload-ingress-second-chunk`. Raw sockets only allow explicit withholding of ordinary valid request bodies. No readiness HTTP, health or capability request precedes A in the observed process.

Let `HA` and `HB` be the actual encoded header Buffer lengths, through the empty CRLF line; `FA` and `FB` the complete frame lengths; `P = 65536`; and `GA`, `GB` the actual respective authorized GET header lengths. The fixture requires exact cumulative **positive actual native recv** totals, not client write/connect callbacks or sent-byte counters:

1. Start A alone, snapshot its frame, send `HA + P` bytes. Require native total exactly `HA + P`; zero observed A response bytes, no EOF, live socket. Its completion/error sentinel races the barrier.
2. Only after that equality, start B, snapshot its distinct frame, send `HB + P` bytes. A sends nothing further. Require native total exactly `HA + P + HB + P`. Require both sockets live, neither at EOF, both with zero observed response bytes. Both completion/error sentinels race this barrier.
3. Send only B's exact remaining snapshot. Require actual `HTTP/1.1 201 Response`, exact body `{"protocolVersion":1,"status":"stored"}`, Content-Length equal to complete body, Connection close, no transfer encoding and **actual response EOF**. Drain native counts to exactly `HA + P + HB + FB`. A's sentinel also races B's completion and this count barrier. At this completed event boundary A still has only its prefix sent, zero observed response bytes, no EOF and a live socket.
4. Only now send A's exact remaining snapshot. Require the same exact ordinary 201/stored/framing/EOF, not replay 200 or already-present. Drain native total to exactly `HA + FA + HB + FB`.
5. Independently GET A's correct object-type/object-ID path, then B's correct path, with the genuine authorization/vault. Each must yield 200, exact framing/EOF, reference checksum header equality and **byte-for-byte equality with the entire corresponding ciphertext**. Drain totals to `HA + FA + HB + FB + GA`, then `HA + FA + HB + FB + GA + GB`. No later request races an earlier count boundary. Distinct frame/ID assertions plus both exact full readbacks check against parser/cross-request mixing. No separate decryption assertion.
6. Existing teardown: SIGTERM exit 0; exact normal preview URL-only streams or copied-CLI human start/listening/stopped streams; empty stderr; `.sync-owner` absent; reconnect ECONNREFUSED. Destroy all peers, await child `close`/reaping, destroy observer streams, remove/assert absence of private scratch. Failure paths kill/reap only owned unfinished children. Outer cleanup checks `/proc/*/cmdline` for owned OUT-prefix survivors before deleting/asserting absence of OUT.

The observer is **unchanged**, source SHA-256 `e3f15a535873285cec0524ba332ff4db27e52bc40674f8b00266074d19ed6016`. It preserves recv bytes/result/errno and reports one native uint64 count after each positive recv through inherited child fd 3. Checked ABI: Linux x86_64, eight-byte little-endian native uint64, decoded by `readBigUInt64LE`; both binaries import `recv@GLIBC_2.2.5`, observer defines `recv`. Counts must be positive and <=16 KiB each, cumulative <=9 MiB **unchanged**, continuously drained with only cumulative total and at most seven fragmented event bytes retained. Responses retain explicit bounds. Counts contain no payload, credentials, ID or path.

The observer has no fd identity. Attribution is deliberately event-driven: A alone until its complete header/prefix equality; then only B may add bytes while A is withheld; then only A may add bytes after B EOF/exact total; readbacks serial thereafter. Count events happen after recv and before the native caller resumes, so prefix evidence does not claim authorization, parser completion or handler entry at that notification. The subsequent ordinary 201/readbacks establish genuine authorization/storage success. No sleeps, negative timeouts, latency success criterion, clock tricks or load experiment. **Claim only bounded receive-slot isolation and opposite-order upload completion**, not simultaneous handlers, asynchronous disk/SQLite, general availability or baseline parity.

## Verification, exact commands and isolation

All gates passed on the first execution; no blocker or retry-to-pass. Fresh pinned offline preview/CLI builds, unchanged C observer and native ingress fixture compiled with C11 warnings-as-errors, native and ASan ingress executions, strict TS including `--noUncheckedIndexedAccess`, then dual preview/CLI, original overlap preview/CLI and original early-EOF preview/CLI. All six guests exited 0, full ordered fixed stdout matched exactly, stderr empty, shutdown/lease/socket/reaping/scratch checks passed.

Inactive ignored local archive `.cache/server-dual-upload-e55ce41/` contains the rerunnable runner, exact two TS snapshots, compiler/static/native logs, ABI metadata, hygiene report and fixed safe runtime labels only. No binaries, stores, HOME, database, credentials, runtime raw streams or traces retained. Actual owned OUT `/tmp/ns-upload-ingress.bkoDNN` was removed. Digests:

- Runner: `f730439dfc7769f4fff6d61b2958e0150e9bb5fb7ea6d9c1663a635bf63a86b5`
- Upload helper: `d37ea100dc48f473b16cb4b8efdd25442f8c05489b7dd791f42910da99f777b5`
- Caller: `7dc5d21856482b5fb6717c7bd12688243963df7d2322e7f5c349df832c84c275`

Exact executed entry commands from repository root:

```sh
bash -n .cache/server-dual-upload-e55ce41/run.sh
bash .cache/server-dual-upload-e55ce41/run.sh > .cache/server-dual-upload-e55ce41/run-safe.log 2>&1
```

Runner stops at the first failing gate, checks exact HEAD, byte-identical TS snapshots, unchanged production/dependency paths and observer digest. Exact cached tools and fresh build commands (no target/CPU override):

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

For `scenario in dual overlap early-eof` and `mode in preview cli`, exact runtime command is below. `eof=(NS_TEST_DUAL_UPLOAD=true)` for dual, `eof=()` for overlap, `eof=(NS_TEST_UPLOAD_EARLY_EOF=true)` for early-eof. `binary=server-preview; args=()` for preview; `binary=nanosync; args=(--cli-server-run)` for CLI:

```sh
sandbox /usr/bin/env NS_TEST_UPLOAD_INGRESS="$OUT/recv.so" "${eof[@]}" \
 "$BUN" blood-client/interop/server-large-read.ts "$OUT/$binary" "${args[@]}" \
 > "$OUT/runtime.stdout" 2> "$OUT/runtime.stderr"
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene \
 blood-client/interop/server-upload-ingress.ts blood-client/interop/server-large-read.ts --json
```

Runner retains the exact namespace preflight/capture/cleanup: actual kernel net/PID namespace identities differ from parent, only `lo`, actual private bidirectional loopback send/recv, `/tmp` mounted tmpfs and private `/sys` empty. Hidden home, readonly host/checkout, only owned OUT additionally writable. No public networking or human desktop. The unchanged external 120s timeout is solely a hang guard, never a success threshold.

Only anchored fixed-label whitelist output is copied from runtime; success also requires **entire** stdout equal the ordered expected list and empty stderr. Raw streams remain only in disposable OUT. Dual preview labels:

```text
ORDINARY_BOOTSTRAP_COMPLETE_LEGACY_STOPPED
UPLOAD_NATIVE_HEADER_AND_65536_BODY_BYTES_RECEIVED
DUAL_UPLOAD_BOTH_NATIVE_HEADERS_AND_65536_PREFIXES_RECEIVED
DUAL_UPLOAD_B_EXACT_201_EOF_A_PARTIAL_NO_RESPONSE
DUAL_UPLOAD_A_REMAINDER_NATIVE_RECEIVED_EXACT_201_EOF
AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF
AUTHORIZED_READBACK_EXACT_CIPHERTEXT_200_EOF
PREVIEW_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED
UPLOAD_CHILD_REAPED_PEERS_OBSERVER_CLOSED
UPLOAD_SCRATCH_REMOVED_RUNTIMES_REAPED
```

CLI prepends `COPIED_CLI_PORT_ZERO_REFUSED` and substitutes `COPIED_CLI_EXACT_STREAMS_SIGTERM_0_LEASE_LISTENER_RELEASED`. Repeated readback labels are ordered A then B; the archive matcher requires both. Existing overlap/EOF lists are unchanged. Outer labels include `EXACT_ORDERED_GUEST_LABELS_STDERR_EMPTY`, `BOUNDED_AUTHORIZED_DUAL_UPLOAD_AND_REGRESSIONS_PASS`, `CLEANUP_NO_OWNED_PROCESSES`, `CLEANUP_OWNED_OUT_REMOVED`.

ABI: Linux `7.0.0-48-generic` x86_64; Blood 0.0.23 (`304e45c1`, store `ce5d0f30`), Clang 21.1.8 x86_64-unknown-linux-gnu, Bun 1.4.2, bubblewrap 0.11.1. Both fresh binaries are stripped ELF64 little-endian dynamic PIE, GNU/Linux 3.10.0 note, loader `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25 and CLI curl 8.22.0 chain retained; full paths in `abi.txt`. Built SHA-256:

- Preview: `6e490f7e04b96bde6b997267631fc9a5cbf892474b147c28c66efa6697ac9e68`
- CLI: `581c4b11f093ead70caaba573d44b66bc7ac544bd1962e7d5d2671cb03ca1fc8`
- Observer: `1908afd9813d14e538bf4c188bef3a10259df801c182006b101353283cf29424`

Hygiene: no helper squiggles; two new caller cramped-layout flags retained to match its existing contiguous environment/assertion block; three unchanged caller flags remain out of scope. No hygiene-driven functional changes. Installed 0.5.0 advertises 0.8.0; no update/install.

**Not checked/claimed:** full Blood test/check/lint, default large-read matrix, old Python ingress runtime, browser/egress/load/platform/release suites, portable support floor or byte-identical builds. One bounded two-upload lifecycle only; not concurrent handlers, prolonged uploads, general availability, async storage, 64 GiB, security certification or paired baseline parity. Existing caps/runtime are unchanged and all parity gates remain open. Independent t41 verification remains pending.

Coordinator verification used the same runner with only `ARCHIVE` redirected. Initial wrapper attempts stopped at the tools/fixture-copy gate because that temporary archive lacked the required two checked TS snapshots; no build or runtime was reached in those attempts. With byte-identical snapshots copied in, the complete rerun matched every safe label and emitted empty outer stderr. The verified loader ABI was unchanged; coordinator artifacts had SHA-256 `c36437a96c53af27699f22f8d23f21284516387bb95b39fe171add44d79f5288` (preview), `b9b06b2e5c715962b723ff33b8be243e32f27f263a56ebe6e1360081559dca10` (CLI), and `7d86299933f54f4fb4cbb99b49082e9ab31cccb04e96f912a890f8cce906f89d` (observer). No byte-identical rebuild or cause for digest differences is claimed. Owned output and wrapper directories were checked absent.

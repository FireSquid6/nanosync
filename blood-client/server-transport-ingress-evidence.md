# Two-slot receive-only ingress from 2a28644

Started clean at `2a28644`. `git merge --ff-only origin/blood-rewrite` reported already up to date against the locally recorded ref; no fetch/remote-freshness claim. No agents, goals, staging, commit/push, dependencies, toolchain/default/host changes, public networking or mobile work. **t41 independently rebuilt the preview, interposer and ASan guard, and reran the guard and synchronized real-loopback fixture.**

## Scope, ABI and ownership

Production changes are limited to `server-storage/transport.c`, its declarations/allowlist in `storage.blood`/`package.blood`, and `serve_owned` in `server.blood`. Read the native transport, parser callbacks, `decode_request`/field/body/write paths, preview and CLI callers, bindings, existing fixtures and checklist. Preview `main` and CLI `server_command` still call `serve` → `serve_owned` on the same serial database owner. No route, database, authentication, response or storage changes.

New C ABI (Linux x86_64, Blood slices expand to pointer plus u64 length):

```c
void *nanosync_server_ingress_open(int32_t listener);
void *nanosync_server_ingress_next(void *owner, int64_t *result, uint64_t length);
void nanosync_server_ingress_close(void *owner);
```

`open` returns a nullable opaque pointer. The listener is borrowed, nonblocking and closed only by the enclosing Blood listener defer. One heap context contains exactly two fixed slots, cursor and absolute housekeeping tick. No live parser/slot/context is moved or compacted: llhttp borrows its slot's settings, parser.data borrows its separately allocated accumulator. Those addresses survive fragmented reads and returns to Blood. Terminal transfer cleanses the slot/parser before reuse; the accumulator remains independently owned until caller close. No pointer into read scratch is exposed to Blood.

`next` requires exactly two result elements. Its optional pointer and result are interpreted together:

| result[0] | pointer | Ownership / meaning |
| --- | --- | --- |
| fd >= 0 | non-NULL | Exactly one complete request accumulator **and** fd transfer to Blood. |
| fd >= 0 | NULL | Exactly one terminal refused/EOF/deadline/allocation/peer-capture failure; accumulator already cleansed/freed. Only fd transfers. `result[1]` is the existing error classification. |
| -11 | NULL | Housekeeping tick, no transfer; pending slots stay owned by ingress. |
| -125 | NULL | Stop: every pending fd closed, accumulator and parser cleansed/freed. |
| other negative | NULL | Fatal poll/accept/clock/fcntl failure: same pending cleanup; Blood fails closed. |

After a fatal/stop result the caller only closes the context. Invalid slice length is an internal ABI misuse: clears pending slots without accessing the invalid output; production always supplies length 2. No NULL handle calls or repeated context destruction are supported.

Blood defers each terminal fd close exactly once, plus `connection_close` only for a non-NULL complete handle. That function still frees/cleanses the accumulator **without closing its fd**. Context cleanup cannot close a transferred fd because the slot is cleared before handoff. Any decoding/handler/stdout/storage failure unwinds the current handle/fd and then the remaining ingress slots, before listener/database/disk owner teardown. Fatal native cleanup followed by deferred context cleanup is safe because cleared slots own nothing. An admission fcntl/clock failure closes its not-yet-slotted fd as well as all old pending slots. Allocation/peer-capture failure retains the previous malformed classification and transfers just the new fd for the ordinary reply/close path.

Existing `accept`, blocking `request`, field/body/reply/file-reply/connection-close ABIs remain available unchanged. Shared allocation/peer discovery was factored into `request_new`; its failure cleanup now also cleanses captured metadata. Object global symbol type/name comparison adds **only** the three ingress symbols, removes/changes no old symbol. The old blocking adapter remains exercised by the parser regression, not by production serving.

## Bounds and scheduling

- At most **two accepted sockets in RECEIVE**, no admission while both slots are occupied. Existing listener backlog remains 16; queued kernel connections have no parser/body allocation here. No threads or background receive worker.
- Each accumulator still reserves exactly 8,388,608 body bytes; all header, total-input, selected-header, HTTP-version, Host, framing and completion rules use the unchanged incremental parser callbacks. No partial request reaches `decode_request` or handlers.
- Explicit native receive heap bound: `sizeof(ingress) + 2 * (sizeof(server_connection) + BODY_LIMIT)` = **16,819,504 bytes** on this ABI, compile-time asserted <=17 MiB, plus allocator/libc overhead. One 16 KiB read scratch and fixed poll/local stack state. No per-feed allocation. This includes both accumulators even across terminal transfer: no replenishment occurs while Blood owns/decodes/handles/writes that result. Existing serial Blood decode/reply buffers and other server state are outside this receive ceiling; this is not a whole-process RSS bound.
- Listener and admitted fds are nonblocking; admitted fds are close-on-exec. Reads also use `MSG_DONTWAIT`. Each poll round admits at most one socket and reads at most 16 KiB once per ready slot. Pending slots are visited before new admission; terminal handoff rotates priority. EINTR retries through the scheduler; ordinary EAGAIN returns to poll; terminal readiness with EAGAIN refuses rather than spinning on HUP/error.
- Every admission records one `CLOCK_MONOTONIC` deadline +10 seconds, before allocation/parsing. Progress never changes it. Checks occur before polling/reading. The next wait is bounded by the earliest deadline and the independent one-second tick. Tick time is not reset by fragmented progress or successful handoffs. Synthetic tick/expiry checks require no sleep or elapsed-time assertions.
- EOF and receive expiry keep classification 0 → 400 `MALFORMED_REQUEST`; parser oversize classifications stay 1 → 413 `OBJECT_LIMIT_EXCEEDED`, 2 → 413 `BODY_LIMIT_EXCEEDED`. Peer address still comes solely from numeric `getpeername`/`getnameinfo`; proxy/Host/Origin trust code is unchanged. No parser acceptance/limit relaxation. Ordinary response bytes/status/reason (`Response`) and close semantics are unchanged.

**RECEIVE ONLY:** up to two incomplete requests can coexist, and the completed second can reach the serial owner before the first completes. Decoding, database access, handlers, password work, integrity preverification and all response writes remain strictly serial. Pending sockets are not serviced while that owner work runs; their admission deadlines continue to elapse. Housekeeping ticks yield during idle/fragmented receiving, not during handlers/writes. No handler/write overlap, long-upload, sustained-availability, load-parity or internet-facing availability claim. The checklist concurrency/load gate stays open.

## Deterministic benign verification

- `server-ingress-test.c`: two owned ordinary loopback peers, first valid request sent incomplete, second complete health request. Before completing the first, assert its accepted native slot has actually parsed input, parser/settings/data addresses remain stable, and second terminal result is handed off. Finish first and hand it off once. Assert fd versus accumulator ownership. Inject the tick and an expired deadline directly, not by sleeping. Ordinary incomplete EOF retains classification 0. Reuse at most two peers at a time to exercise stop, pending-context destruction and invalid-listener infrastructure cleanup; descriptor checks assert no retained ownership. No malformed/attack/flood case or wall-clock pass/fail threshold.
- Normal and ASan ingress guards pass, with aggregate bound output above and no sanitizer diagnostics. Existing parser and positioned-read C regressions pass.
- `server-ingress.py` + fixture-only `server-ingress-recv.c`: run the **real built Blood preview** against an owned disposable initialized directory in an isolated network namespace. The LD_PRELOAD wrapper reports positive native `recv` byte counts through an inherited pipe, preserving recv bytes/results/errno. After the first peer's entire valid **incomplete** header fragment has actually been read, and only then, create the second peer and send its complete health request. Assert second 200/exact health JSON before sending the first's final CRLF; then first 200/exact JSON. This barrier proves accept/read, not merely connection establishment or send completion. The interposer is used only by this fixture, not builds/defaults/regressions. Pipe and external timeout bound a broken fixture; no real-time success assertion or sleeps.
- SIGTERM exits 0, exact preview streams, listener refuses reconnection, `.sync-owner` released, both peers/pipe fds closed, child reaped and scratch removed. Failure paths kill/reap the child and remove disposable state too. No non-disposable deployment data.
- **23/23 native Blood tests**, none skipped/refused: read/server/maintenance/vault/admin/enrollment. Focused entry check, scoped lint (0 findings), fresh preview and CLI builds pass.
- Unchanged `server-large-read.ts` passes for preview and ordinary CLI server run: full/range equality through 64 MiB, unchanged over-ceiling/missing/corrupt/416 handling, capabilities/health, CLI human/JSON startup/shutdown streams, listener/lease release and scratch cleanup. Existing opaque checksum/framing objects are not a decryption claim. No broad browser/proxy rerun.
- Offline codehygiene reviewed the touched C/Python; two passes only, final scan no squiggles. Only line wrapping/spacing and using buffered exact pipe-event reads were needed. Installed 0.5.0 advertises 0.8.0; no update/install.
- Two initial **fixture-only** failures were corrected: feature macro had to precede libc includes, and existing HTTP reason phrase is `Response`, not `OK`. Final gates and fixture reruns all pass. No production policy was weakened to make checks pass.

## Exact commands and platform

Repository root; actual owned OUT `/tmp/ns-server-ingress.rhpP5L`. Build logs were redirected under OUT and inspected. Cached pinned tools only, offline Nix, no CPU/target override. For rerun create a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-ingress.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; python3 -c "import numpy"
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-ingress-test server-parse-test server-read-test; do
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture"
  done
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer interop/server-ingress-test.c -lcrypto -lllhttp -o "$1/ingress-asan"
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$1/recv.so"
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-ingress-test ingress-asan server-parse-test server-read-test; do sandbox "$OUT/$fixture"; done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/recv.so"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-ingress-test.c" "$PWD/interop/server-ingress-recv.c" "$PWD/interop/server-ingress.py" --json)
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  for version in before after; do
    source="$1/transport-before.c"
    if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Expected only three ingress additions.
uname -sm
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Nix Clang 21.1.8, Python 3.14.7, Bun 1.4.2. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview retains llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2 and glibc 2.44-25. No portable ABI/support-floor claim.

SHA-256 preview `60781cc376583b0eb1c18c824a2018cce118adcbd95388e5fc20ef9e46f4ba4b`; CLI `5cd8362424512938c9a24ddc7059217861a5e3639d8d0524a1c52ce0c490e561`.

Namespace/fixture teardown reaped runtime children and released listeners/leases. OUT (binaries, interposer, isolated build store, logs and disposable HOME/cache) was removed after verification; no deployment state retained. Changes are uncommitted/unstaged for independent review. This slice does not close any full-concurrency or availability gate.

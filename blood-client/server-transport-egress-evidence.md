# Private file-write cursor from 516d249

Started clean at `516d24976f39a116a85d1bbfda02543c95c552b8`; locally recorded `origin/blood-rewrite` matched and `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **t41 independently rebuilt the ASan C test and preview and reran the file-write and runtime large-read checks.** No agents, goals, staging, commit/push, dependencies, pins/defaults/toolchain/host changes, public networking or mobile work.

## Scope, ABI and ownership

Only production file changed: `server-storage/transport.c`. Reused `interop/server-read-test.c`; this evidence and a checklist annotation are the only other edits. Read Blood/Ponytail/codehygiene guidance, native send/reply/read-open code, `objects.blood` download path, `request.blood` Reply/write/close, `server.blood` serial owner, declarations/allowlist and existing read/parser/ingress fixtures and evidence. Preview and CLI still enter the same server owner. No Blood source, exports or caller changes are needed.

Unchanged C ABI (Blood header slice expands to pointer + u64 length):

```c
int32_t nanosync_server_file_reply(int32_t fd, int32_t file, uint64_t length,
    uint64_t start, uint64_t end, const unsigned char *header, uint64_t header_length);
```

Object global symbol type/name comparison is **identical**, with no additions/removals. Existing buffered-small `send_before`/`nanosync_server_reply` are untouched.

Private `file_write_init` preserves the preheader span/8 MiB–64 MiB ceiling guard and fstat regular-file/euid/single-link/0600/exact-size guard. Failed init permits no step. A caller-owned, fixed-address `file_write` contains borrowed socket/file/header, header length/offset, next positioned-read offset, exclusive span end, chunk length/offset, one 65,536-byte chunk, absolute monotonic deadline and terminal result. No allocation, queue, descriptor duplication/reopen/close or header ownership transfer. The same already-verified fd is borrowed until its existing owner closes it. Header storage must remain valid/immutable through completion or abort; the cursor owns no external storage and needs no destructor.

`file_write_step` never waits. Each call performs at most **one** `send(MSG_DONTWAIT|MSG_NOSIGNAL)` **or** one bounded regular-file `pread`. It returns MORE (1) for progress, interrupted reads or transient socket EINTR/EAGAIN, DONE (0) on completion, or a negative terminal error. File-read EAGAIN remains terminal and is checked separately. The direct cursor tests pin the deadline away from real time except when deliberately injecting expiration. Positive short reads advance only `next`; loaded chunk bytes remain until every byte is sent. Short sends advance only the matching header/chunk offset. A retry cannot reread/overwrite an unsent chunk or resend header bytes. After reading, return MORE before sending so the next step rechecks cancellation/deadline even if storage was slow. Terminal DONE/errors latch and repeated steps do no I/O. Regular-file positioned reads can still block on storage: this is not asynchronous disk I/O.

The unchanged public function is a serial blocking adapter: initialize once, call existing `wait_socket(POLLOUT, cursor.deadline)` then step until terminal. One absolute +10-second whole-response deadline covers header and all chunks, never reset on progress/retry. Cancellation remains the existing stop flag. Failed wait/step returns immediately. `write_reply` still defers `Reply.close` (file), propagates Storage on failure, and `serve_owned` ignores that failed write then closes the owned connection fd. No retry or appended JSON response after partial output. Existing full/span bytes, HTTP metadata, caps, auth, crypto, integrity preverification and cooperative-private-file contract are unchanged.

## Deterministic benign checks

- Native fixture retains the existing sparse-zero SHA/length/full/range checks through 64 MiB and original expired/cancel/closed-peer/refusal/descriptor-count checks. Children synchronize via socket data/EOF and are waited; scratch is removed.
- Added private synthetic nonzero 70,000-byte span beginning at 65,530. Test-only C macro wrappers inject 2-byte header progress, <=4,093-byte sends, alternating EAGAIN/EINTR and one interrupted pread, while using a real private socketpair. Each step is followed by synchronous peer draining; no sleeps or wall-clock success thresholds. Exact concatenated header/body bytes agree. Assertions retain the same cursor, compare unchanged state on send retries, prove only two successful reads at exact offsets, and prove the verified fd's shared seek position remains at EOF.
- Inject cancel/expiry after partial header and after chunk loading; closed-send error, zero send, read EOF and read error after header. Terminal retries issue no send/read or appended bytes. Preheader wrong size/type/mode send nothing. Explicit owner closure restores fd count. This is functional failure coverage, not an offensive scenario.
- C11 warnings-as-errors and ASan pass without diagnostics; unchanged parser/ingress native checks pass. Existing real preview ingress recv barrier also passes: second health 200 before first is completed, then first health 200, SIGTERM 0, listener/lease released.
- **23/23 native Blood regressions**, no skipped/refused tests; focused entry check, scoped lint (0 findings), fresh preview/CLI builds pass.
- Unchanged normal large-read regression passes in both preview and ordinary CLI modes: exact full/range bytes through 64 MiB, unchanged small control/over-ceiling/missing/corrupt/416/capability/health behavior, CLI human/JSON streams, completed capabilities barriers, SIGTERM 0, listener/lease release, child reaping and scratch removal. Existing opaque checksum/framing objects are not decryption evidence.
- Offline codehygiene: two passes, transport has no squiggles; added whitespace separates test phases. Remaining duplicate-block flags are explicit independent fixture setup/assertions, retained rather than adding test abstraction. This early-preview tool reports 0.8.0 available versus installed 0.5.0; no update/install performed.

## Exact commands and cleanup

Repository root; actual owned OUT `/tmp/ns-server-egress.32vSkX`. Logs were inspected before removal. Cached pinned offline tools only, no CPU/target overrides. Commands below reproduce the final run (a fixture-only first compile needed `<sys/socket.h>` before the test macro interposition; corrected without production changes):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-egress.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; python3 -c "import numpy"
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-read-test server-parse-test server-ingress-test; do
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture"
  done
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer interop/server-read-test.c -lcrypto -lllhttp -o "$1/read-asan"
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$1/recv.so"
  for version in before after; do
    source="$1/transport-before.c"
    if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # No differences.
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-read-test read-asan server-parse-test server-ingress-test; do sandbox "$OUT/$fixture"; done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/recv.so"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-read-test.c" --json)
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

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Nix Clang 21.1.8, Python 3.14.7, Bun 1.4.2. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview retains llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2 and glibc 2.44-25. No portability/support-floor claim.

Final SHA-256 preview `00ce4517996a6ea244aa95afe01a834d0d94afb9df244592df7ba8bfaa1c4e4d`; CLI `390cc4b13eb6aae7de3a155742b03570f3172cd20b3a6bbbd3eb299565555f20`.

Runtime checks ran with namespace-private loopback/PIDs/tmp and cleared environment, home hidden, host/checkout read-only, only owned OUT writable. Timeout is a safety guard, not a success criterion. Fixture teardown reaped runtimes and released listeners/leases; OUT (build store, binaries, logs, disposable HOME) and the owned temporary path marker were removed. Changes remain unstaged/uncommitted.

## Independent next seam: authority and queued replies

This is only an enabling separation, **not concurrent egress**. Ingress still pauses during serial decoding/database/handler/integrity/writes; pending receive deadlines continue to elapse. No queue, authority snapshot, scheduling policy, cancellation owner redesign, async disk worker, internet-facing availability or load-parity claim. Before queuing any reply, independently design/review authorization freshness/revocation and immutable response/header lifetime, verified-fd ownership/abort closure, queue admission/resource bounds and whole-response deadline semantics. Do not move database/handler authority or retain a borrowed Blood header beyond its call using this cursor alone. All server parity gates remain open; no broad browser/proxy/deployment rerun.

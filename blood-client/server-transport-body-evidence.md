# Completed-body decode allocation from 7dc7414

Started clean at `7dc7414`; `git merge --ff-only origin/blood-rewrite` reported already up to date with the locally recorded ref (no fetch/freshness claim). Read Blood/Ponytail/codehygiene, production request/transport, bindings/allowlist, callers and parser/ingress evidence. No agents/goals, staging/commit/push, dependencies/toolchain/pins/defaults/host/mobile changes or public network. t41 independently rebuilt the ASan parser fixture, receive interposer and preview, and reran the completed-body and real-ingress checks.

## Scope, ABI and cleanup

Production chain remains preview `main` / CLI `server_command` → `serve` → `serve_owned` → `decode_request` (its only caller). `decode_request` remains the only `Native.body` caller; private `request_field` remains the only `Native.field` caller. Changes reach only decoding, the native query/zero-copy guard and its declaration/allowlist. No caller/route/parser contract change.

New ABI: `int64_t nanosync_server_body_length(void *handle)`; Blood `Native.body_length(handle: std.ffi.Ptr<u8>) -> i64`. Borrows the same live, completed, immutable accumulator already owned by `serve_owned`; reads `conn->body_length`, never Content-Length or parser's claimed remaining length. No allocation, ownership transfer, resizing or pointer into receive scratch. No NULL/closed handle support. Old `int64_t nanosync_server_body(void *, unsigned char *, uint64_t)` remains unchanged; empty copy now skips `memcpy`, including `(NULL, 0)`. Global symbol comparison adds **only** the new query.

Blood rejects negative or >`OBJECT_LIMIT` query results before allocating. It decodes fields in their existing order with unchanged UTF-8/error mapping and native numeric peer capture. Only after all fallible fields succeed does it allocate `Vec.filled(actual_length, 0)`. Copy must return exactly that length; any negative/short/long result cleanses the entire buffer with `volatile_zero` before `Error.Storage` and ordinary destruction. On success, `move body` enters `request.body`, then `move request` returns: no `slice`/second body copy and no fallible operation after transfer. Field failure cannot leave a copied Blood body. `serve_owned` still cleanses the successful request body, and its existing defers cleanse/free the native accumulator and close the independently owned fd on success or failure. Existing header/string handling is unchanged. **No compiler ownership blocker.**

Native ingress still reserves two fixed 8 MiB accumulators; admission bounds, parser, body/header/total limits, routing, authentication, deadlines, response/cleansing and queued-file policy are unchanged. This removes an eager Blood decode allocation and slice by source/ownership inspection, not a measured RSS floor, allocation-counter, latency, throughput or availability result. All parity gates stay open.

## Verification and limits

- Extended existing `server-parse-test.c`: benign fragmented completed bodies of 0, 11, 4097 and 8,388,608 bytes. Query and exact-capacity copy counts equal expected sizes; every patterned byte and both destination sentinels checked; zero/NULL copy checked. All fixture buffers cleansed/freed via owned cleanup. Existing one-shot/fragmented fields and controlled peer-EOF checks retained. Normal and ASan pass without diagnostics. Existing ingress/read C fixtures pass too.
- Extended existing `server-ingress.py`: real built Blood preview accepts each valid body size above and returns exact health JSON. Positive-recv barriers drain each bounded fragment (avoiding an interposer-pipe stall), not sleeps or elapsed-time assertions. Retains original two-peer ordering, SIGTERM 0, exact streams, listener/lease release, socket/process/scratch cleanup. This exercises actual Blood decode, not an echoed-body or byte-content assertion; native fixture checks byte equality separately. No malformed/attack/exploit case added.
- **23/23 native Blood tests**, none skipped/refused; entry check, scoped lint (0 findings), fresh preview/CLI builds pass. Unchanged ordinary large-read fixture passes in preview and CLI modes: exact full/range bytes through 64 MiB, existing refusal/corruption behavior and runtime teardown. Its existing assertions were not broadened or replaced.
- A draft Blood test-layer approach was removed: pinned 0.0.23 refuses overrides of `extern service Native` (`layer_service_mismatch`); draft syntax/type diagnostics were also corrected before that refusal. No test-only production FFI or new package added. Native fault count/field-failure branches were reviewed, not dynamically injected; no failure-path sanitizer claim for the Blood runtime. Real decode + native checks are the retained practical coverage.
- Offline codehygiene: final scan has no squiggles. Its nesting feedback moved body-bearing fixture exchanges into one small function and reused the existing recv-barrier helper. Installed 0.5.0 advertises 0.8.0; no install/update.

## Exact commands / platform / teardown

Repository root; actual OUT `/tmp/ns-server-body.ZO5TNC`. Logs captured under OUT and inspected. Cached pinned offline tools, no target/CPU override. Rerun with a fresh OUT:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-body.XXXXXX)
mkdir -m700 "$OUT/home"
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-parse-test server-ingress-test server-read-test; do
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture"
  done
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer interop/server-parse-test.c -lcrypto -lllhttp -o "$1/parse-asan"
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$1/recv.so"
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/storage.blood server-storage/server.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
  python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-parse-test.c" "$PWD/interop/server-ingress.py" --json
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-parse-test parse-asan server-ingress-test server-read-test; do sandbox "$OUT/$fixture"; done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/recv.so"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  for version in before after; do
    source="$1/transport-before.c"; if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Expected only body_length addition.
uname -sm
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Linux x86_64, Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Nix Clang 21.1.8, Python 3.14.7, Bun 1.4.2. Blood slices expand to pointer + u64 length. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; no portable ABI/support-floor claim. SHA-256 preview `d0bfe247bf690b09bf6c1caedfd2e4de053d9544be244596fea4bac2764572ff`, CLI `1a991d9ba628eea214b4f59ba710259d7ab1606d67fd918b520aec9321556a73`.

Final parser C/ASan and ingress checks were rerun after fixture readability edits. Namespace/fixture teardown reaped owned runtimes and released listeners/leases; process inspection found none remaining. Removed OUT (build store, binaries, logs, interposer, disposable HOME/cache) and the temporary OUT pointer. No deployment state retained; work stays unstaged/uncommitted for independent review.

## Native exact-capacity allocation from 8900646

Started clean at `8900646`; `git merge --ff-only origin/blood-rewrite` reported already up to date against the locally recorded ref. No fetch/remote-freshness claim. This supersedes the **native eager-buffer** description above, not the earlier Blood decode evidence. Read the complete transport/parser/ingress/field/cleanup paths, all four native fixtures and their allocation assumptions, runtime ingress and prior exact-decoding evidence, request decoding/serial owner and declarations/callers. No agents/goals, staging/commit/push, dependency/toolchain/pin/default/host/mobile changes or public networking. t41 independently rebuilt the preview, receive interposer and ASan parser fixture, then reran native allocation and real ingress checks.

### Allocation, bounds and unchanged contracts

Only production file changed is `server-storage/transport.c`. `request_new` still allocates/zeros the connection and captures the numeric peer, but no longer allocates a body. `headers_end` records **llhttp's parsed Content-Length**, not selected header text or later remaining length, only after the existing upgrade/TE/Expect/HTTP-version/Host/8 MiB checks pass. The checked length fits `uint32_t` (compile-time assertion). Missing/zero length records zero. No replacement parser, leniency, content rewrite or FFI change.

`body_part` rejects an already-over-capacity stored length before subtracting, then rejects any callback larger than the remaining exact capacity. A zero-sized callback returns before allocation, pointer arithmetic or copy. The first nonempty callback allocates exactly that capacity, then copies bytes and advances stored length; subsequent callbacks reuse the same pointer. No realloc, geometric growth or second allocation on a supported parser lifecycle: callers stop after complete/refused. Header-only requests, even with a positive validated length, and completed bodyless requests never allocate a body buffer. Allocation failure returns `HPE_USER`, leaving error 0 and no stored bytes: both adapters retain the existing NULL/refused -> 400 `MALFORMED_REQUEST` semantics. Existing size refusals remain 1 -> 413 object limit / 2 -> 413 body limit, with the unchanged object-path distinction. Allocation failure now occurs when body bytes arrive, rather than at admission; earlier failure timing is intentionally not preserved.

Both blocking failure cleanup and shared connection close guard nullable body cleansing, cleanse **body_length actually stored bytes**, free the nullable body, then cleanse/free connection metadata. Header-only cleanup never calls cleanse with a NULL body. Existing body-copy zero-length guard remains; field copy now also skips zero-length `memcpy`, including `(NULL, 0)` for absent fields. Nonempty output still requires a valid caller buffer; NULL/closed handles remain unsupported. Success still transfers only a completed accumulator; neither adapter exposes partial bodies.

`body_capacity` occupies the existing four-byte tail padding after `error` on the checked Linux x86_64 ABI. Before/after compiled probes agree: `sizeof(server_connection)=20,816`, `sizeof(ingress)=70,392`, error offset 20,808. The unchanged formula `sizeof(ingress) + 2 * (BODY_LIMIT + sizeof(server_connection))` remains **16,889,240 bytes**, with the existing <=17 MiB static assertion and an exact fixture assertion. This is a source/ABI worst-case bound, not a measurement of allocations' resident footprint or whole-process peak memory. Allocator overhead, 16 KiB receive scratch and serial Blood decode/reply buffers remain outside that formula.

Both `request_new` callers, `headers_end`/`body_part` registration, `ingress_take`/clear/close and serial Blood request ownership were checked. No receive-slot replenishment during Blood handling, descriptor ownership change, parser/settings relocation, deadline reset, handler overlap, queue growth, file admission/bypass change or authority change. A body allocation refusal follows the same existing refused-connection path, deferring behind a pending file; connection/peer allocation refusal still uses the deferred owned-fd path. The latter fixture now injects connection `calloc` failure instead of the removed admission `malloc`. No exported symbol/type/name changes in object comparison; existing pointer/u64 slice ABI and body-length/copy signatures are unchanged. No Blood source, bindings, package allowlist, exports or config edits needed.

### Deterministic checks and limits

- Updated `server-parse-test.c` removes synthetic eager allocation and intercepts only transport `malloc`/cleanse. One-byte fragmented valid headers for 0/11/4097/8,388,608-byte bodies assert no allocation even after header completion and a zero callback. Patterned fragmented bodies assert exactly one allocation of the validated size (none for zero), exact stored/query/copy lengths, unchanged every-byte content, destination sentinels and non-writing insufficient-capacity refusal. Existing one-shot versus mixed-fragment field/body comparison remains. NULL/zero body and absent-field copies pass.
- Cleanse interception calls real OpenSSL cleansing and checks each cleansed byte is zero. Completed close and real owned peer EOF after six stored bytes check exact cleansed byte totals (stored bytes plus connection metadata), without cleansing uninitialized capacity. Separate EOF after validated positive-length headers and before header completion checks zero body allocations and metadata cleanup. All socket closure remains with the caller. A valid-header body allocation fault deterministically yields refused/error 0/no body; no malformed wire case added.
- Ingress fixture now asserts both incomplete-header and completed bodyless slots have NULL body/zero capacity. Queued fixture removes eager seed allocations and preserves its admission-failure check via `calloc`; its existing ordinary body-bearing classifier checks now use the real callback allocation. Existing queued-file refusal cases were retained, not expanded. Read fixture is unchanged. **All four fixtures pass C11 warnings-as-errors and both native/ASan execution, without sanitizer diagnostics.**
- **23/23 scoped native Blood tests**, none skipped/refused; preview and CLI entry checks and fresh builds pass. Existing real-preview ingress fixture passes its recv-barrier ordering and 0/11/4097/8 MiB completed-body decode checks. Existing large-read regression passes unchanged in preview and ordinary CLI modes, including exact full/range bytes through 64 MiB, existing limit/missing/corrupt behavior, streams and teardown. These runtime builds are not ASan-instrumented; native fixture ASan is the sanitizer evidence.
- Offline codehygiene prompted only blank-line grouping in the parser fixture. Final transport/parser scan has no squiggles; ingress has none. Two findings in untouched queued fixture lifecycle lines were left out of scope. Installed 0.5.0 advertises 0.8.0; no update performed.
- No new malformed/attack reproduction, security/availability claim, wall-clock timing assertion or timing/peak-memory measurement. Broader deployment/load/browser/mobile tests were not run; all parity gates remain open.

### Exact rerun commands, ABI and teardown

Repository root; actual OUT `/tmp/ns-server-allocation.p2eN3t`. Commands used cached pinned offline tools with no CPU/target override; build/test/runtime logs were captured under OUT and inspected. The following consolidates the executed commands (create a fresh OUT for a rerun):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-allocation.XXXXXX)
mkdir -m700 "$OUT/home"
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
git show 8900646:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
printf '%s\n' '#include TRANSPORT_SOURCE' '#include <stddef.h>' \
  'int main(void) {' \
  'printf("connection=%zu ingress=%zu heap=%zu error-offset=%zu\n", sizeof(struct server_connection), sizeof(struct ingress), RECEIVE_HEAP_LIMIT, offsetof(struct server_connection, error));' \
  'return 0; }' > "$OUT/size-probe.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-parse-test server-ingress-test server-read-test server-queued-test; do
    for variant in native asan; do
      flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-ingress-recv.c -ldl -o "$1/recv.so"
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
  for version in before after; do
    source="$1/transport-before.c"; if [ "$version" = after ]; then source="$PWD/server-storage/transport.c"; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -DTRANSPORT_SOURCE=\"$source\" "$1/size-probe.c" -lcrypto -lllhttp -o "$1/size-$version"
    "$1/size-$version" > "$1/size-$version.log"
  done
  diff -u "$1/symbols-before" "$1/symbols-after"
  diff -u "$1/size-before.log" "$1/size-after.log"
  python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-parse-test.c" --json
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-parse-test server-ingress-test server-read-test server-queued-test; do
  for variant in native asan; do sandbox "$OUT/$fixture-$variant"; done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/recv.so"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
uname -sm
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
sha256sum "$OUT/server-preview" "$OUT/nanosync"
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Linux x86_64, Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Nix Clang 21.1.8, Python 3.14.7, Bun 1.4.2. Dynamic stripped ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; no portable ABI/support-floor claim. SHA-256 preview `05b3ab586b1e5e00eef48abd8329fbd3d64fda18fdafbe14361535bdaaf6e7d6`, CLI `2f0b24c6292e782c97717447731be02cacb6a8c497263d1df32f4f7f952ed411`.

Final four native/ASan fixtures were rebuilt/rerun after the parser assertion/layout edits. Runtime fixtures assert SIGTERM 0, exact streams, released listener/lease and scratch removal; namespace teardown and fixture cleanup reap owned children. Process inspection found no remaining owned runtime. OUT (build store, binaries, logs, interposer, probe and disposable HOME/cache) and its temporary pointer were removed. Work remains unstaged/uncommitted for t41 verification; no deployment state retained.

# Capabilities during one queued verified file from bb67dfa

Started clean at `bb67dfaca82249a82d16603dd93f4d3c5dcc0a01`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read the [queued-egress](server-queued-egress-evidence.md) and [actual-backpressure](server-egress-backpressure-evidence.md) evidence, classifier/callers, Blood route/dispatch/reply path and browser config assignments. **t41 independently rebuilt the ASan guard, observer and preview, and reran the guard and real-backpressure fixture.** No agents, goals, staging, commit or push.

## Proven small seam and preserved boundaries

Only production change: private `ingress_health` becomes `ingress_plain_read`, admitting the additional exact `/v1/capabilities` path at **both** existing terminal-handoff sites in `nanosync_server_ingress_next`. All existing gates remain: REQUEST_COMPLETE, GET, empty body, ASCII Host/peer, selected headers absent except Host and absent or exact `Content-Length: 0`. Auth, cookie, origin, vault/proof and other selected-header variants, query/trailing-slash/method/body variants, partial/error completions and every other route remain deferred. Unknown ordinary headers retain existing parser behavior. No new native response/router.

Call chain remains `serve_owned` -> `decode_request` -> `handle` -> private `route` -> `json_reply` -> `write_reply`. `route` has only `handle` as caller; `handle` has only the serving dispatch as caller. Capabilities calls only `method(GET)`, string/JSON formatting and `json_reply`. It reads constants (`OBJECT_LIMIT` remains **8,388,608**) plus `state.browser.origin` and `.advertised`; serving assigns these only once before the owner loop, when web UI is enabled. Other browser operations mutate sessions/attempts, not those config fields. Capabilities accesses no database, disk, pepper, bootstrap proof, credentials, authorization, clock, transaction or cleanup. The admin path branch is distinct and cannot match either exact classifier path. `handle` adds browser headers only to `/admin` paths. Existing JSON Content-Type, Content-Length, connection-close and no-store headers are produced by the unchanged Blood helpers. The ordinary Blood capabilities client likewise uses empty credential/vault arguments; no client change is needed, and authenticated variants deliberately still defer.

No `/admin`, metadata/auth/transaction or housekeeping interleaving was enabled. Both scan/deletion `ingress_writing == 0` gates remain unchanged. Native exported symbol lists before/after are identical; no Blood Native declaration, FFI allowlist, ownership, aggregate allocation, slot count, result ABI, file cursor, admission or absolute receive/write deadline changed. Ordinary small replies remain synchronous. Independent local metadata writers and future-request-only revocation retain their existing contract. No request/response/object limit change, route addition, dependency/toolchain/pin/default/host/mobile change or public network access.

## Fresh verification

- Four existing C fixtures compile with C11 warnings as errors and pass natively and under ASan, with no sanitizer diagnostics: read/cursor, parser, ingress and queued ownership/scheduling.
- Queued synthetic check keeps exact partial sends/drain/EOF, file position, deferred error and every cleanup/failure/deadline assertion. Its former deferred capabilities request now carries a **synthetic** Authorization header, retaining deferred authenticated handoff after file completion. Existing health handoff remains; an exact bodyless capabilities handoff with `Content-Length: 0` is added while the same file and authenticated completion remain owned. Both paths are checked with absent/zero/`00` length and credential/range/cookie/origin/vault/bootstrap headers; capability query/slash/method/body/non-ASCII/incomplete variants and unrelated admin/bootstrap/head paths are rejected by the classifier. These are local nonmutating parser/socket checks, not authorization-abuse scenarios.
- **23/23 native Blood regressions** pass, none skipped/refused. Preview/CLI entry check, scoped Blood lint (zero findings), fresh preview/CLI builds and strict scoped TypeScript pass.
- Existing ingress real recv barrier passes unchanged: second health before first request completion, then first health, SIGTERM 0, listener/lease release.
- Existing passive observer run passes with **real kernel nonwritable file-socket readiness**, not masking: verified normal header/body prefix -> owned Python reader paused -> observer armed -> real four-entry owner poll nonwritable event `B` -> complete ordinary health 200 -> complete ordinary capabilities 200 with exact full expected JSON, including unchanged **8 MiB** advertisement -> explicit reader resume -> **all 9,437,292 bytes equal**, no extra bytes, socket EOF and Python exit 0/reaped. Capabilities also checks JSON Content-Type, no-store, connection-close and exact body Content-Length. Expected JSON is the existing legacy capabilities comparison with only the already-established 8 MiB Blood object limit, not a reduced field subset.
- Observer still calls real `send`/`poll`/`__poll_chk` unchanged and preserves result/errno. It now emits two `P` notifications rather than one: one successful ordinary response header for health and one for capabilities, each requiring the identified file still in the last owner poll and actual body sends below Content-Length. Each response is fully consumed, and its `P` awaited, before progressing; reader remains paused, received byte count unchanged, no file EOF. No socket buffers/flags, runtime poll arguments/revents/timeouts or data are changed. Fresh ELF inspection confirms the owner uses `__poll_chk(fds, 4, timeout, 32)`; serial ordinary writers' one-entry waits remain excluded. This is one benign download observation, not a general availability guarantee.
- Separately, the existing controlled `server-queued-health.c` interposer is **unchanged**, and the full preview large-read fixture passes with it: normal file header -> health and exact capabilities before readiness release -> exact normal file/EOF -> shutdown. This remains controlled scheduling evidence, **not** natural backpressure. The earlier controlled and observer checks/documents are retained, not relabelled or discarded.
- Full preview (with controlled optional check) and ordinary CLI large-read matrices pass: exact full/ranges through 64 MiB, small control, over-ceiling/missing/corrupt/416 checks, capabilities/health, human/JSON CLI streams and completed response shutdown barriers. Observer-only mode still intentionally skips those broader matrix cases; the separate runs cover them.
- Both pending-file modes retain post-drain capabilities barrier, SIGTERM exit 0, exact URL-only preview stdout/empty stderr, reaping, ECONNREFUSED listener, released `.sync-owner` and removed/asserted-absent scratch. Generated framing/checksum objects are opaque, **not AEAD/decryption evidence**. Credentials stay in private transient state/in-memory pipes, not argv/env/logs. Only fixed-label outputs were inspected.

Development: the first queued-native run failed one newly added expectation because the synthetic test used the unselected name `X-Nanosync-Bootstrap-Proof` rather than the actual selected `X-Nanosync-Bootstrap-Authorization`. Corrected the test spelling, not production parsing. All four native/ASan fixtures then passed, and passed again after whitespace-only readability edits. No runtime timeout/failure occurred in this slice. Offline codehygiene (two passes) prompted only blank lines/wrapped test logs/call formatting; no findings remain in touched logic. Two existing queued-test disposition-matrix layout/nesting flags remain unchanged. Installed 0.5.0 advertises 0.8.0; no update/install.

## Exact reproduction and runtime

Repository root, cached pinned offline tools only, no CPU/target overrides. Actual owned OUT: `/tmp/ns-cap-egress.SBkKJ7`. Build/native/runtime logs were private fixed-label files in OUT. Final source checks/runs:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-cap-egress.XXXXXX)
chmod 700 "$OUT"; mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
    for variant in native asan; do
      flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  for guard in server-ingress-recv server-queued-health server-egress-observer; do
    clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$1/$guard.so"
  done
  for version in before after; do
    source="$1/transport-before.c"; if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT") > "$OUT/build.log" 2>&1
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # No difference.
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext \
  --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict \
  --noUncheckedIndexedAccess --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable \
  blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts \
  > "$OUT/tscheck.log" 2>&1
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
  for variant in native asan; do
    sandbox "$OUT/$fixture-$variant" > "$OUT/$fixture-$variant.log" 2>&1
  done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so" > "$OUT/ingress.log" 2>&1
sandbox /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/server-egress-observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/observer.log" 2>&1
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" > "$OUT/guarded.log" 2>&1
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run > "$OUT/cli.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene server-storage/transport.c \
  interop/server-queued-test.c interop/server-egress-observer.c \
  interop/server-queued-health.ts interop/server-large-read.ts --json) \
  > "$OUT/hygiene-final.json" 2> "$OUT/hygiene-final.stderr"
file "$OUT/server-preview" "$OUT/nanosync" "$OUT/server-egress-observer.so"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
sha256sum "$OUT/server-preview" "$OUT/nanosync" "$OUT/server-egress-observer.so"
nm -D --defined-only "$OUT/server-egress-observer.so"
objdump -d "$OUT/server-preview" | grep -B6 -A3 '__poll_chk@plt'
git diff --exit-code -- packages blood-client/server-storage/server.blood blood-client/server-storage/request.blood blood-client/server-storage/storage.blood blood-client/server-storage/package.blood blood-client/cli blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
# Inspect only fixed-label outputs, then remove owned binaries/store/logs/HOME.
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-cap-egress-current
```

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Preview and CLI are stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview retains llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2 and glibc 2.44-25. Observer exports exactly `send`, `poll`, `__poll_chk` with unchanged signatures. No portable/minimum-CPU/support-floor claim. SHA-256:

- Preview: `de425bcedb7c7253cb0810adfd432e551cdaf6529a75c1ade1a02ee7b86d15d6`
- CLI: `1af93ac053368da7a39758f3ed77224149427e49667556e2b05e22a509cbca5f`
- Observer: `206696faa839f7b09bed79627a9d69c9179ead3d9e6f024bbe914bf2c2748be1`

All socket checks used private network/PID/tmp namespaces, hidden home, cleared environment, read-only host/checkout and only owned OUT host-writable. Runtime scratch/children/listeners/leases were removed/reaped by fixture assertions; OUT and its owned marker were removed after inspection. No sleeps, retries, flood, exploit/abuse requests, socket tuning or throughput/wall-clock success assertions; outer timeout is a failure guard only. Existing production deadlines/tick unchanged. Regular-file verification/pread and ordinary response writes can still block the owner; two deferred slots can still prevent admission. No concurrent auth/SQLite/admin, local authority-mutation, TLS/browser/proxy/service/deployment, general fairness/load/availability or wider parity claim. All broader checklist gates remain open.

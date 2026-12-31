# Download-only empty Range compatibility at af26485

Started clean at `af26485ff93f82e7d3d5afb1ba8753cda6c7217b`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. **t41 independently reran the final documented commands in fresh owned scratch (without repeating codehygiene): native/ASan, Blood tests/check/lint, strict TypeScript, native symbols, exact preview/CLI binary digests and both complete runtime modes passed. Owned scratch was removed.** No agents, goals, staging, commit/push, dependencies, pins/defaults, host/mobile/release or public-network work.

## Paired real HTTP before changing production

Read native `header_end`/`headers_end`, incremental parser/field decoding, Blood route/auth/download/range ordering, legacy `ObjectService.get`/`parseRange`, current paired fixture and evidence. The earlier [parser-only comparison](server-large-read-evidence.md#narrow-change-and-parser-comparison) missed native empty-known-header rejection: empty text could mean absent inside Blood, but explicit empty Range never reached Blood over HTTP.

First built unchanged preview from HEAD (SHA-256 `ea6442a9344ccfb031a3ce7ac9e1aa3b6734825dda166eb7bd7e4e37e924c80e`). Extended the existing isolated fixture with explicit empty and three-SP Range on its normally authorized, uploaded, positive catalogued **99-byte control** and **9,437,292-byte opaque manifest**. The initial assertions expected native 400 and legacy 416; that complete preview run passed, including all existing full/range/cap/missing/corrupt and teardown checks, before production edits.

Pinned node:http sent truly empty Range but refused the space-only request before a response; the initial exploratory fixture stopped safely with a fixed stage label and cleaned up. Replaced that client with a raw `node:net` socket writing exactly `Range:\r\n` or `Range:   \r\n`, without Fetch/header normalization. No malformed header grammar, hostile runtime requests, exploitation or live object mutation. Only ordinary HTTP in a private real-kernel loopback namespace.

For **both sizes**, before the fix:

| Request | Legacy | Blood native preview |
| --- | --- | --- |
| Range absent | 200, no Content-Range, exact full ciphertext | same, with exact Content-Length |
| `bytes=80-95` | 206, `bytes 80-95/L`, exact 16 selected bytes | same, Content-Length 16 |
| Empty or three SP | 416 / MALFORMED_REQUEST / `bytes */L`, 100-byte JSON | **400 / MALFORMED_REQUEST / no Content-Range**, 75-byte JSON |

Exact error bodies (no ciphertext or credentials): legacy `{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Requested byte range is not satisfiable"}`; Blood `{"protocolVersion":1,"code":"MALFORMED_REQUEST","message":"Request failed"}`. The compatibility target is status/code/catalog Content-Range, not changing the established generic Blood message.

## Bounded implementation

- `transport.c` permits empty/OWS-only **Range only**, and only when method is GET and the path matches the existing download route: `/v1/objects/{chunk,manifest,revision-private}/{64 lowercase hex}`, with the same `?` stripping as `server.blood`. This small predicate mirrors route grammar, not authorization; Blood remains authoritative. PUT, HEAD, presence, other routes, invalid kind/id and extra path components retain early refusal. Keep this predicate/tests synchronized if download routing changes.
- A private `range_empty` flag records explicit presence without inventing replacement header text. Duplicate detection checks both nonempty length and this flag, so empty/empty, empty/nonempty, nonempty/empty and nonempty/nonempty Range remain refused. Unrelated empty known headers still fail in the same callback. llhttp settings/grammar, `headers_end`, admission limits and deadlines are unchanged.
- Existing native field accessor adds synthetic **index 19**: absent/nonempty Range returns zero bytes; explicitly empty Range returns one byte `1`, capacity checked. Existing field indices 0–18, symbols, C signatures, FFI declarations and allowlist remain unchanged. `decode_request` carries this as typed `Request.range_empty`, default false, alongside unchanged Range text.
- Both existing download `byte_range` call sites receive that flag. Explicit emptiness rejects as 416 at the **existing** range-parse point. Existing Blood dispatch authorization, missing-catalog and above-cap precedence, nonpositive-length fallback, object verification/marking, file ownership and queues are untouched. Newly admitted empty Range now reaches those ordinary checks (rather than the old native generic 400); no credential enforcement changes. All successful reads still require existing verification. No generalized empty-header exemption or other-route behavior change.
- Private connection layout grows eight aligned bytes; two-slot native heap formula is **16,889,256 bytes**, previously 16,889,240, still <=17 MiB. Receive scratch remains 16 KiB. No payload, queue, upload, advertised or read cap changes.

## Final executed results

- **24/24 native Blood tests**, none skipped/refused. Existing deterministic 109/8,388,609-byte missing/corrupt catalog tests now include typed explicit emptiness: exact 416 JSON/Content-Range, no fd, integrity remains verified/checked-at NULL. Later absent/valid reads retain 503 and normal marking. Parser unit assertions distinguish absent from typed empty. No time-dependent tests added.
- Four C fixtures (`server-parse-test`, `server-read-test`, `server-ingress-test`, `server-queued-test`) pass **normally and with ASan**, warnings-as-errors. Parser additions feed one byte at a time: all three object kinds, OWS/tab/case normalization, query path, absent/nonempty/empty metadata and capacity checks, every duplicate ordering, unrelated empty Content-Type/Authorization, PUT/HEAD/other kind, health/presence, invalid id and extra component refusals. Existing parser/body/EOF, verifier/read/egress, slot/queued ownership/cleanup checks remain.
- Blood entry checks, scoped lint (**zero findings**), fresh preview and CLI builds, strict scoped TypeScript and symbol-list comparison pass. Offline codehygiene has **no final squiggles** on the three touched C/TS files. One cleanup split wire-response collection from assertions, replaced nested expectation ternaries with a case table and corrected layout. Installed 0.5.0 advertises 0.8.0; not updated.
- **Complete final isolated preview and ordinary CLI large-read fixtures pass** (rerun after final fixture layout changes). Both retain exact full/range byte checks at 99, 8,388,608, 8,388,609, 9,437,292, 67,108,864 and 67,108,865. Blood remains 200/206 through 64 MiB and 503 above it; legacy still reads all fixture sizes. Selected open/suffix/cross-64-KiB ranges, existing invalid ranges, checksum/length/capabilities/health, offline missing/corrupt and scanner diagnostics remain checked.
- New raw-socket matrix runs on control, large and overcap objects, with empty and three-SP Range. Final known positive in-cap results: both **416 / MALFORMED_REQUEST / `bytes */L`**, exact legacy 100-byte versus Blood 75-byte JSON above. Unauthorized requests omit Authorization entirely and return **401 / UNAUTHORIZED / no Content-Range**; authorized absent rows return **404 / NOT_FOUND / no Content-Range**. Blood's known 67,108,865-byte object returns **503 / UNAVAILABLE / no Content-Range** (legacy 416 with catalog length). All these responses assert complete exact JSON, exact Content-Length, no Transfer-Encoding, no ciphertext-checksum header and no Authorization/Set-Cookie/CSRF headers. No object bytes or credential values are returned/logged on these error paths.
- Exact control bodies: Blood unauthorized/missing/overcap use generic `Request failed`, respectively **70/67/69 bytes**; legacy unauthorized is `Authorization is required` (**81 bytes**), missing is `Object not found` (**69 bytes**), with the corresponding protocolVersion/code. No credential/device/object identifiers, raw HTTP, cookies or child streams are logged; only fixed stages, public status/code/length/Content-Range labels. Disposable credentials stay in ordinary fixture memory/private state and authorized HTTP, never argv/env/logs.
- CLI human/JSON stdout/stderr contracts, completed capabilities barriers, SIGTERM exit 0, listener refusal after stop, lease release, process reaping and owned scratch removal pass. Preview shutdown/streams/lease checks pass. Missing/corrupt mutation remains offline under the ordinary ownership lease. Opaque large frames establish framing/checksum, **not AEAD/decryption**.

## Commands, pinned ABI and teardown

Repository root, cached pinned offline development shell, no target/CPU override. Actual owned output `/tmp/ns-empty-range-run`, mode 0700. Build/check logs have fixed filenames under OUT; raw runtime streams stay in fixture memory, not saved. Before production edits the build/runtime commands used `before-preview`, and the initial fixture asserted native 400 only for its known empty cases. The final fixture intentionally asserts the corrected contract, without a compatibility-mode option.

```sh
git status --short
git rev-parse HEAD origin/blood-rewrite
git merge --ff-only origin/blood-rewrite
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-empty-range.XXXXXX)
chmod 700 "$OUT"
mkdir -m 700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
# Each command below was redirected to a separate fixed-label log beneath OUT.
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main server-storage/read_tests.blood server-storage/server_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/request.blood server-storage/objects.blood server-storage/read_tests.blood server-storage/server_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  for fixture in server-parse-test server-read-test server-ingress-test server-queued-test; do
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture"
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-asan"
  done
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$@"
}
for fixture in server-parse-test server-read-test server-ingress-test server-queued-test; do
  sandbox "$OUT/$fixture"
  sandbox "$OUT/$fixture-asan"
done
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-parse-test.c" "$PWD/interop/server-large-read.ts" --json)
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  for version in before after; do
    source="$1/transport-before.c"
    if [ "$version" = after ]; then source=server-storage/transport.c; fi
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -c "$source" -o "$1/transport-$version.o"
    nm -g --defined-only "$1/transport-$version.o" | awk "{print \$2, \$3}" > "$1/symbols-$version"
  done
  diff -u "$1/symbols-before" "$1/symbols-after"
' bash "$OUT")
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync"; readelf -l "$OUT/server-preview" | grep interpreter; readelf -l "$OUT/nanosync" | grep interpreter; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync"; }
(cd blood-client && nix develop --offline path:. --command clang --version)
git diff --exit-code -- packages blood-client/flake.nix blood-client/flake.lock blood-client/server-storage/disk.c blood-client/server-storage/server.blood blood-client/server-storage/storage.blood blood-client/server-storage/package.blood blood-client/cli
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

Runtime sandbox: cleared inherited environment, hidden home, host/checkout read-only, isolated kernel network/PIDs, disposable `/tmp`, only owned OUT writable. The outer timeout is a safety guard, not a correctness deadline; no sleeps, timing thresholds or retries added. Native parser was also run directly once before the isolated reruns; all HTTP comparison runs were isolated.

ABI: Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Clang **21.1.8**. Fresh preview/CLI are stripped ELF64 dynamic PIE, GNU/Linux 3.10.0 note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. glibc **2.44-25**, llhttp **9.4.3**, OpenSSL **3.5.8**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**; CLI additionally curl **8.22.0** and its unchanged closure. Exported native symbol lists match; field 19 is an additive internal accessor contract, not a new symbol/signature or public compatibility-floor claim. SHA-256: preview **`2b30269b73d2b27d88cb518d9857cf4ccb40cdbbdef6a939f13afa778f2b0e24`**, CLI **`ef8b0460ec946ebbdd78aeede3c67e45c1c18d4d62f5981e3406c6fe67af1d50`**.

After inspection, owned build/store/binaries/scripts/logs were removed with OUT; fixture processes and private runtime roots were already reaped/removed by their own assertions. No credential artifacts retained. No parity checkbox closes. Existing 64 MiB read ceiling/8 MiB upload advertisement, serial preverification, cooperative immutable-file contract, deployment/load/TLS/platform limitations remain. No broad browser/admin runtime, host, mobile, release or installed-service verification.

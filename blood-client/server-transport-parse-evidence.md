# Serial request parser seam at ddbf2bb

Started clean at `ddbf2bb`; `git merge --ff-only origin/blood-rewrite` reported already up to date against the locally recorded ref. No fetch/remote-freshness claim. Read Blood/Ponytail/codehygiene, all of `transport.c`, request decoding/serving, native declarations/allowlist, existing C fixture style and server checklist. No agents, goals, staging, commit/push, dependencies/toolchain/default/host changes or public networking.

## Scope and lifetime

Only production change: private `request_parse` holds llhttp settings, parser and cumulative received bytes across feeds. `request_parse_init` borrows the existing owned `server_connection` accumulator through parser.data; both stay at stable addresses until parsing ends. No additional allocation, body copy or connection lifetime change. The blocking adapter still owns peer discovery, allocation, the same 10-second monotonic deadline, wait/recv, EINTR/EAGAIN, cancellation and failure cleansing/free. Success transfers the same accumulator handle to Blood; parsing state then expires. Callers must stop feeding on complete/refused and never move live parser state.

`request_parse_feed` returns typed needs-input/complete/refused, without waiting or touching sockets. Exact end-of-input paused completion still takes precedence over the old next-iteration total-budget check. Noncomplete HPE_OK over the existing total budget refuses without another socket read, just as the former loop exit did. No limits or classification changes. All callbacks, Host/peer/header validation, field ordering, body/error representation, metadata/crypto safeguards, fd ownership and reply paths are unchanged.

Complete production caller chain: preview `main` and CLI `server_command` → `serve` → `serve_owned` → `Native.request` (only production request caller). `storage.blood` declares that ABI and `package.blood` allowlists it. On success, `serve_owned` defers `Native.connection_close` and its independently owned fd close; `decode_request` calls `Native.body` and `request_field`, the only `Native.field` caller. Request/decoding/close declarations and callers need no edits. The new fixture directly calls private init/feed plus public request/close; existing `server-read-test.c` includes transport for its unchanged send checks. No exports/config/fixtures beyond the new helper require changes.

**Still serial:** one accepted connection is read, decoded, handled and replied to before accepting another. Readiness remains the ordinary completed capabilities barrier. Next seam: a bounded single-owner poll loop retaining stable per-request parser/accumulator, existing deadlines and explicit cleanup, before serial dispatch on the existing database owner. That requires separate design/verification of admission bounds, cancellation/completion/error order and reply progress; no database ownership transfer, threads or dispatch introduced here. This slice does not establish concurrency or load parity and closes no checklist gate.

## Checks

- C11 warnings-as-errors; existing `server-read-test.c` guards passed.
- New `server-parse-test.c`: valid fragments split method/path/version, header name/value and body; every accumulated field length/byte (including absent fields) and body byte equals one-shot and explicit expected values. Stable separately owned states, production close cleanup. A real owned loopback TCP peer sends a valid incomplete body then shuts down writing; request returns NULL/error 0 and leaves socket closure to its caller. No sleep/timing assertion, malformed/attack case or new policy. Both normal and ASan builds pass, including early-close memory cleanup without sanitizer diagnostics.
- **23/23 native tests passed**, none skipped/refused: read/server/maintenance/vault/admin/enrollment files. Entry check and scoped lint pass (0 findings).
- Fresh preview and CLI builds pass. Unchanged `server-large-read.ts` passes in both default preview and `--cli-server-run` modes: exact full/range bytes through 64 MiB, existing over-ceiling/missing/corrupt/416 assertions, capabilities/health, ordinary human/JSON startup streams, SIGTERM exit 0, listener and ownership release, owned scratch removal. Existing opaque framing/checksum objects are not a decryption claim. No broad browser run.
- Offline codehygiene: no squiggles in either C file; no cleanup edits needed. Installed 0.5.0 advertises 0.8.0; no update/install.
- Before/after C object global defined symbol type/name lists compare equal. Native ABI unchanged: `void *nanosync_server_request(int32_t, uint32_t *, uint64_t)`; `int32_t nanosync_server_field(void *, uint32_t, char *, uint64_t)`; `int64_t nanosync_server_body(void *, unsigned char *, uint64_t)`; `void nanosync_server_connection_close(void *)`. Blood slices retain pointer/length expansion. New functions/types are private C only.

## Commands and ABI

Repository root; actual fresh owned OUT `/tmp/ns-server-parse.C32neo`. Logs redirected to fixed labels under OUT, inspected before removal. Cached pinned offline tools only, no CPU/target override. Executed gates (create a fresh OUT for reruns):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-parse.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  command -v blood clang python3; python3 -c "import numpy"; blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-parse-test server-read-test; do
    clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture"
  done
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsanitize=address -fno-omit-frame-pointer interop/server-parse-test.c -lcrypto -lllhttp -o "$1/parse-asan"
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-parse-test parse-asan server-read-test; do sandbox "$OUT/$fixture"; done
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_server_preview.main -o "$OUT/server-preview")
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" build nanosync_cli.main -o "$OUT/nanosync")
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" check nanosync_server_preview.main nanosync_cli.main)
(cd blood-client && nix develop --offline path:. --command blood --db "$OUT/store" lint server-storage/request.blood server-storage/server.blood server-storage/storage.blood)
(cd blood-client && nix develop --offline path:. --command python3 /home/firesquid/.pi/agent/skills/codehygiene "$PWD/server-storage/transport.c" "$PWD/interop/server-parse-test.c" --json)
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
{ uname -sm; blood --version; "$BUN" --version; file "$OUT/server-preview" "$OUT/nanosync"; readelf -l "$OUT/server-preview" | grep interpreter; ldd "$OUT/server-preview"; ldd "$OUT/nanosync"; sha256sum "$OUT/server-preview" "$OUT/nanosync"; }
git diff --exit-code -- blood-client/flake.nix blood-client/flake.lock packages
git diff --cached --exit-code
git diff --check
rm -rf -- "$OUT"
test ! -e "$OUT"
```

ABI: Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Bun 1.4.2, Nix Clang 21.1.8. Stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview links glibc 2.44-25, llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2; CLI also retains curl 8.22.0 and its existing dependency closure. SHA-256 preview `fab170018c24cec074736c025632a9855747bbc171a99933c128bed2adc3cc19`; CLI `7c412ab230c578f25a28b377dcf0a6308828cd12a79ffc1ca6645dc024f9858e`. No portable ABI/support-floor claim.

All commands passed on their first attempt. Namespace teardown and fixture assertions reaped runtime children, released listeners/leases and removed fixture scratch; process inspection found no remaining owned runtime. Removed OUT including build store, binaries/logs and disposable HOME/Bun cache; no deployment state retained. t41 independently rebuilt/reran the ASan parser fixture and Blood preview oversized-read regression; both passed and the rerun output was removed.

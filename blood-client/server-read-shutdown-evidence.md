# Cooperative preverification shutdown from clean 1a7c511

Started clean at `1a7c511ad48a1ea9f8e5e11370ec915b52a591b8`; fetched origin and `git merge --ff-only origin/blood-rewrite` reported already up to date. HEAD matched the freshly fetched tip. This records the implementation run; **t41 independently rebuilt and reran the documented commands in fresh owned scratch, including all five native/ASan+UBSan fixtures, both Blood test engines, ABI/symbol checks, strict TypeScript and both ordinary plus both held preview/CLI modes. Exact binary digests, completion/cleanup summaries and empty outer stderr matched; owned scratch was removed.** No agents, goals, staging, commit/push, dependencies, pins/defaults, host, release or mobile changes.

## Small private seam

Read the owning verifier introduced at c949705, its borrowed inspector, every native/test link caller, transport stop/listen/wait/write/ingress paths, Blood download error marking, Reply cleanup and ordinary server owner loop. `server-storage/stop.h` declares one **hidden native accessor**, implemented beside transport's existing `static volatile sig_atomic_t stopping`. No second lifecycle flag, signal-handler change, Blood FFI/allowlist/public ABI, queue, cap, header or authority-policy change. The signal handler still only assigns the existing `sig_atomic_t`; listener setup still resets it as before.

Only the synchronous `nanosync_server_read_open` driver checks that accessor: before each existing private step, and after the terminal step immediately before take. Stop latches `-ECANCELED` and closes through the same owning cleanup, including a finalized-but-untaken fd. Take never publishes the owner's partial or finalized output on cancellation. There is no extra read/EOF step after observing stop. Safe open, exact length, prefix/full digest, stable private-stat checks and same-fd transfer on normal success remain unchanged.

`inspect_file`/`nanosync_server_inspect` and maintenance/offline inspection never consult the flag. Disk-only staging test/writer link callers supply an explicit no-serving accessor stub; actual package builds already link disk and transport together. No weak fallback or production default silently omits cancellation.

Blood needs no change: `download_existing`'s marking allowlist excludes `-125` (`ECANCELED`), so this becomes Storage **before** any catalog mark or successful file Reply/header construction. The existing handler can construct an INTERNAL error Reply, but transport's existing stop check refuses its write before sending headers/body. The ordinary owner subsequently observes its existing cancelled ingress result and exits normally. Success fd ownership and digest-mismatch closure remain unchanged.

**Cooperative only:** a signal does not abort an in-progress regular-file read/open/stat or OpenSSL operation. The next driver boundary observes stop when control returns. No asynchronous/hard storage cancellation, new verification deadline, latency bound or race-free atomic signal-to-transfer guarantee is claimed. Existing 8 MiB upload/advertised cap, 64 MiB read ceiling, serial owner and cooperative immutable/private-file assumptions remain. Periodic maintenance itself is deliberately unchanged.

## Deterministic checks and observed results

- C first, then runtime: existing `server-read-test.c` wrappers now deliver real handled SIGTERM and SIGINT before any read; after read 1, 3 and the last data read (129); after EOF (130); during digest finalization; and with an interrupted first read. Exact call counts assert no extra step/read. Every cancellation returns exactly `-ECANCELED`, all 112 caller bytes stay sentinel-identical, the observed original fd is closed, EVP live count returns to zero, and fd count returns to baseline. Existing repeated close/step, reused-fd and take-once tests remain. With stop still set the ordinary inspector returns all exact bytes; clearing stop restores exact read-open output/fd/EOF position.
- All five native C fixtures (`read`, `staging`, `parse`, `ingress`, `queued`) pass C11 warnings-as-errors and both native and ASan+UBSan execution without diagnostics. Disk-only staging writer also compiles/links with its existing publication wrapper; its crash/publication runtime was not rerun.
- Fresh pinned offline store: **24/24 default Blood tests and 24/24 explicit native tests**, no failures/skips/refusals. Preview/CLI entry checks, scoped lint (zero findings) and fresh preview/CLI builds pass. No Blood source changes.
- Before/after disk and transport object **GLOBAL DEFAULT defined symbol type/name lists are identical**. New accessor is `GLOBAL HIDDEN` in the native object and absent from the built executable's dynamic symbols. Existing FFI declarations/allowlist are unchanged. This is a private native link seam, not an unchanged-all-local-symbols claim or portable release ABI certification.
- Both ordinary large-read modes pass on actual isolated kernel loopback: full/range exact bytes, SHA/length/Content-Range, 416/authorization/catalog controls, existing 8 MiB boundary and 64 MiB ceiling, 64 MiB+1 refusal, missing/corrupt behavior, capabilities/health, exact ordinary CLI human/JSON streams and normal SIGTERM exit 0. Opaque large frames establish framing/checksum, **not AEAD/decryption**.
- New fixture-only `server-read-hold.c` uses the existing LD_PRELOAD + fd3/fd4 pipe pattern. After an armed completed real 65,536-byte object read, it blocks SIGTERM before reporting H, then `sigsuspend`s with only SIGTERM unblocked. S is written **outside any handler**, only after the installed ordinary handler returns. Parent waits for H, sends SIGTERM, waits for S, then releases R. No replacement handler or signal-handler I/O. Any subsequent verification read asserts failure. Both preview and **ordinary copied-prefix CLI `server run`** pass: exit 0, exact streams, **zero total wire bytes**, unchanged catalog integrity status/timestamps, listener refusal, lease release and child reaping.
- The held fixture freezes **CLOCK_REALTIME only** at its first real value so a slow CI pause cannot trigger another legitimate periodic integrity scan and change the catalog timestamp. Monotonic transport clocks/deadlines remain real; no verification deadline is introduced or simulated. Baseline catalog snapshot is taken after the completed capabilities/startup-maintenance barrier. The first fixture attempt compared against pre-startup timestamps and correctly failed at catalog comparison because normal startup scans update them; final checks use the post-startup baseline. No production workaround was needed.
- Strict TypeScript with noUncheckedIndexedAccess passes. Offline codehygiene was run on touched code: no production-change or hold-wrapper diagnostics; layout spacing/wrapping improved fixture code. Existing independent lifecycle assertion duplication/prefix-index flags are not abstracted away. Installed 0.5.0 advertises 0.8.0; no update/install.

## Reproduction

Repository root; successful owned OUT was `/tmp/ns-stop-verify.bUOLCQ`. Cached locked tools only, no CPU/target override. Commands below group the final successful checks; native cancellation was run before Blood/runtime and rerun after the final last-data-boundary assertion. All four runtime modes were rerun against the final fixtures.

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
OUT=$(mktemp -d /tmp/ns-stop-verify.XXXXXX)
chmod 700 "$OUT"; mkdir -m700 "$OUT/home"
for part in disk transport; do
  git show "1a7c511:blood-client/server-storage/$part.c" > "$OUT/$part-before.c"
done
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  blood --version; clang --version; python3 --version
  for variant in native asan; do
    flags=""; if [ "$variant" = asan ]; then flags="-fsanitize=address,undefined -fno-omit-frame-pointer"; fi
    for fixture in read staging parse ingress queued; do
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument $flags "interop/server-$fixture-test.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-read-hold.c -ldl -o "$1/read-hold.so"
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument interop/server-staging-writer.c server-storage/disk.c -Wl,--wrap=linkat -lcrypto -o "$1/staging-writer"
  for part in disk transport; do
    for version in before after; do
      source="$1/$part-before.c"; if [ "$version" = after ]; then source="server-storage/$part.c"; fi
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -Iserver-storage -c "$source" -o "$1/$part-$version.o"
      readelf -Ws "$1/$part-$version.o" | awk '\''$5 == "GLOBAL" && $6 == "DEFAULT" && $7 != "UND" {print $4, $8}'\'' | sort > "$1/$part-$version.symbols"
    done
    diff -u "$1/$part-before.symbols" "$1/$part-after.symbols"
  done
  readelf -Ws "$1/transport-after.o" | grep nanosync_server_stop_requested
  blood --db "$1/store" test --engine native server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" test server-storage/read_tests.blood server-storage/server_tests.blood server-storage/maintenance_tests.blood server-storage/vault_tests.blood server-storage/admin_tests.blood server-storage/enrollment_tests.blood
  blood --db "$1/store" check nanosync_server_preview.main nanosync_cli.main
  blood --db "$1/store" lint server-storage/storage.blood server-storage/objects.blood server-storage/maintenance.blood
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
' bash "$OUT")
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --setenv UBSAN_OPTIONS halt_on_error=1 --setenv ASAN_OPTIONS detect_leaks=1 \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$@"
}
for variant in native asan; do
  for fixture in read staging parse ingress queued; do sandbox "$OUT/$fixture-$variant"; done
done
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-large-read.ts blood-client/interop/server-read-shutdown.ts
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
sandbox /usr/bin/env NS_TEST_READ_HOLD="$OUT/read-hold.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox /usr/bin/env NS_TEST_READ_HOLD="$OUT/read-hold.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
uname -sm; "$BUN" --version
file "$OUT/server-preview" "$OUT/nanosync"
readelf -l "$OUT/server-preview" | grep interpreter
ldd "$OUT/server-preview"
sha256sum "$OUT/server-preview" "$OUT/nanosync"
! readelf --dyn-syms -W "$OUT/server-preview" | grep -q nanosync_server_stop_requested
git diff --check; git diff --cached --exit-code
rm -rf -- "$OUT"; test ! -e "$OUT"
```

Linux x86_64; Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Clang **21.1.8**, Python **3.14.7**, Bun **1.4.2**. Both binaries are stripped dynamic ELF64 PIE with GNU/Linux 3.10.0 ABI note and interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview links glibc **2.44-25**, OpenSSL **3.5.8**, llhttp **9.4.3**, SQLite **3.53.3**, libunistring **1.4.2**, zlib **1.3.2**. SHA-256: preview `1afd6f651be5299774c772c02e412d4426a4d1beb0ce34f2b95bef4c331d2464`; CLI `47996395b94d00e4b6e2120653dba430ef014231bd22bbbda763c62d82fdedc1`.

Runtime used actual private network/PID/tmp namespaces and kernel loopback, cleared environment, hidden home, read-only host/checkout and only owned OUT writable on host. Outer timeout is a safety guard, never a correctness deadline. No sleeps or elapsed-time assertions. Only fixed fixture labels/counts were logged, not raw child credentials. All children stopped/reaped, listener/lease/scratch assertions passed, and owned OUT/store/binaries/logs/HOME plus `/tmp/ns-stop-current` were removed after inspection. Work stays unstaged/uncommitted; no parity checkbox closes.

Skipped broader browser/admin/standalone-auth, load/concurrency, mobile, installer/service/release, TLS/proxy and deployment suites. This does not establish interruption of blocked storage syscalls or bounded shutdown latency. Historical owning-verifier evidence remains in [server-read-preverification-evidence.md](server-read-preverification-evidence.md).

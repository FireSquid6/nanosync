# One queued verified file response from c98e684

**Separate follow-up:** [one actual socket-backpressure download from `5144cee`](server-egress-backpressure-evidence.md) uses a passive observer, not this controlled readiness barrier. The historical checks/limits below remain distinct; follow-up independent t41 verification is pending.

Started clean at `c98e6849728bc26a6eb2cc79e9e01fdbc82f7948`. HEAD and the locally recorded `origin/blood-rewrite` matched; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. This implements the explicitly narrower follow-up to the [historical authority stop](server-queued-egress-blocker.md), not its stronger global exclusion. **t41 independently rebuilt the preview and ASan/fixture helpers, and reran the cursor-ownership and guarded loopback checks.**

## Scope and authority

Read the blocker, requirements/security, prior cursor/ingress/large-read evidence, download/read-open/reply lifetime, owner dispatch and serving loop. The unchanged contract is revocation of **future requests**, not cancellation of an already authorized response. `setup.blood:owner_request` still permits independent local metadata transactions alongside serving. No global gate, writer wait, SQLite transaction across output, reauthorization, or in-flight policy change. No concurrent local revocation/security-abuse tests were run.

Production changes are confined to `server-storage/{transport.c,storage.blood,package.blood,request.blood,server.blood}`. Tests are `interop/server-queued-test.c`, `server-queued-health.{c,ts}` and the optional invocation in the existing `server-large-read.ts`. Only README/checklist/historical-blocker clarification and this evidence accompany them. No dependencies, pins, public defaults, toolchain/host configuration, packages/baseline implementation, mobile, agents, goals, staging, commit or push changes.

## Exact ABI and ownership

Two added C symbols, with corresponding Blood Native declarations and FFI allowlist entries:

```c
int32_t nanosync_server_ingress_file(void *handle, int32_t fd, int32_t file,
    uint64_t length, uint64_t start, uint64_t end,
    const unsigned char *header, uint64_t header_length);
int32_t nanosync_server_ingress_writing(void *handle);
```

Blood `header: [u8]` expands to pointer plus u64 length. All prior C symbols/signatures, including the synchronous `nanosync_server_file_reply`, remain. Object symbol comparison adds exactly these two `T` symbols, removes none. `ingress_writing` returns 0/1. Queue admission returns 0 only after a bounded header copy and transfers both exact descriptors on that success alone; negative errno transfers neither and sends nothing. It refuses a second file, absent/oversized header (>4,096 bytes), invalid/aliased ownership, non-stream socket, stop/clock failure and the existing cursor's span/regular-file/euid/0600/single-link/exact-size checks. It never opens, duplicates or re-verifies a replacement fd.

`download_existing` remains unchanged: authorization/catalog lookup and complete bounded SHA-256/size verification precede success construction. The catalog statement finishes before output. The same verified no-follow descriptor enters the cursor; its shared seek position is not changed by `pread`. The temporary read-only existing-object interval remains **>8 MiB through 64 MiB**, with unchanged 8 MiB upload/advertisement and integrity/framing checks.

Blood `write_reply(fd, move reply, ingress = .None) -> bool` now returns true only for successful socket transfer. Without ingress it retains the synchronous file adapter; ordinary non-file replies are still serial and return false. On admission success it sets `reply.file = -1` before the existing deferred Reply close; `serve_owned` disables only its socket close. Request accumulator/body cleanup still runs. On failed admission the existing defers close the file and socket. No serial retry or JSON fallback is attempted. The serving ingress defer closes outstanding file ownership before disk/database/listener/lease teardown.

Ingress embeds exactly one existing 65,536-byte cursor chunk and one 4,096-byte header array. There is no per-file allocation or unbounded queue. The existing native aggregate formula now includes both: **16,889,240 bytes**, under the same compile-time 17 MiB cap, excluding allocator overhead, existing serial Blood decode/reply buffers and the 16 KiB receive scratch. There are still two receive/deferred slots, at most three accepted sockets including the queued file/temporary Blood handoff, plus the borrowed listener and one transferred file descriptor.

Completion, socket/read failure or deadline abort closes both transferred descriptors once and cleanses the entire cursor (including chunk) and header. Stop, fatal poll/clock, wrong result-slice ABI or ingress destruction additionally clears all pending receives. Repeated cleanup cannot close transferred descriptors again. Borrowed listener ownership is unchanged. File errors yield the ordinary -EAGAIN owner-loop continuation after closing; the existing caller already ignored failed writes, so there is no new error response after partial bytes.

## Scheduling and limits

The same owner poll watches the file socket for POLLOUT together with the existing listener/two receive slots. Each round performs at most one cursor step (one nonblocking send **or** <=64 KiB pread), one <=16 KiB recv per active receive slot and one accept. The file keeps its original absolute monotonic +10-second deadline; progress, yields and health do not reset it. Deadline/stop are checked before further file I/O. Poll wake is bounded by the existing absolute one-second tick, pending receive deadlines and file deadline. No extra thread, disk worker, timer service or readiness busy loop is introduced.

Terminal non-health requests and received error classifications stay in their existing slots and are excluded from poll; an expired partial request becomes a deferred malformed completion. Even request allocation/peer-capture failure retains its exact accepted fd as a bounded slot-local malformed completion instead of dispatching during a file. On release, the old fd/error classification hands off once. Complete requests do not become malformed just because their receive deadline passes while deferred. Ordinary no-file parse-completion/EOF handoff remains immediate.

Only a fully parsed exact `GET /v1/health`, empty body, ASCII Host/peer, no selected special headers and absent or exact `Content-Length: 0` may bypass. Query/method/body/special-header variants stay deferred, as does non-ASCII Host text that could otherwise produce a Blood decode error. Unknown ordinary headers retain existing parser behavior. There is no native health body or alternate router: Blood still decodes and calls `handle` -> the existing health route, which performs no authorization/SQLite/cleanup. Both periodic scan and deletion cleanup are gated on `ingress_writing == 0`; their schedules are not advanced while deferred.

This is cooperative scheduling, not asynchronous storage: preverification and regular-file pread can block on disk. A health reply still uses the existing bounded synchronous ordinary writer. Cancellation/deadline enforcement resumes when control returns to the owner; no real-time responsiveness/closure guarantee during storage or ordinary write waits is claimed. Two retained non-health completions occupy both slots and prevent health admission until a slot is available. There is no concurrent auth, SQLite, administration, upload, sustained-load, fairness-under-load, arbitrary same-UID mutation protection, global local-writer exclusion, natural-backpressure availability or general concurrency-parity claim.

## Fresh checks

- All four C fixtures compile with C11 warnings as errors and pass both natively and under ASan, without sanitizer diagnostics: existing read/cursor, incremental parser, two-slot ingress and new queued ownership/scheduling checks.
- New native fixture uses owned synthetic private files/socketpairs, capped short sends, a fake monotonic clock advanced only on idle poll, and bounded iteration assertions. It proves header-copy independence, admission failure retaining caller ownership, one-file cap, exact byte concatenation through partial progress, unchanged file seek position/two positioned reads, health bypass while a capability completion is deferred, and deferred parsed error delivery after completion. Deferred fds are excluded from readiness polling. Injected deadline/stop/send/read/poll/clock/ABI/owner-clear paths check exact descriptor closure and zeroed cursor/header, including repeat cleanup. A real accepted local socket with injected request allocation failure checks deferred malformed handoff and cancellation cleanup. No sleeps or wall-clock success thresholds.
- **23/23 native Blood regressions**, none skipped/refused; focused preview/CLI entry check, scoped Blood lint (zero findings), fresh preview and CLI builds pass.
- Existing real preview ingress recv barrier passes: second health 200 while the first accepted request is incomplete, then first health 200, SIGTERM 0 and listener/lease release.
- Existing large-read fixture passes in preview and ordinary CLI modes: exact full/ranges through 64 MiB, small control, over-ceiling/missing/corrupt/416/capabilities/health, human/JSON CLI streams, completed shutdown barriers, SIGTERM 0 and ownership/listener release.
- Optional real-loopback check in that same disposable fixture passes: normal fully verified 9 MiB file header actually sent -> test-only interposer withholds only that socket's poll readiness -> existing Blood health 200 while file remains pending -> explicit pipe release -> exact complete normal file/EOF -> normal capabilities barrier -> SIGTERM 0 and released lease. Interposer sends no HTTP, changes no data/results and blocks no owner thread; its extra pipe only synchronizes test readiness. This is controlled scheduling, not evidence of natural backpressure or load behavior. Generated opaque framing/checksum objects are not decryption evidence; no user data or real secrets are used or printed.
- Focused TypeScript check passes. Its first invocation exposed a missing DOM.AsyncIterable lib in the standalone check and the stream's declared string-or-buffer union; final command supplies the lib and asserts Buffer at the fixture receive boundary. No dependency change.
- Two offline codehygiene passes: no squiggles in transport/interposer/helper after separating test phases. Two remaining native-test flags concern the explicit disposition matrix's layout/nesting, retained rather than obscuring independent lifecycle assertions with new abstraction. Installed early-preview 0.5.0 reports 0.8.0 available; no update performed.

## Reproduction commands and cleanup

Repository root, pinned cached tools only, no CPU/target overrides. Actual owned OUT was `/tmp/ns-server-queued.PceCbu`; logs inspected before removal. Final build/check/native/runtime commands:

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-server-queued.XXXXXX)
mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
git show HEAD:blood-client/server-storage/transport.c > "$OUT/transport-before.c"
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  blood --version; clang --version
  clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument -fsyntax-only server-storage/transport.c
  for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
    for variant in native asan; do
      flags=""
      if [ "$variant" = asan ]; then flags="-fsanitize=address -fno-omit-frame-pointer"; fi
      clang -std=c11 -Wall -Wextra -Werror -Wno-unused-command-line-argument $flags "interop/$fixture.c" -lcrypto -lllhttp -o "$1/$fixture-$variant"
    done
  done
  for guard in server-ingress-recv server-queued-health; do
    clang -std=c11 -Wall -Wextra -Werror -shared -fPIC "interop/$guard.c" -ldl -o "$1/$guard.so"
  done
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
  python3 /home/firesquid/.pi/agent/skills/codehygiene server-storage/transport.c interop/server-queued-test.c interop/server-queued-health.c interop/server-queued-health.ts --json
' bash "$OUT")
diff -u "$OUT/symbols-before" "$OUT/symbols-after" # Exactly the two additions above.
sandbox() {
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s "$@"
}
for fixture in server-read-test server-parse-test server-ingress-test server-queued-test; do
  for variant in native asan; do sandbox "$OUT/$fixture-$variant"; done
done
sandbox "$PYTHON" blood-client/interop/server-ingress.py "$OUT/server-preview" "$OUT/server-ingress-recv.so"
sandbox /usr/bin/env NS_TEST_EGRESS_GUARD="$OUT/server-queued-health.so" "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview"
sandbox "$BUN" blood-client/interop/server-large-read.ts "$OUT/nanosync" --cli-server-run
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts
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

Linux x86_64, Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Python 3.14.7, Bun 1.4.2. Both builds are stripped dynamic ELF64 PIE with GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Preview retains llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2 and glibc 2.44-25. No support-floor/portability claim. Final binary SHA-256:

- Preview: `1096f62a78bbd1e3030344a51663e81cbc244bc8fe953d4ad30fbf5abe2ab8d6`
- CLI: `0f91f71681b68f3860c8dffd4f5f989674a3b8a31f0854d61e59851552a5497b`

All socket fixtures ran in disposable network/PID/tmp namespaces with cleared environment, home hidden, host/checkout read-only, namespace-local writable tmp and only owned OUT writable on the host. Existing fixtures reap their children and remove scratch; the new helper kills/reaps its child on failure and destroys its socket/control streams. Timeout is only a safety guard. OUT (store, binaries, logs and disposable HOME) and the owned path marker were removed after inspection. Source/docs remain unstaged and uncommitted. No browser/proxy/deployment, natural-backpressure/load, concurrent local authority mutation or broad server parity verification was added; all broader gates remain open.

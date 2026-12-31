# One observed socket-backpressure download from 5144cee

Started clean at `5144cee11375aeb8ff3e13568360063ba0c1581c`, matching locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch/remote-freshness claim. Read the [queued-egress evidence](server-queued-egress-evidence.md), current large-read/queued-health fixtures and owner poll/write path. This is one bounded ordinary download scenario, not a load, deployment, minimum-CPU, general concurrency or availability claim. t41 independently rebuilt the observer and preview and reran the real backpressure, health, exact drain and teardown checks.

## Scope and causal gates

Only fixture/test-helper/evidence/checklist files change. The existing controlled `server-queued-health.c` readiness-masking fixture remains unchanged and distinct historical evidence; it was **not** used for this result or rerun here. No server/runtime/CLI source, hooks in production, defaults, ABI/allowlist, dependencies, pins, toolchain or host configuration changed. No staging, commit, push or goals.

Opt-in `NS_TEST_EGRESS_OBSERVER` on the existing large-read fixture reuses its private server setup, ordinary bootstrap/login/enrollment and legacy HTTP upload of the existing **9,437,292-byte opaque framing/checksum object**. This remains NOT AEAD/decryption evidence. Its tiny encrypted control is also provisioned, but not downloaded in this mode. Boundary objects, legacy download comparisons, broad Blood comparisons and missing/corrupt cases are skipped by this explicit mode; existing default and CLI modes are unchanged. Only generated disposable state is used. Credentials stay in normal transient private client/server state and in memory/private pipes, never argv, environment or logs.

The final execution asserts this order:

1. Stop the setup legacy server and release its `.sync-owner`. Start the ordinary unchanged preview with the same stored object, enrolled bearer and selected vault. One well-formed full file GET uses one owned Python loopback socket. The reader emits only the normal response prefix, then blocks on its private resume pipe, performing **no further socket reads**. No receive/send-buffer tuning, extra file clients or request repetition.
2. TypeScript validates HTTP 200, normal Content-Length/Accept-Ranges/checksum header and **every received body-prefix byte** against the generated reference. Only then does it pause the prefix stream and send observer-only `A` on child fd 4. This arms observation; it does not release or alter any server readiness.
3. After arming, a real owner `poll`/`__poll_chk` returns with the exact identified file socket requesting POLLOUT but having **zero revents**, after actual complete header and positive body sends. The observer emits `B` on fd 3. No health request is started before this explicit event. This is a real kernel nonwritable observation, not a synthetic absence of POLLOUT.
4. A separate normal `fetch GET /v1/health` returns **200** with `{ protocolVersion: 1, status: 'ok' }`, fully consumed while the first reader remains paused. Observer event `P` additionally requires a successful normal second-response header send while the file is still present in the last four-entry owner poll and actual file body bytes sent remain below Content-Length. The health writer's independent one-fd wait cannot overwrite that owner observation. The exact eventual full drain also excludes a prematurely aborted file. Client byte count stays unchanged and file EOF has not occurred.
5. Only after both health success and `P`, send `R` to the owned Python reader, which resumes normal reads through socket EOF. Require Python exit **0** and reap it. Compare the entire normal file body, **all 9,437,292 bytes**, to the source, not just a count/checksum. No extra/missing body bytes are accepted.
6. Complete a normal capabilities GET/200/body barrier, SIGTERM the preview, await close/stdio drain and exit **0**, require exact URL-only stdout and empty stderr. A post-exit connect requires **ECONNREFUSED**. Assert `.sync-owner` absent. Finally stop/reap owned children and remove/assert absence of the entire private scratch directory. No raw child streams, credentials, identifiers or object bytes are printed/saved.

No sleeps, retry loops, throughput or duration assertions. Existing production write/receive deadlines and tick are unchanged. The outer timeout is only a failure safety guard. The passive observer performs a zero-time real poll of its **separate control pipe** before the unchanged runtime poll; it never inserts that pipe into the runtime array, changes timeout/arguments/revents, masks notifications, synthesizes results, changes data, or changes socket flags/buffers. Only two one-byte event notifications are emitted. It preserves real return values and errno.

## Exact observer ABI and checks

The optional disposable LD_PRELOAD library exports only:

```c
ssize_t send(int fd, const void *buffer, size_t size, int flags);
int poll(struct pollfd *fds, nfds_t count, int timeout);
int __poll_chk(struct pollfd *fds, nfds_t count, int timeout, size_t capacity);
```

Each resolves/calls the **same real symbol** through RTLD_NEXT with unchanged arguments, observes the completed operation, and returns its exact result/errno. `send` identifies the normal Accept-Ranges response, accounts for partial header sends separately from body bytes and reads its normal Content-Length; it never writes response data. Observation targets the existing four-entry owner poll (two receives, listener, one file), not the serial health writer's one-entry wait. The checked ABI is necessary: inspection of the fresh pinned stripped ELF (`nm -D`, `objdump -d`) shows the four-entry owner call uses **`__poll_chk(..., 4, timeout, 32)`**, not the public poll PLT. No production export is added.

Final C11 shared-library compilation with `-Wall -Wextra -Werror`, fresh Blood preview entry check/build, strict scoped TypeScript and final isolated runtime all pass. Offline codehygiene on the four touched source/helper files reports no squiggles; installed 0.5.0 advertises 0.8.0, no update/install. No native/ASan/Blood regression suites, ordinary CLI build/runtime, broad large-read matrix or earlier controlled fixture were rerun; no production change requires a new result for those historical gates.

Development limits are not passing evidence: **four** isolated attempts reached the outer guard. The first three (including a Python-reader attempt) observed the normal prefix/pause but had no nonwritable event because the initial observer covered only public `poll`, missing the fortified owner ABI. Those runs do **not** prove that Bun pause drains or fails to drain kernel buffers. The fourth reached real `B` but its additional pending-health observation was incorrectly cleared by the health writer's one-fd wait. Corrected observer scoping passed, and the final version additionally arms only after verified client pause. Every attempt was single-client, namespace-local and bounded by the outer guard; failed runs were destroyed with their private PID/network/tmp namespaces, not claimed as full drains or graceful teardown. No server workaround, increased data size, extended production deadline or buffer tuning was used.

## Reproduction commands, ABI and teardown

Repository root; actual owned OUT was `/tmp/ns-egress-observed.ypy8y9`. Cached pinned offline tools only, no CPU/target overrides. Final successful commands (fixed-label output files in owned OUT; no raw child streams):

```sh
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:$PATH
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
OUT=$(mktemp -d /tmp/ns-egress-observed.XXXXXX)
chmod 700 "$OUT"; mkdir -m700 "$OUT/home"
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
(cd blood-client && nix develop --offline path:. --command bash -c '
  set -eu
  clang -std=c11 -Wall -Wextra -Werror -shared -fPIC interop/server-egress-observer.c -ldl -o "$1/observer.so"
  blood --db "$1/store" check nanosync_server_preview.main
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
' bash "$OUT") > "$OUT/build.log" 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --target ESNext --module ESNext \
  --moduleResolution Bundler --allowImportingTsExtensions --skipLibCheck --strict \
  --noUncheckedIndexedAccess --types bun --lib ESNext,DOM,DOM.Iterable,DOM.AsyncIterable \
  blood-client/interop/server-queued-health.ts blood-client/interop/server-large-read.ts \
  > "$OUT/tscheck.log" 2>&1
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME "$OUT/home" --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 120s \
  /usr/bin/env NS_TEST_EGRESS_OBSERVER="$OUT/observer.so" NS_TEST_EGRESS_PYTHON="$PYTHON" \
  "$BUN" blood-client/interop/server-large-read.ts "$OUT/server-preview" \
  > "$OUT/runtime.log" 2>&1
(cd blood-client && nix develop --offline path:. --command python3 \
  /home/firesquid/.pi/agent/skills/codehygiene interop/server-egress-observer.c \
  interop/server-paused-reader.py interop/server-queued-health.ts interop/server-large-read.ts \
  --json) > "$OUT/hygiene.json" 2> "$OUT/hygiene.stderr"
{ uname -sm; blood --version; "$BUN" --version; "$PYTHON" --version;
  file "$OUT/server-preview" "$OUT/observer.so";
  readelf -l "$OUT/server-preview" | grep interpreter;
  ldd "$OUT/server-preview"; sha256sum "$OUT/server-preview" "$OUT/observer.so";
  nm -D --defined-only "$OUT/observer.so";
} > "$OUT/abi.txt" 2>&1
objdump -d "$OUT/server-preview" | grep -B6 -A3 '__poll_chk@plt' > "$OUT/poll-abi.txt"
(cd blood-client && nix develop --offline path:. --command clang --version)
git diff --exit-code -- packages blood-client/server-storage blood-client/server-preview \
  blood-client/cli blood-client/flake.nix blood-client/flake.lock
git diff --cached --exit-code
git diff --check
# Inspect only the fixed-label fixture/build/static/ABI/hygiene outputs before removal.
rm -rf -- "$OUT"
test ! -e "$OUT"
rm -f -- /tmp/ns-egress-observed-current
```

Linux x86_64; Blood 0.0.23 (`304e45c1`, store vintage `ce5d0f30`), Clang 21.1.8, Bun 1.4.2, Python 3.14.7. Preview is stripped dynamic ELF64 PIE, GNU/Linux 3.10.0 ABI note, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Existing dependencies: llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, libunistring 1.4.2, zlib 1.3.2, glibc 2.44-25. No portable/support-floor claim. Preview SHA-256 **`1096f62a78bbd1e3030344a51663e81cbc244bc8fe953d4ad30fbf5abe2ab8d6`**, identical to prior queued-egress evidence; final observer SHA-256 **`c122df10303211ff58eeaa78aff8976ba64a0387822574cab1c2757aa603dfb5`**.

Host/checkout are read-only, home hidden, environment cleared; only owned OUT is host-writable. Runtime state is namespace-private. No public network, real data, attack/flooding scenario, privileged service or deployment was involved. Final normal teardown/lease/listener/scratch assertions pass; OUT/build store/binaries/fixed-label logs and its owned path marker were removed after inspection. Broader server parity gates all remain open: no concurrent authorization/SQLite/admin, sustained load, disk-latency, fairness, TLS/browser/proxy/service, cross-process writer exclusion or minimum CPU claim. This verifies only one paused benign download's real socket backpressure with ordinary health and exact resumed completion on this pinned ABI.

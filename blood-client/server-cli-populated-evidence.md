# Normal CLI populated-state interoperability — clean 7048e3b

**One fresh offline build and one actual fixture execution passed.** Started clean at `7048e3b153562ca007fc9e92c509a7bda86a26ac`. The coordinator independently reran the final hash-checked fixture once on the same ELF: exact output, empty stderr, no extra process, listener or scratch all matched. No rebuild or broader rerun. Owned scratch removed; local ignored `.cache/server-cli-populated-7048e3b/` retains scripts and hashes only. Synthetic populated **current-v6 handoff**, not historical releases, migration/downgrade or release certification.

## Bounded checklist

- [x] Read complete `interop/server-storage.ts`, [prior storage evidence](server-storage-rerun-evidence.md), normal CLI server helper, startup-migration helper/evidence, actual legacy lifetime and Blood owner/listener/scanner/output paths.
- [x] Only fixture opt-in `BINARY --cli-populated`: fresh CLI copied mode 0700 into `copied prefix with spaces/bin/nanosync`, outside-checkout cwd, PATH only that bin, absent legacy fallback, private HOME/XDG directories. Normal `server run`, not preview or a preliminary upgrade command.
- [x] Default preview argv/expectations unchanged. Final source comparison confirms inherited workflow/assertions byte-identical from directory creation through final cleanup, and preview startup byte-identical after removing only the opt-in guard. Legacy `runServer` bootstrap/enrollment, existing synthetic credential/catalog setup, HttpRemote publication/download, real filesystem SyncRunner, singleton/vault-prefixed layouts, transaction rollback, accepted/stale replay, restart, schema/ledger equality and legacy reopen assertions unchanged. No new negative/security/crypto scenarios or direct state injection.
- [x] Both normal CLI lifetimes: exact readiness stderr `Server listening at http://127.0.0.1:7342/\n`; HTTP 200 `/v1/health`, exact `{protocolVersion:1,status:"ok"}`; live `.sync-owner` exactly spawned PID plus `/proc/PID/stat` starttime and LF.
- [x] Existing ownership-contended second launch runs the same copied normal CLI: exit 2, empty stdout, exact stderr `{"ok":false,"code":"OPERATION_FAILED","message":"Server startup refused unsafe, busy or unavailable storage.","exitCode":2}\n`; live lease bytes unchanged, subsequent unchanged protocol assertions pass. Existing offline refusal cases use the same normal CLI and leave no lease.
- [x] Both stops: SIGTERM, exit 0, exact stdout `{"ok":true,"code":"OK","data":{"stopped":true}}\n`, stderr solely the exact readiness line; listener ECONNREFUSED and lease absent afterward. No integrity warnings observed or suppressed. No blanket/prefix warning allowlist; no warning-count timing assertion. Unexpected warnings fail this bounded check, not automatically a product finding.
- [x] Focused strict TS passed (two invocations, last against the final fixture); one pinned offline normal-CLI build; actual bwrap net/PID/tmp isolation and real socket exchange passed. Exact fixture stdout, empty stderr, no scratch, extra process or TCP listener verified independently after the child returned. Outer owned-process check passed; build store/cache/private HOME removed.
- [x] One coordinator replay passed. Historical releases, deployment/services, portability/support floor, load/power-loss and full parity remain unverified; no Server parity checkbox closes.

## Setup correction and exact observed result

The first sandbox wrapper invocation exited 1 **before preflight confirmation or fixture invocation**: its private-`/tmp` emptiness assertion omitted the intentional read-only OUT mount. Corrected the assertion to require exactly that mount. No build retry, fixture retry, product difference or expectation relaxation followed. The next wrapper invocation ran the fixture exactly once:

```text
cli-populated: private kernel loopback/PID/tmp preflight passed
cli-populated: fixture-exit=0
cli-populated: exact-stdout=1
cli-populated: discarded-stderr-lines=0
cli-populated: scratch-absent=1
cli-populated: extra-processes-absent=1
cli-populated: listeners-absent=1
cli-populated: result=passed
cli-populated: outer-runner-exit=0
```

`exact-stdout=1` compares byte-for-byte (including LF) this sequence, captured only in memory:

```text
server-storage: copied CLI exact readiness + health + live ownership passed
server-storage: copied CLI ownership-contended second launch refused + live lease unchanged
server-storage: copied CLI exact stop + listener/ownership release passed
server-storage: copied CLI exact readiness + health + live ownership passed
server-storage: copied CLI exact stop + listener/ownership release passed
server-storage: legacy HttpRemote + SyncRunner + both disk layouts + crypto + transactional rollback + accepted/stale restart replay + negative safeguards passed
```

The inherited banner precedes final cleanup; the separate observer gates above establish cleanup, not the banner. No raw child diagnostics, credentials, state or logs retained. Failure reporting only permits a full anchored frame for this exact fixture path with validated row/column bounds, emitting `server-storage.ts:ROW:COL` or `unknown`; never raw assertion text/stack. The actual report's synthetic selfcheck passed before runtime; afterward an actual synthetic subprocess exit-7/private-sentinel case also passed through that same report, without leaking the sentinel. No runtime failure coordinate was observed.

## Exact commands and ABI

Repository root unless noted. OUT was fresh mode 0700. Toolchain/pins/defaults unchanged: Blood `0.0.23 (#304e45c1, store vintage #ce5d0f30)`, Bun `1.4.2`, Clang `21.1.8`; GitHub nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, quickjs `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No CPU/target override or dependency install.

```sh
OUT=/tmp/ns-cli-populated.3y7PoQ
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
# Before the sole build, created OUT/build-home, cache, config, data, state:
mkdir -p "$OUT/cache/blood/v1"
cp -a /home/firesquid/.cache/blood/v1/pkgs "$OUT/cache/blood/v1/pkgs"
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command /usr/bin/bwrap \
  --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --chdir "$PWD" bash -ec '
    export HOME="$1/build-home" XDG_CACHE_HOME="$1/cache" XDG_CONFIG_HOME="$1/config" XDG_DATA_HOME="$1/data" XDG_STATE_HOME="$1/state"
    export BLOOD_PKG_CACHE="$1/cache/blood/v1/pkgs" BLOOD_CACHE_DIR="$1/cache" TMPDIR=/tmp
    blood --version | grep -q "0.0.23"
    clang --version | grep -q "21.1.8"
    blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"
  ' bash "$OUT") >/dev/null 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-storage.ts
"$PYTHON" "$OUT/verify.py" --selftest
bash "$OUT/run.sh" 2>/dev/null
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/server-storage.ts "$OUT/verify.py" --json
git diff --check
git diff --exit-code -- packages blood-client/cli blood-client/server-storage blood-client/flake.nix blood-client/flake.lock package.json bun.lock
```

Actual fixture argv: `"$BUN" /home/firesquid/worktrees/nanosync/parity-cli/blood-client/interop/server-storage.ts "$OUT/nanosync" --cli-populated`.

Normal child argv: `COPIED_CLI server run --server-dir SYNTHETIC_ROOT --host 127.0.0.1 --port 7342 --non-interactive --json`.

Retained `run.sh` executes `/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session --ro-bind / / --tmpfs /home --ro-bind "$ROOT" "$ROOT" --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev --clearenv --setenv HOME /tmp/home --setenv TMPDIR /tmp --setenv PATH /usr/bin:/bin --chdir "$ROOT" /usr/bin/timeout --signal=TERM --kill-after=10s 180s "$PYTHON" "$OUT/verify.py" --runtime "$OUT/nanosync" HOST_NET_NS HOST_PID_NS`. Host IDs are captured via `readlink /proc/self/ns/{net,pid}`. Python checks distinct identities, loopback-only interfaces and `/proc/net/dev`, private tmp mount contents, bind/listen/connect/accept and two-way bytes. Timeout is only a safety bound, not a correctness deadline.

`uname -sm`, `file`, `readelf -l`, `ldd`, `sha256sum`: Linux x86_64; stripped ELF64 dynamic PIE, GNU/Linux 3.10.0 note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Direct ABI closure: glibc 2.44-25, llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, curl 8.22.0, libunistring 1.4.2, zlib 1.3.2. Existing transitive curl closure: nghttp3 1.17.0, ngtcp2 1.23.0, nghttp2 1.70.0, libidn2 2.3.8, libssh2 1.11.1, libpsl 0.21.5, krb5 1.22.2, zstd 1.5.7, brotli 1.2.0, keyutils 1.6.3. No native ABI/signature/FFI edits; no portable ELF claim.

Scoped offline codehygiene 0.5.0 ran: flags exact long fixture literals, existing naming/duplication, and dense socket-preflight layout. No clean-hygiene claim or broad refactor; 0.8.0 notice only, nothing updated.

## Minimal t41 one-replay handoff

Retained **`/tmp/ns-cli-populated.3y7PoQ`** (0700) contains only `nanosync`, `run.sh`, `verify.py`, `sha256.txt`. No state/logs/build store/cache. Runner hash/HEAD/unchanged-production preflight was added after the successful runtime and verified separately without a second fixture execution. It fails closed if the manifest is missing. From this checkout:

```sh
bash /tmp/ns-cli-populated.3y7PoQ/run.sh 2>/dev/null
# After t41's one independent verification, remove only this owned inactive OUT:
rm -rf -- /tmp/ns-cli-populated.3y7PoQ
```

SHA-256:

- ELF: `ab1d48a377b7437299361415d270967963f9e3acb2cb8335785655c6192c93c4`
- Fixture: `4ebdd5afe3c4c44cbeced069bf39d96fab5e9bd82eab845599385443cd87fc3e`
- `run.sh`: `1e8d54f63fcb198791a9f7dc9f549a69cfa4b0fefcc2c7cadd07e9747a6ea10e`
- `verify.py`: `b6e05d2568ff9c79832882e552727f66e8215dc5f23df5c18378da8b7f10d2de`

No agents, goals, broad/default replay, production/dependency/default edits, host/mobile/release changes, commits or push. No behavior difference found within this bounded fixture. Independent replay remains pending.

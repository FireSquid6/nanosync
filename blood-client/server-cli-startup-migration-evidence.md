# Automatic ordinary CLI startup migration — base 1269776

**Focused pass after one fixture-only expectation correction, confirmed by one independent coordinator replay.** The retained hash-checked runner exited 0 with empty outer stderr and its exact fixture output and teardown gates passed. A coordinator-side output filter initially selected uppercase labels even though this runner emits lowercase text; that reporting filter exited 1 after the successful runner, and no runtime retry was needed. Started clean at `1269776`. No agents/goals, dependency/pin/crypto/production changes, real state, mobile, signing, deployment, commits or push.

## Checkpoint / limits

- [x] Only `interop/server-auth.ts`'s existing populated synthetic v4 `migrationSequence()` seed is reused. No historical release provenance claimed. Default full-auth and `--migration-only` preview paths retain their original upgrade/start order and expectations.
- [x] New opt-in `bun blood-client/interop/server-auth.ts BINARY --cli-startup-migration-only`. Copies ordinary CLI to `copied prefix with spaces/bin/nanosync` (0700), uses an outside-checkout cwd, PATH containing only that bin, absent legacy fallback, disposable HOME/XDG directories. No preliminary `--disposable-upgrade` or preview startup in this mode.
- [x] After seed DB close, raw `bun:sqlite` `Database(..., { readonly: true })` queries `SELECT * FROM metadata_migrations ORDER BY version`: exactly 1–4 and byte/value-identical old ledger. No normal metadata wrapper can perform this pre-start query.
- [x] Exact normal CLI JSON readiness diagnostic, HTTP 200 `/v1/health` with exact `{protocolVersion:1,status:'ok'}`, live `.sync-owner` equal to spawned PID and `/proc/PID/stat` starttime. Immediately afterward raw readonly query proves exactly 1–6, exact original four full rows including timestamps, and all six expected version/name/checksum triples, **before any migration-capable metadata helper opens the state**.
- [x] Existing administrator digest unchanged; original token authorized; catalog-backed original genesis manifest downloaded/decrypted by unchanged `HttpRemote`; ordinary password login upgrades verifier to 65536 KiB / 3 iterations / parallelism 1, 16-byte salt / 32-byte hash, original timestamp + 1. Password session still cannot read head before enrollment.
- [x] SIGTERM exit 0; exact stdout `{"ok":true,"code":"OK","data":{"stopped":true}}\n`; exact stderr solely `Server listening at http://127.0.0.1:7341/\n`; listener refused before launch and after stop; lease absent after stop. Current legacy runtime reopens v6, accepts password and original token/head; canonical genesis envelope preserved. Namespace observer verifies no fixture scratch or surviving processes/listener.
- [x] Formatter tests pass; focused strict TS run **once** (before the subsequent assertion-only bootstrap-proof correction); final focused runtime passes after that correction. No scoped library suppression was necessary: final exact fixture stderr is empty. No raw secrets/child logs retained or printed.
- [ ] Historical releases, real downtime/rollback, full audit preservation, broader default auth matrix, platform/service/TLS/availability/support-floor certification: not tested; no parity gate closes.

## First failures, without raw diagnostics

Two build-wrapper attempts returned 1 before producing a compiler store/ELF. The first private HOME had no copied package cache; the next copied it without explicit compiler cache variables. Setting `BLOOD_PKG_CACHE`, `BLOOD_CACHE_DIR` and private `TMPDIR` produced the fresh successful offline build. Raw build diagnostics were suppressed; no stronger attribution is claimed. No runtime ran during these setup attempts, and no product source changed.

The first focused runtime stopped at:

```text
server-auth: failed phase=typescript-reopen source=server-auth.ts:507:3
cli-startup-migration: fixture failed status=1
```

That was the inherited preview assertion that `bootstrap.hex` does not exist. Ordinary CLI intentionally sets `upgrade: true` (`cli/server.blood:76`); `server-storage/server.blood:107–114` provisions an absent proof. Corrected only the fixture expectation to compare existence with the opt-in mode boolean; preview modes still require absence. No proof is deleted, product behavior changed, or error suppressed. One focused rerun on the identical ELF passed; no broader auth/default run or rebuild. Safe source formatter preserved the first workflow failure and printed no raw assertion/stack.

Final exact allowlisted runtime output:

```text
cli-startup-migration: private loopback/PID/tmp preflight passed
server-auth: raw readonly populated v4 before first live startup passed
server-auth: copied CLI exact readiness + health passed
server-auth: raw readonly startup ledger 1-6 + exact old prefix passed
server-auth: copied CLI exact stop + listener/ownership release passed
server-auth: CLI startup-only synthetic populated v4-to-v6 + digest/manifest + Argon2 upgrade + TypeScript handoff passed
cli-startup-migration: scratch/process/listener cleanup passed
```

## Exact commands / ABI

Cached Blood **0.0.23** (`304e45c1`, store vintage `ce5d0f30`), Bun **1.4.2**, Clang **21.1.8**, existing flake/lock unchanged. No CPU/target override. Successful build (from repository root, with private OUT shown below):

```sh
OUT=/tmp/ns-cli-startup-migration.rgx70z
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
# Owned 0700 OUT and build-home/cache/config/data/state were created first.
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
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
"$BUN" test blood-client/interop/server-auth-failure.test.ts >/dev/null 2>&1
"$BUN" node_modules/typescript/bin/tsc --noEmit --strict --noUncheckedIndexedAccess --skipLibCheck --target ESNext --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types bun blood-client/interop/server-auth.ts
bash "$OUT/run.sh"
/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3 /home/firesquid/.pi/agent/skills/codehygiene blood-client/interop/server-auth.ts --json
git diff --check
git diff --exit-code -- packages blood-client/cli blood-client/server-storage blood-client/flake.nix blood-client/flake.lock package.json bun.lock
```

Normal child argv: `nanosync server run --server-dir <private synthetic v4 root> --host 127.0.0.1 --port 7341 --non-interactive --json`. Runner uses `/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session`, readonly host/checkout/OUT, hidden host home, private `/tmp`, new proc/dev, cleared environment and private HOME/TMPDIR. Python verifies distinct network/PID namespace IDs, loopback-only interfaces and actual bind/connect/accept exchange, then captures fixture streams in memory and accepts only exact success output or full safe formatter failure. Outer 180s timeout / 10s kill grace is a safety guard, not a timing assertion.

ABI inspected with `uname -sm`, `file`, `readelf -l`, `ldd`, `sha256sum`: Linux x86_64, stripped ELF64 dynamic PIE, GNU/Linux 3.10.0 note; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`. Direct closure includes glibc 2.44-25, llhttp 9.4.3, OpenSSL 3.5.8, SQLite 3.53.3, curl 8.22.0, libunistring 1.4.2, zlib 1.3.2, plus curl's existing HTTP/SSH/Kerberos/compression closure. No native ABI/signature/allowlist changes or portable/support-floor claim.

Offline codehygiene 0.5.0 ran; it flags dense/existing fixture layout and import naming, not a clean gate. No broad formatting/refactor was done. It advertises 0.8.0; nothing installed/updated.

## Minimal t41 one-replay handoff

Retained mode-0700 **`/tmp/ns-cli-startup-migration.rgx70z`** contains only `nanosync`, `run.sh`, `verify.py`, `sha256.txt`. Build store/cache/private build HOME and build script removed. No runtime logs, synthetic state or secrets retained, no owned worker remains. From this checkout (no rebuild):

```sh
bash /tmp/ns-cli-startup-migration.rgx70z/run.sh
# After t41's one independent verification, remove only this owned inactive OUT:
rm -rf -- /tmp/ns-cli-startup-migration.rgx70z
```

The replay runner first verifies ELF/fixture/formatter/test/flake/script hashes. Runtime/memory-only safe-output checks are unchanged from the successful run; the digest preflight was added afterward and checked without another runtime invocation. SHA-256:

- ELF: `ab5c6b4c06a1c1c9429cb21492cb137c3d03881b8d324ea5e6369d59f8991ab5`
- Final fixture: `31c922e040cc4edbc98e9de6fcd46e3dfa92c9e539583b01a4629e71c7b73a51`
- `run.sh`: `482a65e12b175644c613fde893d3bcc0f9f8cd93f3ff8d1ee1b7f8cc143c1402`
- `verify.py`: `af9cf9aef6159c28e18f6d84634f05709801b0e2f9918ab1d0d0d00e4af2f1ec`

Implementing-agent evidence only. t41 integration and independent replay remain pending.

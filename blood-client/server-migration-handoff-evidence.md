# Bounded SERVER migration/handoff rerun at f24ce67 — first result failed

Base: clean `f24ce678eb835ae6acead620d1479ea800790aed`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` succeeded. No fetch or remote-freshness claim. Read the [preview README](server-preview/README.md#disposable-interoperability-and-checks), entire unchanged [auth fixture](interop/server-auth.ts), including its populated v4 migration and legacy-v6 reopen, and exact [schema check](interop/server-schema.ts). Existing workspace dependencies only. **t41 reviewed the runner and scoped diff; no independent runtime retry.**

## First and only result

- Fresh pinned offline preview build: passed.
- Linux ELF64 PIE / pinned interpreter and linked OpenSSL, SQLite, llhttp checks: passed.
- Private network/PID namespace identity, actual socket interface enumeration, fresh `/proc/net/dev`, and real loopback bind/connect/accept/send/receive: passed. No loopback manipulation or inherited `/sys` inference.
- Exact `server-schema.ts --check`: exit 0, empty stdout/stderr; passed. This mode compares the generated in-memory schema against the checked-in source without writing it.
- **One unchanged `server-auth.ts` invocation: exit 1. Stopped immediately.** No retry, expectation rewrite, test modification or subsequent functional test. No fixture success label was emitted. The failing internal assertion/stage is deliberately unknown: raw stdout/stderr were captured only in memory, never displayed, inspected or saved. Do not infer that enrollment, migration, password upgrade or runtime handoff passed from source coverage alone.

Fixed reported failure: `server-migration: server-auth failed status=1`, followed by outer stage `server-migration: namespace-schema-auth failed status=1`. Earlier passed preflight/build/schema labels are not an auth-fixture success.

## Classification and assertion boundary

The existing migration section **constructs a populated synthetic previous-schema fixture**, using `METADATA_MIGRATIONS.slice(0, 4)` and the test-only migration opener. It inserts synthetic bootstrap/account/device material, a real encrypted genesis manifest object and catalog entry, an active administrator credential digest and a genuine lower-cost Argon2id verifier. It requests explicit preview v4→v6 upgrade, including the v5 table rebuild. Source assertions compare prior ledger rows and administrator digest, authorize the original token, decrypt the manifest, upgrade verifier parameters/timestamp, and preserve canonical revision-envelope text. Finally, the current TypeScript runtime opens the upgraded **version-6** state and checks password login and the original token/head. The earlier fixture sections use normal baseline bootstrap/enrollment clients against the preview, lost-reply resume, local owner operations and recovery unlock.

This is **not** a captured real-release deployment, historic released executable, installed upgrade, schema downgrade or supported rollback rehearsal. The TypeScript reopen uses this checkout's current implementation on v6, not a v6→v4 downgrade. These are intended existing assertions, **not successful results of this run**. No full database/objects/registrations comparison, audit-retention assertion, audit completeness, real-release migration or downgrade claim. Broader [Server](FULL-PARITY-CHECKLIST.md#server) and [Release and cutover](FULL-PARITY-CHECKLIST.md#release-and-cutover) gates remain open.

## Exact execution and tools

Repository-root commands below are the executed runner; temporary OUT is deliberately unnamed here. All build/native output goes to `/dev/null`; fixture output stays in transient Python memory. Only fixed labels/statuses leave the runner. No raw failure diagnostics or retained logs/state. The outer 180-second timeout is a failure guard, not a performance assertion; the observed auth exit was 1, not timeout 124.

Cached tools: Blood 0.0.23 (explicit Nix store binary), Bun 1.4.2 (also asserted by the unchanged fixture), Python 3.14.7 environment, Clang 21.1.8 checked in the pinned shell. [Flake](flake.nix) / [lock](flake.lock) remain unchanged: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS-NG `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No CPU/target override. Checked host ABI is Linux x86_64, ELF64 dynamic PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; linked OpenSSL 3.5.8, SQLite 3.53.3 and llhttp 9.4.3. No portable/support-floor claim.

Preflight (all raw output suppressed; success was reported with a fixed label):

```sh
{
  test -z "$(git status --porcelain)"
  test "$(git rev-parse HEAD)" = f24ce678eb835ae6acead620d1479ea800790aed
  test "$(git rev-parse origin/blood-rewrite)" = "$(git rev-parse HEAD)"
  git merge --ff-only origin/blood-rewrite
  test -x /usr/bin/bwrap
  test -x /usr/bin/timeout
  test -x /nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood
  test -x /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
  test -x /nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
} >/dev/null 2>&1
```

Bounded runner:

```sh
(
set -eu
stage=setup
OUT=''
cleanup() {
  rc=$?
  trap - EXIT
  if [ -n "$OUT" ]; then
    if ! rm -rf -- "$OUT" >/dev/null 2>&1 || [ -e "$OUT" ]; then printf '%s\n' 'server-migration: teardown failed status=1'; exit 1; fi
  fi
  if [ "$rc" != 0 ]; then printf 'server-migration: %s failed status=%s\n' "$stage" "$rc"; else printf '%s\n' 'server-migration: teardown passed'; fi
  exit "$rc"
}
trap cleanup EXIT
umask 077
OUT=$(mktemp -d /tmp/ns-server-migration.XXXXXX 2>/dev/null)
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
stage=build
(cd blood-client && nix develop --offline --no-write-lock-file path:. --command bash -ec '
  blood --version | grep -q "0.0.23"
  clang --version | grep -q "21.1.8"
  blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
' bash "$OUT") >/dev/null 2>&1
printf '%s\n' 'server-migration: fresh pinned offline preview build passed'
stage=abi
{
  test "$(uname -sm)" = 'Linux x86_64'
  readelf -h "$OUT/server-preview" | grep -q 'ELF64'
  readelf -h "$OUT/server-preview" | grep -q 'DYN (Position-Independent Executable file)'
  readelf -l "$OUT/server-preview" | grep -q '/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2'
  ldd "$OUT/server-preview" | grep -q 'openssl-3.5.8'
  ldd "$OUT/server-preview" | grep -q 'sqlite-3.53.3'
  ldd "$OUT/server-preview" | grep -q 'llhttp-9.4.3'
} >/dev/null 2>&1
printf '%s\n' 'server-migration: pinned Linux ELF64 PIE ABI passed'
stage=namespace-schema-auth
NET_NS=$(readlink /proc/self/ns/net)
PID_NS=$(readlink /proc/self/ns/pid)
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
  "$PYTHON" - "$BUN" "$OUT/server-preview" "$NET_NS" "$PID_NS" <<'PY'
import glob, os, socket, subprocess, sys
stage = 'namespace'
try:
    bun, binary, host_net, host_pid = sys.argv[1:]
    os.mkdir('/tmp/home', 0o700)
    assert os.readlink('/proc/self/ns/net') != host_net
    assert os.readlink('/proc/self/ns/pid') != host_pid
    assert [name for _, name in socket.if_nameindex()] == ['lo']
    with open('/proc/net/dev') as source:
        assert [line.split(':')[0].strip() for line in source if ':' in line] == ['lo']
    with socket.socket() as listener:
        listener.bind(('127.0.0.1', 0))
        listener.listen(1)
        with socket.create_connection(listener.getsockname()) as client:
            with listener.accept()[0] as accepted:
                client.sendall(b'check')
                assert accepted.recv(5) == b'check'
    print('server-migration: private kernel socket/proc namespace preflight passed', flush=True)
    stage = 'schema'
    result = subprocess.run([bun, 'blood-client/interop/server-schema.ts', '--check'], capture_output=True)
    assert result.returncode == 0 and result.stdout == b'' and result.stderr == b''
    print('server-schema: --check passed', flush=True)
    stage = 'server-auth'
    before = set(glob.glob('/proc/[0-9]*'))
    result = subprocess.run([bun, 'blood-client/interop/server-auth.ts', binary], capture_output=True)
    expected = ('server-auth: fresh bootstrap + owner setup, real registration lost-reply resume, '
        'approval/denial, recovery unlock, owner-only creation/replay, access denial/revocation/deletion, '
        'persistent lockout, populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed\n').encode()
    if result.returncode != 0:
        print(f'server-migration: server-auth failed status={result.returncode}', flush=True)
        sys.exit(1)
    assert result.stdout == expected and result.stderr == b''
    assert not glob.glob('/tmp/nanosync-server-auth-*')
    assert set(glob.glob('/proc/[0-9]*')) <= before
    print(expected.decode(), end='', flush=True)
except Exception:
    print(f'server-migration: {stage} failed status=1', flush=True)
    sys.exit(1)
PY
stage=source-unchanged
{
  git diff --exit-code
  git diff --cached --exit-code
  test -z "$(git status --porcelain)"
  test "$(git rev-parse HEAD)" = f24ce678eb835ae6acead620d1479ea800790aed
} >/dev/null 2>&1
printf '%s\n' 'server-migration: unchanged source and empty index passed'
) 2>/dev/null
```

The post-success stdout/scratch/process/source assertions shown above were **not reached** after exit 1. They are not reported as passed. The outer EXIT trap did execute, removed the owned build/store directory and checked its absence before reporting the failed stage; otherwise it would have emitted `teardown failed`. Private tmp/HOME and any remaining namespace processes disappear on bwrap teardown. The fixture has its existing `finally` cleanup, but successful fixture-level stop/reap/lease/listener assertions cannot be inferred from this failed run. No assertion of successful live-listener refusal, whole-process cleanup inside the fixture, or preserved audit state follows.

## Focused handoff checklist

- [x] Clean exact base and local ff-only preflight; no fetch.
- [x] Fresh offline pinned preview build, ABI checks, kernel socket/proc isolation check.
- [x] Exact no-write schema source check.
- [x] One unchanged ordinary functional auth fixture invocation; first exit 1 preserved; no retry or diagnostic disclosure.
- [x] Owned build/store removal and private namespace teardown; no raw logs, credentials, deployment state or screenshots retained.
- [ ] Successful populated migration + legacy-v6 runtime handoff result: **not established**.
- [x] t41 reviewed the runner and documentation-only diff; no retry after the first failure.
- [ ] Real release/deployment migration, downgrade, complete audit/state retention, supported release/ABI, service/TLS/browser/load/power-loss coverage: not exercised.

Documentation only: no product/test/schema/config changes, installs/dependency or pin updates, defaults, host service/settings, mobile/public networking, agents, staging, commit, push or goals. No subsequent functional tests were run after the first failure.

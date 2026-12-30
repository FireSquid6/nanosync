# Bounded SERVER migration-only fixture at ff2aaa6

Base: clean `ff2aaa6a994964f7c582085a3bc00edfb94e27ad`, equal to locally recorded `origin/blood-rewrite`; `git merge --ff-only origin/blood-rewrite` reported already up to date. No fetch or remote-freshness claim. Read the entire auth fixture, migration/handoff and auth diagnosis evidence, preview instructions and Server checklist.

## Scope and pre-runtime checks

The existing populated synthetic v4→v6 block is extracted into `migrationSequence()`. Default execution still runs the complete preceding auth sequence and that same function, in the original order. Opt-in: `bun blood-client/interop/server-auth.ts BLOOD_SERVER_PREVIEW --migration-only`. No assertion, seed material, migration provenance, runtime, schema, auth source, dependency, pin or default changed. A byte comparison against HEAD of the extracted migration block, excluding inserted phase assignments, passed.

`server-auth-failure.test.ts` exercises the **actual** `formatAuthFailure()` used by the fixture, before any preview runtime launch. Synthetic tests passed using pinned Bun 1.4.2 (`bun test blood-client/interop/server-auth-failure.test.ts`, output captured only in memory). They cover first matching fixture frame, bare and named frames, malformed/unrelated/out-of-range coordinates, trailing injected text, messages and non-Error input. Formatter output contains only a fixed phase and validated `server-auth.ts` numeric coordinate (or `unknown`), never raw messages/stack/stderr. Phase identifies the active workflow; source identifies the first validated fixture frame, which may be a shared helper rather than the product cause. First workflow failure is preserved even if cleanup also fails. Success prints only after cleanup.

Scope reaches the existing auth fixture, its narrow formatter/test, preview fixture instructions, this evidence and Server checklist. No broad harness, agents, staging, commit, push, goals, screenshots, public networking or real deployment state. t41 independently verifies; no independent result is claimed here.

## Exact bounded command

Executed from repository root after the synthetic formatter test. All build/ABI output is suppressed. Child fixture output is memory-only; exact success streams are checked, and failure output is accepted only as the full fixed safe formatter line. Each invocation stops at its first assertion/failure, with no retries. A later default invocation is separate verification, not continuation of a failed migration run. The script stops altogether on a failed invocation for classification.

```sh
(
set -eu
stage=setup
OUT=''
cleanup() {
  rc=$?
  trap - EXIT
  if [ -n "$OUT" ]; then
    if ! rm -rf -- "$OUT" >/dev/null 2>&1 || [ -e "$OUT" ]; then
      printf '%s\n' 'server-migration-only: teardown failed'; exit 1
    fi
  fi
  printf '%s\n' 'server-migration-only: owned build/store removed'
  if [ "$rc" != 0 ]; then printf 'server-migration-only: %s failed status=%s\n' "$stage" "$rc"; fi
  exit "$rc"
}
trap cleanup EXIT
umask 077
OUT=$(mktemp -d /tmp/ns-server-migration-only.XXXXXX 2>/dev/null)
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
printf '%s\n' 'server-migration-only: fresh pinned offline preview build passed'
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
printf '%s\n' 'server-migration-only: pinned Linux ELF64 PIE ABI passed'
NET_NS=$(readlink /proc/self/ns/net)
PID_NS=$(readlink /proc/self/ns/pid)
for mode in migration-only default; do
  stage=$mode
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
    --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
    "$PYTHON" - "$BUN" "$OUT/server-preview" "$NET_NS" "$PID_NS" "$mode" <<'PY'
import glob, os, re, socket, subprocess, sys
stage = 'namespace'
try:
    bun, binary, host_net, host_pid, mode = sys.argv[1:]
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
    print(f'server-migration-only: {mode} private kernel loopback/PID/tmp preflight passed', flush=True)
    stage = 'schema'
    result = subprocess.run([bun, 'blood-client/interop/server-schema.ts', '--check'], capture_output=True)
    assert result.returncode == 0 and result.stdout == b'' and result.stderr == b''
    print(f'server-migration-only: {mode} schema --check passed', flush=True)
    stage = mode
    before = set(glob.glob('/proc/[0-9]*'))
    argv = [bun, 'blood-client/interop/server-auth.ts', binary]
    if mode == 'migration-only':
        argv.append('--migration-only')
    result = subprocess.run(argv, capture_output=True)
    if result.returncode != 0:
        safe = re.fullmatch(rb'server-auth: failed phase=(?:setup|fresh-bootstrap|enrollment-owner|denial-recovery|fresh-owner-lockout|migration-seed|migration-upgrade|migration-preservation|migration-auth|migration-verifier|typescript-reopen|migration-envelope|cleanup) source=(?:unknown|server-auth\.ts:[0-9]{1,4}:[0-9]{1,4})\n', result.stderr)
        if safe:
            print(safe.group().decode(), end='', flush=True)
        print(f'server-migration-only: {mode} failed status={result.returncode}', flush=True)
        sys.exit(1)
    expected = ('server-auth: migration-only populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed\n'
        if mode == 'migration-only' else
        'server-auth: fresh bootstrap + owner setup, real registration lost-reply resume, '
        'approval/denial, recovery unlock, owner-only creation/replay, access denial/revocation/deletion, '
        'persistent lockout, populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed\n').encode()
    assert result.stdout == expected and result.stderr == b''
    assert not glob.glob('/tmp/nanosync-server-auth-*')
    assert set(glob.glob('/proc/[0-9]*')) <= before
    print(expected.decode(), end='', flush=True)
    print(f'server-migration-only: {mode} exact streams, scratch absence and no remaining child processes passed', flush=True)
except Exception:
    print(f'server-migration-only: {stage} failed', flush=True)
    sys.exit(1)
PY
  printf 'server-migration-only: %s private namespace teardown passed\n' "$mode"
done
) 2>/dev/null
```

## Results and limits

Exact allowlisted output from the single runner invocation (exit 1):

```text
server-migration-only: fresh pinned offline preview build passed
server-migration-only: pinned Linux ELF64 PIE ABI passed
server-migration-only: migration-only private kernel loopback/PID/tmp preflight passed
server-migration-only: migration-only schema --check passed
server-auth: migration-only populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed
server-migration-only: migration-only exact streams, scratch absence and no remaining child processes passed
server-migration-only: migration-only private namespace teardown passed
server-migration-only: default private kernel loopback/PID/tmp preflight passed
server-migration-only: default schema --check passed
server-migration-only: default failed
server-migration-only: owned build/store removed
server-migration-only: default failed status=1
server-migration-only: bounded runner exit=1
```

**Migration-only passed**: exact stdout shown above, empty stderr, scratch absence and no extra `/proc` child entries. **Separate default smoke unresolved**: Python's generic exception branch fired in the `default` invocation/post-validation region. No child-failure-status label or safe formatter line was emitted. The wrapper did not assign distinct stages to subprocess launch, exact-stream comparison, scratch check and process check, so it cannot attribute which failed. This is an outer verification failure, **not an established fixture assertion failure or apparent product bug**. No default-success claim, captured exit scalar, failure coordinate or cleanup-assertion success is inferred. No rerun, retry, runtime fix or weakened assertion followed. Raw child output was not displayed, inspected or retained and is unavailable; no recovery attempt was made.

The default namespace had exited before the outer EXIT trap ran. The trap removed the owned fresh build/store and checked absence. Private `/tmp`, HOME and any remaining PID/network-namespace processes disappeared with bwrap teardown on both invocations. Default fixture-level cleanup assertions did not report success; no independent listener/lease audit is claimed. No raw logs, credentials, DB/objects, screenshots or real deployment state were retained.

Checked ABI: Linux x86_64 ELF64 dynamic PIE; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; linked OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3. Cached Blood 0.0.23, Clang 21.1.8, Bun 1.4.2, Python 3.14.7 environment. Same unchanged flake/lock: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS-NG `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No target/CPU override or supported ABI claim.

Later **static-only separate verification** compared the executed default wrapper expectation against the original HEAD banner and found them equal. This rules out a literal banner mismatch in the wrapper source, not unexpected runtime output or a cleanup-check failure. It does not rescue the default smoke or explain historical failures. Code hygiene prompted only wrapping the formatter regex declaration, with no behavior change; the synthetic formatter test was repeated separately after that formatting-only edit. No later functional runtime test was run. `git diff --check` and empty-index checks passed. The scoped codehygiene early-preview check passed the test file but retained one dense-line warning on the anchored regex literal; kept intact for auditability rather than fragmenting it to satisfy a heuristic. It reported 0.8.0 available (installed 0.5.0); no update/install was performed.

Checklist:
- [x] Clean local ff-only ff2aaa6 preflight; scope callers/docs/checklist inspected.
- [x] Same migration assertions/provenance, default ordering and default success banner preserved by static comparison.
- [x] Actual formatter synthetic test before runtime; fixed phases separated from numeric fixture coordinates.
- [x] One fresh offline pinned preview build and ABI checks; one opt-in and one separate default invocation, no retry.
- [x] Opt-in exact success streams and scratch/child checks; kernel namespace/socket preflight and schema no-write check for both.
- [x] Owned build/store absence and private namespace teardown; no retained raw output/state.
- [ ] Default smoke exact-stream/cleanup verification: unresolved outer exception, no attribution.
- [x] t41 independently rebuilt and ran both modes; see addendum below.
- [ ] Real downtime/downgrade/release/audit completeness: not exercised.

This is synthetic previous-schema upgrade and current TypeScript **v6 reopen**, not a real-release deployment/installed upgrade, measured downtime, schema downgrade, supported rollback, complete DB/object/registration/audit comparison or audit-retention/completeness proof. No broader parity or release gate closes. Historical exit-1 results remain unexplained even if this bounded run passes. No runtime code changed.

## Independent coordinator verification

Using the same pinned Blood/Bun binaries and standard private bwrap loopback/PID/temp namespace, t41 built the preview anew, ran the actual formatter test, and ran each mode once. A separate wrapper reported child status, exact expected stdout, whether stderr was empty, scratch absence and surviving children as separate checks. It kept raw streams in memory and discarded them.

| Mode | Child exit | Exact success stdout | Empty stderr | Scratch and children absent |
| --- | --- | --- | --- | --- |
| `--migration-only` | 0 | yes | yes | yes |
| Default full sequence | 0 | yes | **no** | yes |

The migration-only result was independently reproduced. The default completed its assertions and its expected success banner, but an unexplained stderr difference failed the coordinator wrapper's exact-stream rule. No inference is made about the earlier failed wrapper or exit-1 runs from the discarded stderr. No further rerun or expectation change; the namespace and independent build store were removed.

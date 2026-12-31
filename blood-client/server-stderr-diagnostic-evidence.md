# One bounded default SERVER stderr diagnostic at f046da1

Base: clean `f046da19d6db9ae09531e49f076ab31a904d74e4`, equal to locally recorded `origin/blood-rewrite`. Local `git merge --ff-only origin/blood-rewrite` reported already up to date; no fetch or remote-freshness claim. Read migration-only evidence including coordinator default exit 0/exact banner/nonempty stderr, the entire unchanged `interop/server-auth.ts`, actual `formatAuthFailure` implementation/tests, preview instructions, Server checklist, and candidate legacy/client/server logging definitions. No arbitrary diagnostic data inspection.

## Scope and classification policy

Only this evidence and the Server checklist change. Runtime, fixture, expectations, schema, defaults, dependencies and pins remain unchanged. No added agents, staging, commit, push or goals. t41 independently verifies; no result is claimed on its behalf.

Static candidate paths at this pinned revision:

- `packages/cli/src/vault-client.ts:126-127`: enrollment emits an approval instruction and verification code with variable values; these are **not** safe fixed public warnings and are not allowlisted or reconstructed.
- `vault-client.ts:139-183`: retry/pending/approved/terminal enrollment messages use `output().info`; some are fixed text, others contain variable values. None is promoted to an allowed benign warning merely because execution succeeds.
- `packages/cli/src/output.ts:32-35,107-109`: direct library callers use `CliOutput(true)`, whose `info` calls `console.error`; hence default fixture client calls have a static stderr-producing route. This is a candidate explanation, not attribution of discarded lines.
- `packages/cli/src/server.ts:100-105,122-125`: integrity/deletion-cleanup warnings indicate investigation/retry conditions, not benign successes. `packages/server-core/src/config.ts:26-36` has a fixed nonloopback transport warning, but this fixture uses loopback and cannot qualify for that condition.
- `interop/server-auth.ts:427-449`: unchanged default success is printed after cleanup; errors use the actual fixed phase/validated-coordinate formatter. A coordinate identifies a fixture seam, not necessarily a product cause.

No inspected documentation establishes an exact benign warning valid for this loopback run. Therefore the benign allowlist is deliberately **empty**. No prefix/substring/value stripping, UUID/credential pattern matching, normalization, dynamic message classification, arbitrary stack extraction or raw stream output is allowed. Unrecognized stderr is discarded, reporting **line count only**. A nonzero child exit may emit only fully anchored existing failure lines with a fixed phase and a source coordinate validated against the pinned fixture (or `unknown`). Success with any unknown content remains unresolved; it is not an empty-stderr pass or a product-error finding.

## Before-runtime checks

Pinned tools/clean ff-only preflight passed. The **actual scratch wrapper below** was written before runtime, then invoked with `--selftest`; the identical file is used with `--runtime` (no string-replacement generator). Synthetic tests exercise the real classifier and report function: empty stderr, valid failure, forbidden failure attribution on exit 0, missing LF, appended/injected text, invalid phase, zero/out-of-range coordinates, binary/private-like content, fixed enrollment info and product warning rejection, and independent exit/stdout/stderr/scratch/process failures. Captured synthetic report output is checked not to contain the synthetic secret. Selftest passed.

`/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun test blood-client/interop/server-auth-failure.test.ts` passed before runtime; output discarded, not retained. Existing formatter tests exercise the actual function used by the fixture.

Scoped installed codehygiene 0.5.0 ran offline on the scratch wrapper: two dense-line findings (report selftest call and schema subprocess call), retained for straightforward auditability; no clean-hygiene claim. It advertised 0.8.0; no update/install performed.

## Exact commands and actual scratch scripts

From repository root; pinned executables checked with `test -x`, exact HEAD/ref/clean status checked, local ff-only merge without fetch. `umask 077; mktemp -d /tmp/ns-server-stderr.XXXXXX` created the owned directory used below. Synthetic checks:

```sh
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
"$PYTHON" /tmp/ns-server-stderr.7Wm2jB/diagnose.py --selftest 2>/dev/null
/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun test blood-client/interop/server-auth-failure.test.ts >/dev/null 2>&1
"$PYTHON" /home/firesquid/.pi/agent/skills/codehygiene /tmp/ns-server-stderr.7Wm2jB/diagnose.py --check --no-color
```

Runtime is exactly one `/bin/bash /tmp/ns-server-stderr.7Wm2jB/run.sh 2>/dev/null`; build and ABI output suppressed, fixture streams in memory only. No generic exception handler masks the result. Unexpected wrapper exceptions are not classified as fixture failures; wrapper exit remains separate and diagnostic traceback is suppressed. The normal report separately checks child exit, exact stdout, stderr classification/count, scratch absence and extra-process absence even when the stderr check fails. No retry follows an unresolved/product result.

### `diagnose.py`

SHA-256: `9a60b8b30ecd6ccde4568a8ffe494a45453bccef37621129e1597630e99d50c7`

```python
import glob
import os
from pathlib import Path
import re
import socket
import subprocess
import sys

EXPECTED = (
    b'server-auth: fresh bootstrap + owner setup, real registration lost-reply resume, '
    b'approval/denial, recovery unlock, owner-only creation/replay, access denial/revocation/deletion, '
    b'persistent lockout, populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed\n'
)
PHASES = (
    'setup', 'fresh-bootstrap', 'enrollment-owner', 'denial-recovery', 'fresh-owner-lockout',
    'migration-seed', 'migration-upgrade', 'migration-preservation', 'migration-auth',
    'migration-verifier', 'typescript-reopen', 'migration-envelope', 'cleanup',
)
FAILURE = re.compile(
    rb'server-auth: failed phase=(' + '|'.join(PHASES).encode()
    + rb') source=(unknown|server-auth\.ts:([0-9]{1,4}):([0-9]{1,4}))\n'
)
# No inspected documentation establishes an exact benign warning for this loopback run.
BENIGN_WARNINGS = ()
SOURCE_LINES = Path('blood-client/interop/server-auth.ts').read_text().split('\n')


def classify(raw, status):
    failures = []
    benign = 0
    unknown = 0
    for line in raw.splitlines(keepends=True):
        if line in BENIGN_WARNINGS:
            benign += 1
            continue
        match = FAILURE.fullmatch(line) if status != 0 else None
        if match is not None:
            if match[2] == b'unknown':
                failures.append((match[1].decode('ascii'), 'unknown'))
                continue
            row, column = int(match[3]), int(match[4])
            if 1 <= row <= len(SOURCE_LINES) and 1 <= column <= len(SOURCE_LINES[row - 1]) + 1:
                failures.append((match[1].decode('ascii'), f'server-auth.ts:{row}:{column}'))
                continue
        unknown += 1
    return benign, failures, unknown


def report(result, scratch_absent, children_absent):
    benign, failures, unknown = classify(result.stderr, result.returncode)
    exact_stdout = result.stdout == EXPECTED
    print(f'server-stderr: child-exit={result.returncode}', flush=True)
    print(f'server-stderr: expected-stdout={int(exact_stdout)}', flush=True)
    print(f'server-stderr: stderr-empty={int(not result.stderr)}', flush=True)
    print(f'server-stderr: benign-warning-count={benign}', flush=True)
    print(f'server-stderr: fixture-failure-count={len(failures)}', flush=True)
    for phase, coordinate in failures:
        print(f'server-stderr: fixture-failure phase={phase} source={coordinate}', flush=True)
    print(f'server-stderr: unrecognized-line-count={unknown}', flush=True)
    print(f'server-stderr: scratch-absent={int(scratch_absent)}', flush=True)
    print(f'server-stderr: extra-processes-absent={int(children_absent)}', flush=True)
    passed = result.returncode == 0 and exact_stdout and not failures and unknown == 0
    passed = passed and scratch_absent and children_absent
    print('server-stderr: result=' + ('passed' if passed else 'unresolved'), flush=True)
    return 0 if passed else 1


def selftest():
    import contextlib
    import io
    assert classify(b'', 0) == (0, [], 0)
    safe = b'server-auth: failed phase=migration-auth source=server-auth.ts:1:1\n'
    assert classify(safe, 1) == (0, [('migration-auth', 'server-auth.ts:1:1')], 0)
    assert classify(safe, 0) == (0, [], 1)
    assert classify(b'server-auth: failed phase=cleanup source=unknown\n', 1) == (
        0, [('cleanup', 'unknown')], 0)
    candidates = [
        safe.rstrip(b'\n'), safe + b'synthetic-secret\n',
        safe.replace(b':1:1', b':0:1'), safe.replace(b':1:1', b':9999:1'),
        safe.replace(b':1:1', b':1:9999'), safe.replace(b'migration-auth', b'synthetic-secret'),
        safe.replace(b'\n', b' synthetic-secret\n'),
        b'synthetic-secret token URL path stack\n', b'\xff\x00\n',
        b'Waiting for approval; Ctrl-C preserves this request for resume.\n',
        b'integrity scan failed; investigate storage\n',
    ]
    for raw in candidates:
        assert classify(raw, 1)[2] >= 1
        captured = io.StringIO()
        with contextlib.redirect_stdout(captured):
            assert report(subprocess.CompletedProcess([], 1, b'synthetic-secret', raw), True, True) == 1
        assert 'synthetic-secret' not in captured.getvalue()
    for status, stdout, stderr, scratch, children, expected in [
        (0, EXPECTED, b'', True, True, 0),
        (1, EXPECTED, b'', True, True, 1),
        (0, b'', b'', True, True, 1),
        (0, EXPECTED, b'unknown\n', True, True, 1),
        (0, EXPECTED, b'', False, True, 1),
        (0, EXPECTED, b'', True, False, 1),
    ]:
        with contextlib.redirect_stdout(io.StringIO()):
            assert report(subprocess.CompletedProcess([], status, stdout, stderr), scratch, children) == expected
    print('server-stderr: actual-wrapper synthetic selftest passed', flush=True)


def runtime():
    bun, binary, host_net, host_pid = sys.argv[2:]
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
    print('server-stderr: private loopback-PID-tmp preflight passed', flush=True)
    schema = subprocess.run([bun, 'blood-client/interop/server-schema.ts', '--check'], capture_output=True)
    schema_passed = (schema.returncode, schema.stdout, schema.stderr) == (0, b'', b'')
    del schema
    print(f'server-stderr: schema-check={int(schema_passed)}', flush=True)
    if not schema_passed:
        return 1
    before = set(glob.glob('/proc/[0-9]*'))
    result = subprocess.run([bun, 'blood-client/interop/server-auth.ts', binary], capture_output=True)
    scratch_absent = not glob.glob('/tmp/nanosync-server-auth-*')
    children_absent = set(glob.glob('/proc/[0-9]*')) <= before
    status = report(result, scratch_absent, children_absent)
    del result
    return status


if __name__ == '__main__':
    if sys.argv[1:] == ['--selftest']:
        selftest()
    elif len(sys.argv) == 6 and sys.argv[1] == '--runtime':
        sys.exit(runtime())
    else:
        sys.exit(2)
```

### `run.sh`

SHA-256: `632e13825f87446328d29b2f055276b81c910be333fa5a9d4d57a3fb2ae9a7fc`

```sh
#!/bin/bash
set -eu
umask 077
OUT=/tmp/ns-server-stderr.7Wm2jB
stage=setup
cleanup() {
  status=$?
  trap - EXIT
  if ! rm -rf -- "$OUT" >/dev/null 2>&1 || [ -e "$OUT" ]; then
    printf '%s\n' 'server-stderr: owned-scratch-removal=0'
    exit 1
  fi
  printf '%s\n' 'server-stderr: owned-scratch-removal=1'
  printf 'server-stderr: runner-stage=%s runner-exit=%s\n' "$stage" "$status"
  exit "$status"
}
trap cleanup EXIT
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
printf '%s\n' 'server-stderr: fresh pinned offline preview build passed'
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
printf '%s\n' 'server-stderr: pinned Linux ELF64 PIE ABI passed'
stage=namespace-wrapper
NET_NS=$(readlink /proc/self/ns/net)
PID_NS=$(readlink /proc/self/ns/pid)
status=0
/usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
  --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
  --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
  --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin \
  --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
  "$PYTHON" "$OUT/diagnose.py" --runtime "$BUN" "$OUT/server-preview" "$NET_NS" "$PID_NS" \
  2>/dev/null || status=$?
printf 'server-stderr: namespace-wrapper-exit=%s\n' "$status"
printf '%s\n' 'server-stderr: private namespace exited'
exit "$status"
```

## Observed result — unresolved, stopped after one run

```text
server-stderr: fresh pinned offline preview build passed
server-stderr: pinned Linux ELF64 PIE ABI passed
server-stderr: private loopback-PID-tmp preflight passed
server-stderr: schema-check=1
server-stderr: child-exit=0
server-stderr: expected-stdout=1
server-stderr: stderr-empty=0
server-stderr: benign-warning-count=0
server-stderr: fixture-failure-count=0
server-stderr: unrecognized-line-count=13
server-stderr: scratch-absent=1
server-stderr: extra-processes-absent=1
server-stderr: result=unresolved
server-stderr: namespace-wrapper-exit=1
server-stderr: private namespace exited
server-stderr: owned-scratch-removal=1
server-stderr: runner-stage=namespace-wrapper runner-exit=1
```

The unchanged default fixture completed its assertions and exact success stdout, but its 13 unrecognized stderr lines prevent diagnostic acceptance. All unknown content was discarded in memory; none was displayed, inspected as data, persisted or recovered. No benign-warning allowance is established, no product error is attributed, and no source coordinate is inferred on exit 0. Static enrollment logging candidates do not prove what those lines contained. This explains why exit/stdout can pass while a strict empty-stderr check fails, **not** the content of historical stderr or the cause of historical exit-1 runs.

ABI checked: Linux x86_64 ELF64 dynamic PIE; interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`; linked OpenSSL 3.5.8, SQLite 3.53.3 and llhttp 9.4.3. Fresh owned Blood store, Blood 0.0.23, pinned offline development shell Clang 21.1.8, Bun 1.4.2 and Python 3.14.7 environment. Unchanged GitHub pins: nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS-NG `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. No CPU/target override or supported-release ABI claim.

Teardown: fixture scratch absence and no additional visible `/proc` processes were checked independently after the child was reaped. Bwrap exited, ending private PID/network/tmp/HOME state; EXIT trap removed the owned wrapper/scripts/build/store directory and verified absence. A separate post-run read-only check confirmed scratch absence, unchanged runtime/fixture/packages/flake/lock, empty index and exact HEAD. No separate listener/lease audit, installed service test or host process sweep is claimed. The build shell itself uses offline Nix and is not the runtime network namespace.

Checklist:
- [x] Clean locally recorded latest exact f046da1; ff-only, no fetch.
- [x] Migration-only/coordinator evidence, entire fixture, actual formatter/tests and candidate logging definitions read.
- [x] Actual scratch diagnostic wrapper written and synthetic-tested before runtime; exact same file executed, no generator/generic catch.
- [x] One fresh pinned offline exact preview build/ABI; one unchanged default runtime in standard private bwrap.
- [x] Exit, expected stdout, stderr label/count, scratch and process checks reported independently.
- [x] Unknown stderr discarded with count only; no raw values/logs/credentials/paths/URLs/stacks emitted.
- [ ] Exact documented benign-warning condition: none established; diagnostic remains unresolved.
- [x] Stopped after this result: no retries, runtime/fixture/expectation edits or new allowlist.
- [x] Namespace exit, owned scratch/build/store removal and unchanged source/empty-index checks.
- [ ] t41 independent verification: reserved for t41, not claimed here.
- [ ] Real-release migration/downtime/downgrade/audit completeness or broader parity: not exercised/closed.

No tool installs, dependency/pin/default changes, host services, mobile, public-network operations, real deployment/auth state, auth bypass or added attack tests. Only existing synthetic interoperability behavior ran. Prior failures remain historical and unexplained; no broader gate closes.

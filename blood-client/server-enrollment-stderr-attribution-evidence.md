# Bounded enrollment stderr attribution at clean 303165a

Local recorded origin equality and clean ff-only preflight passed; no fetch/freshness claim. Read stderr diagnostic and migration-only evidence, the entire actual auth fixture, CLI output/context, direct enrollment calls, legacy bootstrap helper, client/server presentation sites, preview instructions and Server checklist. No daemon investigation.

Only this evidence/checklist are intended tracked changes. No runtime/default/schema/pin/dependency changes, agents, staging, commits, push or goals. t41 independently extracted and ran these scripts (changing only `OUT` to a fresh private directory), rebuilt the pinned preview, and reproduced all eight scoped counts, default count 13, residual 0, both exact success outputs and cleanup. Runner exit 0 and captured runner stderr empty.

## Exact observation design

One unchanged default full auth fixture is paired with one full fixture in a disposable read-only overlay. Both retain every real auth, migration, verifier and TypeScript handoff assertion and success banner. The overlay only aliases the four existing direct `enrollServer` calls through the existing `withOutput` context and a fresh `CliOutput(true)` subclass. Static instrumentation redirects each original enrollment `info` call to its numeric original-source label in that scoped sink. Message arguments are evaluated unchanged but never inspected, matched, serialized or retained by the sink. Unidentified `info` fails closed. No global console replacement, product muting or warning allowlist. Library output outside the async enrollment context remains unchanged, including server warnings.

Original `packages/cli/src/vault-client.ts` callsite labels:

| Label | Static source category (no message values) |
| --- | --- |
| L126 | approval instruction |
| L127 | verification presentation |
| L139 | outage retained request |
| L140 | retry presentation |
| L146 | administration presentation |
| L154 | pending approval presentation |
| L177 | approved presentation |
| L183 | terminal enrollment presentation |

`output.ts:32-35,107-110` establishes that these original library `info` calls use stderr via `CliOutput(true)`. The overlay attributes execution by static callsite, not by matching stderr. Only fixed labels cross the separate observation pipe. Residual stderr is drained chunk-by-chunk for LF/final-partial line counts only, never decoded or classified as message data, displayed, persisted or recovered. Default residual is observation-only, not accepted as benign; scoped residual must be zero or attribution remains unresolved. Equal total counts support only this paired current-run hypothesis, not historical content/cause. Exit, exact stdout and cleanup are independent checks.

## Tools and commands

Existing cached Blood 0.0.23, Bun 1.4.2, Clang 21.1.8, Python 3.14.7 environment; unchanged pinned offline development shell. No tool installs or CPU/target override. Linux x86_64 ELF64 dynamic PIE with the exact existing Nix glibc 2.44-25 interpreter and OpenSSL 3.5.8, SQLite 3.53.3, llhttp 9.4.3 linkage checked by the runner below. No portable/supported-release ABI claim.

From repository root, after clean exact-base/local-origin equality and `git merge --ff-only origin/blood-rewrite`, executable checks for the pinned tools and `umask 077; test ! -e /tmp/ns-auth-attribution-owned; mkdir /tmp/ns-auth-attribution-owned`. Place the two exact scripts below in that owned directory, then invoke:

```sh
/bin/bash /tmp/ns-auth-attribution-owned/run.sh 2>/dev/null
```

The actual reader has synthetic count checks; static overlay reversal checks recover both original source files exactly. Actual failure-formatter tests precede runtime. The actual scoped sink/context is synthetic-tested inside its mounted namespace before the observed fixture: async propagation/restoration, every valid label, invalid label rejection and unidentified info rejection. First actual network/PID/tmp preflight precedes build; any failure stops without retry. Each namespace verifies distinct net/PID identities, only kernel loopback, a real socket exchange and fresh private tmp/HOME. Fresh owned build/store uses offline Nix and a 300-second TERM/10-second KILL guard; each private namespace uses a 180-second TERM/10-second KILL guard. Build output is discarded. Runtime source/build mounts are read-only; only private tmp is mutable.

Scoped offline codehygiene was run on the scratch observer with output discarded; it did not return a clean result. No clean-hygiene claim; no installs/updates.

## Results

The single bounded runner exited 0, with no retry. First real namespace preflight, fresh offline preview build, pinned ABI checks, actual formatter tests, schema checks and actual scoped sink/context selftest passed.

| Observation | Default full fixture | Scoped full fixture |
| --- | --- | --- |
| Child exit | 0 | 0 |
| Exact unchanged success stdout | yes | yes |
| Residual stderr line count | 13 | 0 |
| Instrumented enrollment presentation count | 0 (not instrumented) | 13 |
| Fixture scratch absent | yes | yes |
| Extra visible processes absent after child reap | yes | yes |
| Private namespace exited | yes | yes |

Scoped source counts: **L126=4, L127=4, L139=1, L140=0, L146=0, L154=2, L177=1, L183=1**. Total 13, equal to this pair's unchanged default stderr line count, with zero residual after only these statically identified presentation sites were diverted in the enrollment-scoped output context. The concrete hypothesis is supported for these current runs: deliberate library CLI enrollment presentation accounts for the observed default stderr count. No raw default stderr was inspected, and no identity/content claim is made for individual discarded lines. There is no benign-warning allowance, global product muting or product error attribution. Default `observation=accepted` means the count-only baseline completed, **not** empty-stderr or a waived product diagnostic gate.

Both full runs retain the migration assertions, real auth workflow and TypeScript reopen unchanged. No separate `--migration-only` invocation was needed or performed. No tracked fixture opt-in was added: the passing overlay remains disposable evidence only.

Teardown independently checked fixture scratch absence and no extra visible `/proc` processes after each child was reaped. Each private bwrap namespace exited, ending its PID/network/tmp/HOME state; the EXIT trap removed the entire owned overlay/wrappers/build/store and verified absence (`owned-scratch-removal=1`, `runner-stage=scoped runner-exit=0`). No separate listener/lease audit, host process sweep or installed service test is claimed. Post-run checks passed: owned scratch absent; exact base/local-origin equality unchanged; no changes to interop, packages, flake or lock; empty index; `git diff --check`; exactly this evidence plus the Server checklist changed. The documented observer compiles as Python, and the reported source counts total 13.

Limits: no historical stderr content or historical failure cause is established; no real-release migration/downtime/downgrade, audit completeness, broader parity, security audit or release gate closes. No credentials, dynamic message values or raw streams retained. The coordinator rerun confirmed the current paired counts, not historical content.

## Exact scripts

### observe.py

```python
import glob
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys

ROOT = Path.cwd()
OUT = Path(__file__).parent
BUN = '/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun'
EXPECTED = (b'server-auth: fresh bootstrap + owner setup, real registration lost-reply resume, '
            b'approval/denial, recovery unlock, owner-only creation/replay, access denial/revocation/deletion, '
            b'persistent lockout, populated v4-to-v6 upgrade + Argon2 upgrade + TypeScript handoff passed\n')
LABELS = ('L126', 'L127', 'L139', 'L140', 'L146', 'L154', 'L177', 'L183')


def prepare():
    source = ROOT / 'packages/cli/src'
    shutil.copytree(source, OUT / 'cli-src')
    vault = (source / 'vault-client.ts').read_text()
    original_lines = vault.splitlines(keepends=True)
    found = []
    for row, line in enumerate(original_lines, 1):
        if 'output().info(' in line:
            label = f'L{row}'
            assert label in LABELS
            found.append(label)
            original_lines[row - 1] = line.replace('output().info(', f"(output() as EnrollmentOutput).record('{label}', ")
    assert tuple(found) == LABELS
    (OUT / 'cli-src/vault-client.ts').write_text(
        "import { EnrollmentOutput } from './enrollment-observation.ts';\n" + ''.join(original_lines))
    sink = """import assert from 'node:assert/strict';
import { writeSync } from 'node:fs';
import { CliOutput } from './output.ts';
export class EnrollmentOutput extends CliOutput {
  constructor() { super(true); }
  record(label: string, _message: string) {
    assert(['L126','L127','L139','L140','L146','L154','L177','L183'].includes(label));
    writeSync(Number(process.env.OBSERVATION_FD), label + '\\n');
  }
  override info(_message: string) { throw new Error('unidentified enrollment presentation'); }
}
"""
    (OUT / 'cli-src/enrollment-observation.ts').write_text(sink)
    fixture = (ROOT / 'blood-client/interop/server-auth.ts').read_text()
    old = '  enrollServer, key, pendingEnrollments, server, servers, unlockVault,'
    assert fixture.count(old) == 1
    fixture = fixture.replace(old, '  enrollServer as realEnrollServer, key, pendingEnrollments, server, servers, unlockVault,')
    added = """import { withOutput } from '../../packages/cli/src/output.ts';
import { EnrollmentOutput } from '../../packages/cli/src/enrollment-observation.ts';
const enrollServer: typeof realEnrollServer = (...args) =>
  withOutput(new EnrollmentOutput(), () => realEnrollServer(...args));
"""
    (OUT / 'server-auth.ts').write_text(added + fixture)
    # Reversing the overlay must recover both original sources exactly.
    restored = ''.join(original_lines)
    for label in LABELS:
        restored = restored.replace(f"(output() as EnrollmentOutput).record('{label}', ", 'output().info(')
    assert restored == vault
    assert fixture.replace('  enrollServer as realEnrollServer, key, pendingEnrollments, server, servers, unlockVault,', old) == (ROOT / 'blood-client/interop/server-auth.ts').read_text()
    print('server-attribution: reversible static overlay prepared', flush=True)


def count_lines(stream):
    lines = 0
    partial = False
    while chunk := stream.read(65536):
        lines += chunk.count(b'\n')
        partial = not chunk.endswith(b'\n')
    return lines + int(partial)


def preflight(host_net, host_pid):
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
    assert not glob.glob('/tmp/nanosync-server-auth-*')
    os.mkdir('/tmp/home', 0o700)
    print('server-attribution: private kernel-loopback-PID-tmp preflight passed', flush=True)


def runtime(mode, binary):
    import concurrent.futures
    schema = subprocess.run([BUN, 'blood-client/interop/server-schema.ts', '--check'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    assert schema.returncode == 0
    print('server-attribution: schema-check=1', flush=True)
    if mode == 'scoped':
        script = """import assert from 'node:assert/strict';
import { EnrollmentOutput } from './packages/cli/src/enrollment-observation.ts';
import { output, withOutput } from './packages/cli/src/output.ts';
const baseline = output();
const sink = new EnrollmentOutput();
await withOutput(sink, async () => {
  await Promise.resolve();
  assert.equal(output(), sink);
  for (const label of ['L126','L127','L139','L140','L146','L154','L177','L183'])
    sink.record(label, 'synthetic uninspected value');
  assert.throws(() => sink.record('unknown', 'synthetic uninspected value'));
  assert.throws(() => sink.info('synthetic uninspected value'));
});
assert.equal(output(), baseline);
"""
        test = subprocess.run([BUN, '-e', script], env=dict(os.environ, OBSERVATION_FD='1'),
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        assert test.returncode == 0 and test.stdout == ''.join(label + '\n' for label in LABELS).encode()
        print('server-attribution: actual scoped sink-context selftest passed', flush=True)
    before = set(glob.glob('/proc/[0-9]*'))
    read_fd, write_fd = os.pipe()
    env = dict(os.environ, OBSERVATION_FD=str(write_fd))
    child = subprocess.Popen([BUN, 'blood-client/interop/server-auth.ts', binary],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, pass_fds=(write_fd,), env=env)
    os.close(write_fd)
    with concurrent.futures.ThreadPoolExecutor() as pool:
        stderr_count = pool.submit(count_lines, child.stderr)
        stdout = pool.submit(child.stdout.read)
        # This channel contains only statically inserted fixed callsite labels, never messages.
        with os.fdopen(read_fd, 'rb') as observations:
            labels = observations.read()
        status = child.wait()
        unknown = stderr_count.result()
        exact = stdout.result() == EXPECTED
    records = labels.splitlines()
    assert all(record.decode('ascii') in LABELS for record in records)
    counts = {label: records.count(label.encode()) for label in LABELS}
    scratch_absent = not glob.glob('/tmp/nanosync-server-auth-*')
    children_absent = set(glob.glob('/proc/[0-9]*')) <= before
    print(f'server-attribution: mode={mode} child-exit={status} exact-stdout={int(exact)} residual-line-count={unknown}', flush=True)
    for label, count in counts.items():
        print(f'server-attribution: mode={mode} callsite={label} count={count}', flush=True)
    print(f'server-attribution: mode={mode} scratch-absent={int(scratch_absent)} extra-processes-absent={int(children_absent)}', flush=True)
    passed = status == 0 and exact and scratch_absent and children_absent
    if mode == 'default':
        passed = passed and not records
    else:
        passed = passed and unknown == 0 and sum(counts.values()) > 0
    print('server-attribution: observation=' + ('accepted' if passed else 'unresolved'), flush=True)
    return int(not passed)


def selftest():
    import io
    for data, expected in [(b'', 0), (b'x', 1), (b'x\n', 1), (b'\n\n', 2), (b'x\ny', 2), (b'x' * 65536 + b'\n', 1)]:
        assert count_lines(io.BytesIO(data)) == expected
    print('server-attribution: count-only reader selftest passed', flush=True)


if __name__ == '__main__':
    if sys.argv[1] == 'prepare':
        selftest()
        prepare()
    else:
        preflight(sys.argv[2], sys.argv[3])
        if sys.argv[1] != 'preflight':
            sys.exit(runtime(sys.argv[1], sys.argv[4]))

```

### run.sh

```sh
#!/bin/bash
set -eu
umask 077
OUT=/tmp/ns-auth-attribution-owned
PYTHON=/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3
BUN=/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun
stage=setup
cleanup() {
  status=$?
  trap - EXIT
  if ! rm -rf -- "$OUT" >/dev/null 2>&1 || [ -e "$OUT" ]; then
    printf '%s\n' 'server-attribution: owned-scratch-removal=0'
    exit 1
  fi
  printf '%s\n' 'server-attribution: owned-scratch-removal=1'
  printf 'server-attribution: runner-stage=%s runner-exit=%s\n' "$stage" "$status"
  exit "$status"
}
trap cleanup EXIT
export PATH=/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin:/nix/var/nix/profiles/default/bin:/usr/bin:/bin
export BLOOD_OFFLINE=1 BLOOD_DAEMON=0
NET_NS=$(readlink /proc/self/ns/net)
PID_NS=$(readlink /proc/self/ns/pid)
namespace() {
  mode=$1
  shift
  /usr/bin/bwrap --unshare-net --unshare-pid --die-with-parent --new-session \
    --ro-bind / / --tmpfs /home --ro-bind "$PWD" "$PWD" \
    --tmpfs /tmp --ro-bind "$OUT" "$OUT" --proc /proc --dev /dev \
    "$@" --clearenv --setenv HOME /tmp/home --setenv PATH /usr/bin:/bin \
    --chdir "$PWD" /usr/bin/timeout --signal=TERM --kill-after=10s 180s \
    "$PYTHON" "$OUT/observe.py" "$mode" "$NET_NS" "$PID_NS" "$OUT/server-preview" 2>/dev/null
  printf 'server-attribution: mode=%s private-namespace-exited=1\n' "$mode"
}
stage=synthetic
"$PYTHON" "$OUT/observe.py" prepare 2>/dev/null
"$BUN" test blood-client/interop/server-auth-failure.test.ts >/dev/null 2>&1
printf '%s\n' 'server-attribution: actual failure-formatter tests passed'
stage=first-namespace-preflight
namespace preflight
stage=build
/usr/bin/timeout --signal=TERM --kill-after=10s 300s \
  bash -ec 'cd blood-client; nix develop --offline --no-write-lock-file path:. --command bash -ec '\''
    blood --version | grep -q "0.0.23"
    clang --version | grep -q "21.1.8"
    blood --db "$1/store" build nanosync_server_preview.main -o "$1/server-preview"
  '\'' bash "$1"' bash "$OUT" >/dev/null 2>&1
printf '%s\n' 'server-attribution: fresh pinned offline preview build passed'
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
printf '%s\n' 'server-attribution: pinned Linux ELF64 PIE ABI passed'
stage=default
namespace default
stage=scoped
namespace scoped \
  --ro-bind "$OUT/cli-src" "$PWD/packages/cli/src" \
  --ro-bind "$OUT/server-auth.ts" "$PWD/blood-client/interop/server-auth.ts"

```

# One bounded SERVER diagnosis after b685d07 — source attribution not obtained

Base: clean `b685d075ab8e141239e22c82d74e6d37c164c725`, equal to locally recorded `origin/blood-rewrite`. Local `git merge --ff-only origin/blood-rewrite` succeeded; no fetch or remote-freshness claim. Read the prior [failed-run evidence and wrapper](server-migration-handoff-evidence.md), entire unchanged `interop/server-auth.ts`, and preview README. The delegated diagnostic invocation below is separate from the historical first failure. The coordinator then ran one independent diagnostic follow-up, recorded at the end.

## Result and diagnosis limit

Fresh pinned offline preview build, the same ABI checks, private kernel network/PID/socket preflight and exact no-write schema check passed. The unchanged auth fixture again exited 1. **No source seam was attributed.** The diagnostic wrapper construction added and self-checked a coordinate filter, but the operator omitted applying the second string replacement that would call it in the failure branch. The effective runner therefore retained the original fixed `server-auth failed status=1` branch. This is a diagnosis-wrapper error, not evidence of a runtime cause. Raw child output remained in transient memory only, was not displayed or saved, and is no longer available. No attempt was made to recover it or rerun the fixture.

Consequently the underlying failure remains **unclassified between setup, fixture expectation and runtime regression**. Passing build/ABI/namespace/schema gates narrows those outer prerequisites only; it does not rule out fixture-internal setup. No focused runtime-source inspection can honestly be attributed to a missing coordinate. The entire fixture was read, but source coverage is not executed success. No HTTP/exit scalar pair was extracted; an HTTP assertion was not established. No runtime patch, expectation adjustment or additional reproduction is proposed here.

Observed allowlisted output:

```text
server-migration: fresh pinned offline preview build passed
server-migration: pinned Linux ELF64 PIE ABI passed
server-migration: private kernel socket/proc namespace preflight passed
server-schema: --check passed
server-diagnosis: coordinate-filter self-check passed
server-migration: server-auth failed status=1
server-migration: namespace-schema-auth failed status=1
server-diagnosis: runner exit=1
```

The coordinate-filter self-check exercised only synthetic strings, not fixture diagnostics. It is not evidence that the failure was mapped. In particular, this run does **not** prove populated v4→v6 migration, verifier upgrade, current TypeScript v6 reopen, or any earlier auth workflow. The previous-schema fixture is synthetic, not a real-release migration or downgrade. No parity gate closes.

## Environment / ABI

No checked environment difference from the prior runner was observed: cached Blood 0.0.23, Bun 1.4.2, Python 3.14.7 environment, Clang 21.1.8 in the same pinned development shell. Same unchanged local flake/lock and existing workspace dependencies; nixpkgs `c59305bab2065cfecc4944690d9eedbb56f3a9fa`, QuickJS-NG `f7a7f0748a4a9fa05e6efc3a2c9e5c6eaefaba7a`. Same Linux x86_64 ELF64 dynamic PIE, interpreter `/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2`, linked OpenSSL 3.5.8, SQLite 3.53.3 and llhttp 9.4.3. No CPU/target override, toolchain/default/pin changes or supported-ABI claim. The outer command used the same explicit Python binary because the inherited shell PATH did not expose `nix`; the runner set the same PATH as previously recorded. This did not require installing or substituting a tool.

These paths are public tool/command provenance, not captured child diagnostic paths. No serialized fixture source, messages, stack, URLs, tokens, SQL or raw stdout/stderr was emitted by the runner.

## Exact effective commands

Repository-root preflight, raw output suppressed, reported `server-diagnosis: clean-ff-pinned-tools status=0`:

```sh
{ test -z "$(git status --porcelain)" &&
  test "$(git rev-parse HEAD)" = b685d075ab8e141239e22c82d74e6d37c164c725 &&
  test "$(git rev-parse origin/blood-rewrite)" = "$(git rev-parse HEAD)" &&
  git merge --ff-only origin/blood-rewrite &&
  test -x /usr/bin/bwrap && test -x /usr/bin/timeout &&
  test -x /nix/var/nix/profiles/default/bin/nix &&
  test -x /nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin/blood &&
  test -x /nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun &&
  test -x /nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3;
} >/dev/null 2>&1
rc=$?
printf 'server-diagnosis: clean-ff-pinned-tools status=%s\n' "$rc"
exit "$rc"
```

The outer explicit Python process read the previous evidence's `Bounded runner` fenced shell block into memory, replaced its base revision and import, and inserted the filter below immediately before the unchanged fixture invocation. It constructed a replacement failure branch but **did not apply it**. It executed the effective script below once using `subprocess.run(['/bin/bash', '-c', runner], capture_output=True)`, printed only that script's fixed stdout, then `server-diagnosis: runner exit=1`. No runner file was created. The execution tool's 240-second guard was outside the unchanged 180-second namespace guard; neither timed out. This listing is the effective script actually executed, not a corrected runner or an instruction to retry:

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
import glob, os, re, socket, subprocess, sys
from pathlib import Path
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
    source = Path('blood-client/interop/server-auth.ts').resolve()
    lines = source.read_text().splitlines()
    anchors = (
        (28, 29, 'fixture-setup'), (55, 69, 'command'), (71, 104, 'lifecycle'),
        (105, 108, 'metadata'), (109, 116, 'request'), (117, 124, 'http-status'),
        (125, 144, 'material'), (147, 199, 'fresh-bootstrap'),
        (200, 247, 'enrollment-owner'), (248, 280, 'denial-recovery'),
        (282, 310, 'fresh-owner-lockout'), (312, 381, 'migration'),
        (382, 396, 'handoff'), (400, 404, 'cleanup'),
    )
    frame = re.compile(r'    at (?:[A-Za-z_$][A-Za-z0-9_$.<> ]* \()?'
        + re.escape(str(source)) + r':([0-9]{1,3}):([0-9]{1,4})\)?')
    def coordinate(raw):
        match = frame.fullmatch(raw)
        if match is None:
            return None
        line, column = map(int, match.groups())
        if not (1 <= line <= len(lines) and 1 <= column <= len(lines[line - 1]) + 1):
            return None
        for first, last, label in anchors:
            if first <= line <= last:
                return label, line, column
        return None
    sample = '    at status (' + str(source) + ':121:10)'
    assert coordinate(sample) == ('http-status', 121, 10)
    assert coordinate('message ' + sample) is None
    assert coordinate('    at status (' + str(source) + ':999:1)') is None
    print('server-diagnosis: coordinate-filter self-check passed', flush=True)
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
  test "$(git rev-parse HEAD)" = b685d075ab8e141239e22c82d74e6d37c164c725
} >/dev/null 2>&1
printf '%s\n' 'server-migration: unchanged source and empty index passed'
) 2>/dev/null
```

The success-only tail was not reached. Separately, after failure and before documentation edits, the following read-only check reported `server-diagnosis: post-failure source-index-check status=0`:

```sh
{ git diff --exit-code && git diff --cached --exit-code &&
  test -z "$(git status --porcelain)" &&
  test "$(git rev-parse HEAD)" = b685d075ab8e141239e22c82d74e6d37c164c725;
} >/dev/null 2>&1
rc=$?
printf 'server-diagnosis: post-failure source-index-check status=%s\n' "$rc"
exit "$rc"
```

## Teardown and checklist

The EXIT trap removed the owned fresh build/store directory and checked its absence before reporting the namespace failure; no teardown-failed label occurred. Bwrap exit tears down private tmp/HOME and the private PID/network namespace. Successful fixture-level stop/reap, scratch absence, live-listener refusal and lease checks are **not** inferred: the wrapper's post-success assertions were not reached. No retained raw log or synthetic deployment was created outside the removed temporary state. No real/private deployment, DB or credential was inspected.

- [x] Clean local ff-only exact b685d07 base; no fetch.
- [x] Same fresh offline pinned preview build, ABI and standard bwrap private loopback/PID/tmp; no dependency install or pin changes.
- [x] Exact schema no-write check; one unchanged auth fixture/expectations invocation, exit 1; no additional functional test/retry.
- [x] Raw child output memory-only, no diagnostic disclosure or safe HTTP scalar inference.
- [ ] Required failure stage/source coordinate: **not obtained due to wrapper construction error**.
- [ ] Focused source-seam classification: **not established**; setup/expectation/runtime cause unresolved.
- [x] Owned build/store removal checked; private namespace teardown; independent post-failure source/index check passed.
- [ ] Successful populated migration/handoff: not established; no broader parity checkbox changed.
- [x] Coordinator follow-up executed; see result below.

Documentation/evidence/checklist only. No runtime/fixture/expectation/schema/config changes, exploit reproduction, further retry, real/private state inspection, install/dependency/pin/default/toolchain changes, host service/mobile/public-network work, new agents, staging, commit, push or goals. This delegated attempt did not attribute the failure.

## Independent coordinator follow-up

With a fresh private `/tmp/ns-server-auth-t41.*` build store, t41 used the same Blood 0.0.23 and offline shell to build `nanosync_server_preview.main`. The standard private bwrap invocation mounted the checkout and fresh build read-only, provided private `/tmp` and `/tmp/home`, and used an outer 180-second guard. A Python wrapper self-checked the actual failure branch against a synthetic anchored fixture stack frame; it would print only the child status and numeric `server-auth.ts` line/column pairs. It launched pinned Bun 1.4.2 on the unchanged `server-auth.ts` with the just-built preview. Both stdout and stderr stayed in memory and were discarded.

**The unchanged fixture exited 0 in that invocation.** No safe failure coordinate was needed and the wrapper did not separately check the optional success banner. The two earlier exit-1 observations stand: the earlier failure cause and repeatability are unknown, and no runtime or fixture assertion was changed. The private namespace and owned build store were removed. This is one passing synthetic fixture run, not a real-release migration, schema downgrade, audit-retention, or general rollback claim.

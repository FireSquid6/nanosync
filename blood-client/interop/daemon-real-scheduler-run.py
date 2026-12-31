import hashlib
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
ARCHIVE = ROOT / '.cache/daemon-real-scheduler-a444036'
BASE = b'a444036540689300d8078c55a85a9878f86d295c'
BUN = '/nix/store/216mr46yy8xspaydgapjhf4a21y643ji-bun-1.4.2/bin/bun'
NIX = '/nix/var/nix/profiles/default/bin/nix'
PYTHON = '/nix/store/xfhj15sv26cqaxyis8ac9aqgkjsk3lj8-python3-3.14.7-env/bin/python3'
BLOOD = '/nix/store/pi70x744hwl3s1i3rp3bjm5wx6y6iwcz-blood-0.0.23/bin'
FIXTURE = ROOT / 'blood-client/interop/real-server.ts'
SCENARIO = ROOT / 'blood-client/interop/daemon-real-scheduler.ts'
EXPECTED = (b'RELAY_SELF_CHECK_PASS\nPUBLIC_AUTH_PREFLIGHT_PASS blood\n'
            b'EQUAL_HEAD_IDLE_PASS blood\nCHANGED_HEAD_AUTO_APPLY_PASS blood\nBLOOD_REAL_SCHEDULER_PASS\n'
            b'PUBLIC_AUTH_PREFLIGHT_PASS legacy\nEQUAL_HEAD_IDLE_PASS legacy\n'
            b'CHANGED_HEAD_AUTO_APPLY_PASS legacy\nLEGACY_REAL_SCHEDULER_PASS\n'
            b'daemon-real-scheduler: paired ordinary Blood/legacy nonempty success, one failed full pass, retained success/state, automatic queued retry publication and journal cleanup passed\n')
STAGES = {'setup', 'public-auth-preflight', 'startup', 'initial-sync', 'failure-hold', 'failure-status',
          'failure-error', 'retry-publication', 'recovered-status', 'resume-full-pass',
          'equal-head-next-poll', 'independent-upstream-publish', 'changed-head-auto-apply', 'graceful-stop'}


def safe_line(line):
    if line in {b'RELAY_SELF_CHECK_PASS', b'BLOOD_REAL_SCHEDULER_PASS', b'LEGACY_REAL_SCHEDULER_PASS',
                b'PUBLIC_AUTH_PREFLIGHT_PASS blood', b'PUBLIC_AUTH_PREFLIGHT_PASS legacy',
                b'EQUAL_HEAD_IDLE_PASS blood', b'EQUAL_HEAD_IDLE_PASS legacy',
                b'CHANGED_HEAD_AUTO_APPLY_PASS blood', b'CHANGED_HEAD_AUTO_APPLY_PASS legacy'}:
        return True
    fields = line.split(b' ')
    if len(fields) == 3 and fields[0] == b'SCENARIO_BLOCKED':
        return fields[1] in {b'blood', b'legacy'} and fields[2].decode('ascii', errors='replace') in STAGES
    if len(fields) != 7 or fields[0] != b'RELAY_BLOCKED':
        return False
    return (fields[1] in {b'blood', b'legacy'} and
            fields[2] in {b'initial', b'fail', b'retry', b'publish', b'done', b'resume', b'idle', b'changed', b'apply'} and
            fields[3] in {b'GET', b'HEAD', b'POST', b'PUT', b'DELETE', b'PATCH', b'OPTIONS', b'OTHER'} and
            fields[4] in {b'health', b'capabilities', b'head', b'advance', b'presence', b'object', b'revision', b'job', b'other'} and
            fields[5] in {b'classify', b'authorize', b'hold', b'request-body', b'upstream', b'response-body',
                          b'publication-hold', b'response-frame'} and fields[6] == b'owned-loopback')


phase = 'preflight'


def run(args, **kwargs):
    return subprocess.run(args, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=False, timeout=600, **kwargs)


def require(condition):
    if not condition:
        raise RuntimeError(phase)


def namespace(out, writable=False):
    return ['/usr/bin/bwrap', '--unshare-net', '--unshare-pid', '--die-with-parent', '--new-session',
            '--ro-bind', '/', '/', '--tmpfs', '/home', '--ro-bind', str(ROOT), str(ROOT),
            '--tmpfs', '/tmp', '--bind' if writable else '--ro-bind', str(out), str(out),
            '--tmpfs', '/sys', '--proc', '/proc', '--dev', '/dev']


def coordinate(data):
    matches = re.findall(rb'^\s*at [^\n]*/blood-client/interop/daemon-real-scheduler\.ts:([1-9][0-9]{0,3}):([1-9][0-9]{0,3})\)?\s*$', data, re.M)
    for row, column in matches:
        if int(row) <= len(SCENARIO.read_text().splitlines()) and int(column) <= 1000:
            return row.decode() + ':' + column.decode()
    return 'unknown'


def runtime(out):
    global phase
    phase = 'namespace'
    require(os.readlink('/proc/self/ns/net') != sys.argv[3])
    require(os.readlink('/proc/self/ns/pid') != sys.argv[4])
    require(socket.if_nameindex() == [(1, 'lo')])
    require(not list(Path('/sys').iterdir()))
    with socket.socket() as listener, socket.socket() as client:
        listener.bind(('127.0.0.1', 0))
        listener.listen()
        client.connect(listener.getsockname())
        peer, _ = listener.accept()
        with peer:
            client.sendall(b'a')
            require(peer.recv(1) == b'a')
            peer.sendall(b'b')
            require(client.recv(1) == b'b')
    Path('/tmp/home').mkdir(mode=0o700)
    phase = 'scenario'
    result = run([BUN, str(FIXTURE), str(out / 'nanosync'), '--cli-scheduler-only'], cwd=ROOT)
    location = coordinate(result.stderr)
    for line in result.stdout.splitlines():
        if safe_line(line):
            print(line.decode('ascii'), flush=True)
    if result.returncode:
        print("BLOCKED scenario " + location, flush=True)
    phase = 'namespace-cleanup'
    require(not [path for path in Path('/tmp').glob('nanosync-real-scheduler-*') if path != out])
    ancestors = {os.getpid()}
    parent = os.getppid()
    while parent:
        ancestors.add(parent)
        parent = int(Path('/proc', str(parent), 'stat').read_text().rsplit(')', 1)[1].split()[1])
    require({int(path.name) for path in Path('/proc').iterdir() if path.name.isdigit()} <= ancestors)
    print('NAMESPACE_CLEANUP_PASS', flush=True)
    if result.returncode:
        # Safe coordinate was reported before checking teardown.
        return 1
    phase = 'scenario-streams'
    require(result.stdout == EXPECTED and result.stderr == b'')
    print('PAIRED_REAL_SCHEDULER_PASS', flush=True)
    return 0


def main():
    global phase
    if len(sys.argv) > 1:
        return runtime(Path(sys.argv[2]))
    require(run(['git', 'rev-parse', 'HEAD'], cwd=ROOT).stdout.strip() == BASE)
    require(safe_line(b'RELAY_BLOCKED blood initial GET capabilities authorize owned-loopback'))
    require(not safe_line(b'RELAY_BLOCKED blood initial GET capabilities authorize unsafe'))
    require(not safe_line(b'SCENARIO_BLOCKED blood unsafe'))
    require(safe_line(b'EQUAL_HEAD_IDLE_PASS blood'))
    require(safe_line(b'CHANGED_HEAD_AUTO_APPLY_PASS legacy'))
    require(not safe_line(b'EQUAL_HEAD_IDLE_PASS blood extra'))
    for path, snippets in {
        'packages/cli/src/sync-scheduler.ts': ['const FULL_SCAN_MS = 60_000;', 'options.pollMs ?? 5_000'],
        'packages/cli/src/daemon.ts': ['setInterval(() => schedule.tick(), 1000)'],
        'blood-client/daemon/scheduler.blood': ['pub const FULL_SCAN_MS: u64 = 60_000'],
        'blood-client/daemon/foreground.blood': ['load_bound_scheduler(client, 5000, foreground_now(state))'],
        'blood-client/daemon/foreground.c': ['poll(events, 2, 1000)'],
    }.items():
        require(all(snippet in (ROOT / path).read_text() for snippet in snippets))
    print('PINNED_DEFAULT_INTERVALS_PASS', flush=True)
    require(not safe_line(b'RELAY_BLOCKED blood initial GET /v1/head authorize owned-loopback'))
    ARCHIVE.mkdir(mode=0o700, exist_ok=True)
    for number in range(1, 4):
        attempt = ARCHIVE / f'attempt-{number:03}'
        try:
            attempt.mkdir(mode=0o700)
            break
        except FileExistsError:
            continue
    else:
        raise RuntimeError(phase)
    for source in [Path(__file__), FIXTURE, SCENARIO]:
        shutil.copyfile(source, attempt / source.name)
    (attempt / 'source-sha256.txt').write_text(''.join(
        hashlib.sha256(source.read_bytes()).hexdigest() + '  ' + source.name + '\n'
        for source in [Path(__file__), FIXTURE, SCENARIO]))
    protected = ['packages', 'bun.lock', 'flake.lock', 'blood-client/flake.nix', 'blood-client/flake.lock',
                 'blood-client/package.lock', 'blood-client/daemon', 'blood-client/cli', 'blood-client/interop/main.blood']
    require(run(['git', 'diff', '--quiet', 'HEAD', '--', *protected], cwd=ROOT).returncode == 0)
    require(run([BUN, '--version']).stdout == b'1.4.2\n')
    require(coordinate(b'    at check (/private/blood-client/interop/daemon-real-scheduler.ts:12:7)\n') == '12:7')
    require(coordinate(b'    at check (/private/blood-client/interop/daemon-real-scheduler.ts:9999:7)\n') == 'unknown')
    phase = 'strict-typescript'
    checked = run([BUN, 'node_modules/typescript/bin/tsc', '--noEmit', '--strict',
                   '--module', 'preserve', '--moduleResolution', 'bundler', '--target', 'esnext', '--types', 'bun',
                   '--skipLibCheck', '--allowImportingTsExtensions', str(FIXTURE), str(SCENARIO)], cwd=ROOT)
    require(checked.returncode == 0 and checked.stdout == b'' and checked.stderr == b'')
    print('STRICT_TYPESCRIPT_PASS', flush=True)
    out = Path(tempfile.mkdtemp(prefix='nanosync-real-scheduler-build-'))
    try:
        phase = 'copy-source'
        shutil.copytree(ROOT / 'blood-client', out / 'source')
        shutil.copytree('/home/firesquid/.cache/blood/v1/pkgs', out / 'pkg-cache', symlinks=True)
        env = dict(os.environ, PATH=BLOOD + ':/nix/var/nix/profiles/default/bin:/usr/bin:/bin',
                   BLOOD_OFFLINE='1', BLOOD_DAEMON='0', BLOOD_PKG_CACHE=str(out / 'pkg-cache'))
        for label, command in [
            ('versions', 'blood --version | grep -q 0.0.23; clang --version | grep -q 21.1.8'),
            ('check', 'blood --db "$1/store" check nanosync_cli.main'),
            ('lint', 'blood --db "$1/store" lint nanosync_cli.main'),
            ('build', 'blood --db "$1/store" build nanosync_cli.main -o "$1/nanosync"'),
        ]:
            phase = 'offline-' + label
            result = run([NIX, 'develop', '--offline', '--no-write-lock-file', 'path:.', '--command',
                          *namespace(out, True), '--setenv', 'HOME', '/tmp/home', '--setenv', 'TMPDIR', '/tmp',
                          'bash', '-ec', 'set -eu; ' + command, 'bash', str(out)], cwd=out / 'source', env=env)
            require(result.returncode == 0)
            print('OFFLINE_' + label.upper() + '_PASS', flush=True)
        phase = 'abi'
        binary = out / 'nanosync'
        header = run(['/usr/bin/readelf', '-h', str(binary)])
        program = run(['/usr/bin/readelf', '-l', str(binary)])
        linked = run(['/usr/bin/ldd', str(binary)])
        require(all(result.returncode == 0 and not result.stderr for result in [header, program, linked]))
        require(all(token in header.stdout for token in [b'ELF64', b'Advanced Micro Devices X86-64', b'DYN']))
        require(b'/nix/store/h4wfwic161kxrr74jlzla5lsm28hgary-glibc-2.44-25/lib/ld-linux-x86-64.so.2' in program.stdout)
        require(b'not found' not in linked.stdout)
        require(all(token in linked.stdout for token in [b'glibc-2.44-25', b'openssl-3.5.8', b'sqlite-3.53.3', b'llhttp-9.4.3']))
        (attempt / 'abi.txt').write_text('ELF64_X86_64_DYN_PASS\nNIX_GLIBC_2_44_25_LOADER_PASS\n'
                                       'GLIBC_OPENSSL_SQLITE_LLHTTP_RESOLVED_PASS\nNO_MISSING_LIBRARIES_PASS\n')
        (attempt / 'binary-sha256.txt').write_text(hashlib.sha256(binary.read_bytes()).hexdigest() + '  nanosync\n')
        print('ABI_PASS', flush=True)
        phase = 'private-runtime'
        result = run([*namespace(out), '--clearenv', '--setenv', 'HOME', '/tmp/home', '--setenv', 'TMPDIR', '/tmp',
                      '--setenv', 'PATH', '/usr/bin:/bin', '--chdir', str(ROOT),
                      '/usr/bin/timeout', '--signal=TERM', '--kill-after=10s', '300s', PYTHON, __file__,
                      '--runtime', str(out), os.readlink('/proc/self/ns/net'), os.readlink('/proc/self/ns/pid')], cwd=ROOT)
        for line in result.stdout.splitlines():
            require(safe_line(line) or line in [b'NAMESPACE_CLEANUP_PASS', b'PAIRED_REAL_SCHEDULER_PASS'] or
                    re.fullmatch(rb'BLOCKED (scenario [1-9][0-9]{0,3}:[1-9][0-9]{0,3}|[a-z-]+ unknown)', line))
            print(line.decode(), flush=True)
        require(result.returncode == 0 and result.stderr == b'')
    finally:
        shutil.rmtree(out)
        require(not out.exists())
        owned = {str(out / 'nanosync').encode(), str(FIXTURE).encode(), str(SCENARIO).encode()}
        for process in Path('/proc').iterdir():
            if process.name.isdigit():
                try:
                    args = (process / 'cmdline').read_bytes().split(b'\0')
                except (FileNotFoundError, ProcessLookupError, PermissionError):
                    continue
                require(not owned.intersection(args))
                require(not any(arg.startswith(str(out).encode() + b'/') for arg in args))
        print('HOST_BUILD_PROCESS_CLEANUP_PASS', flush=True)
    phase = 'protected-source-snapshot'
    require(run(['git', 'diff', '--quiet', 'HEAD', '--', *protected], cwd=ROOT).returncode == 0)
    print('PROTECTED_SOURCE_UNCHANGED_PASS', flush=True)
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        print('BLOCKED ' + phase + ' unknown', flush=True)
        sys.exit(1)

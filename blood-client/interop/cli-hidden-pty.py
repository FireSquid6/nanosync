"""Disposable real-command PTYs. Never print captured output, even on failure."""
import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import secrets
import select
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import termios
import time

REPO = Path(__file__).resolve().parents[2]
phase = 'setup'


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def no_disclosure(outputs, values):
    require(all(value not in output for value in values for output in outputs),
            'secret disclosure assertion failed; all captured output discarded')


def controlling_terminal():
    os.setsid()
    fcntl.ioctl(0, termios.TIOCSCTTY, 0)


def terminal(command, arguments, environment, work, answers):
    master, slave = pty.openpty()
    saved = termios.tcgetattr(slave)
    process = None
    transcript = b''
    try:
        machine = '--json' in arguments
        process = subprocess.Popen(
            command + arguments, cwd=work, env=environment, stdin=slave,
            stdout=subprocess.PIPE if machine else slave,
            stderr=slave if machine else subprocess.PIPE,
            preexec_fn=controlling_terminal,
        )
        consumed = 0
        for marker, answer in answers:
            deadline = time.monotonic() + 60  # Hang guard only, never a latency assertion.
            while True:
                require(time.monotonic() < deadline, 'prompt/readiness hang guard')
                flags = termios.tcgetattr(slave)[3]
                if marker in transcript[consumed:] and not flags & (termios.ECHO | termios.ECHONL):
                    break
                # Once the label arrives, observe termios until echo is disabled.
                # No timed sleeps or inferred delay before sending secret bytes.
                wait = 0 if marker in transcript[consumed:] else max(0, deadline - time.monotonic())
                ready, _, _ = select.select([master], [], [], wait)
                if ready:
                    block = os.read(master, 65536)
                    require(bool(block), 'prompt stream closed')
                    transcript += block
            consumed = len(transcript)
            require(os.write(master, answer) == len(answer), 'incomplete PTY input')
        stdout, stderr = process.communicate(timeout=60)
        while select.select([master], [], [], 0)[0]:
            try:
                block = os.read(master, 65536)
            except OSError as error:
                if error.errno == errno.EIO:
                    break
                raise
            if not block:
                break
            transcript += block
        restored = termios.tcgetattr(slave) == saved
        return process.returncode, stdout or b'', stderr or b'', transcript, restored
    finally:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()
        os.close(slave)
        os.close(master)


def owner_configured(server):
    metadata = server / 'metadata.sqlite'
    if not metadata.exists():
        return False
    # Boolean existence only: never select, decode, hash or copy credential columns.
    with sqlite3.connect(metadata.as_uri() + '?mode=ro', uri=True) as database:
        database.execute('PRAGMA query_only=ON')
        return database.execute('SELECT EXISTS(SELECT 1 FROM accounts WHERE singleton=1)').fetchone() == (1,)


def main():
    global phase
    require(len(sys.argv) == 3, 'usage: cli-hidden-pty.py CLI BUN')
    binary, bun = (Path(argument).resolve() for argument in sys.argv[1:])
    # Regression self-check: even a failing disclosure assertion carries no raw bytes.
    sentinel = b'fixture-disclosure-self-check'
    try:
        no_disclosure([sentinel], [sentinel])
    except AssertionError as error:
        require(sentinel.decode() not in str(error), 'unsafe assertion diagnostic')
    else:
        raise AssertionError('disclosure self-check failed')
    reports = []
    with tempfile.TemporaryDirectory(prefix='ns-cli-hidden-') as scratch:
        root = Path(scratch)
        print(json.dumps({'ownedScratch': str(root)}), flush=True)
        prefix = root / 'installed prefix with spaces' / 'bin'
        prefix.mkdir(parents=True)
        cli = prefix / 'nanosync'
        shutil.copy2(binary, cli)
        cli.chmod(0o700)
        home, work = root / 'home', root / 'outside checkout'
        home.mkdir(mode=0o700)
        work.mkdir(mode=0o700)
        environment = {'HOME': str(home), 'PATH': str(prefix), 'TERM': 'xterm-256color',
                       'NO_COLOR': '1', 'NANOSYNC_LEGACY_CLI': '/absent/legacy-nanosync'}
        for name in ['CONFIG', 'STATE', 'CACHE', 'RUNTIME', 'DATA']:
            environment['XDG_' + name + '_HOME' if name != 'RUNTIME' else 'XDG_RUNTIME_DIR'] = str(home / name.lower())
        commands = [('bun', [str(bun), str(REPO / 'packages/cli/src/main.ts')]), ('native', [str(cli)])]
        for implementation, command in commands:
            for machine in [False, True]:
                for outcome in ['mismatch', 'match', 'interrupt']:
                    phase = f'{implementation}/{machine}/{outcome}'
                    server = root / (implementation + '-' + str(machine) + '-' + outcome)
                    server.mkdir(mode=0o700)
                    require(not owner_configured(server) and not list(server.iterdir()), 'nonempty initial state')
                    password = secrets.token_hex(24).encode()
                    different = secrets.token_hex(24).encode()
                    require(password != different, 'fixture values not distinct')
                    confirmation = different if outcome == 'mismatch' else password
                    answers = [(b'Owner password', password + b'\n'),
                               (b'Confirm owner password', b'\x03' if outcome == 'interrupt' else confirmation + b'\n')]
                    arguments = ['server', '--server-dir', str(server), 'init'] + (['--json'] if machine else [])
                    status, stdout, stderr, transcript, restored = terminal(command, arguments, environment, work, answers)
                    no_disclosure([stdout, stderr, transcript], [password, different])
                    require(stderr == b'' and (machine and outcome == 'match' or stdout == b''),
                            'unexpected piped stream output')
                    require(restored, 'terminal attributes not restored')
                    if outcome == 'match':
                        require(status == 0, 'matching initialization failed')
                        envelope = {'ok': True, 'code': 'OK', 'data': {'initialized': True, 'serverDirectory': str(server)}}
                        require(owner_configured(server), 'owner not configured')
                    else:
                        interrupted = outcome == 'interrupt'
                        code = 'INTERRUPTED' if interrupted else 'INVALID_INPUT'
                        message = 'User force closed the prompt with SIGINT' if interrupted else 'password confirmation mismatch'
                        require(status == (130 if interrupted else 2), 'refusal exit mismatch')
                        envelope = {'ok': False, 'code': code, 'message': message, 'exitCode': status}
                        require(not owner_configured(server), 'owner configured after refusal')
                        require(not list(server.iterdir()), 'refusal mutated empty server directory')
                    if machine:
                        expected = json.dumps(envelope, separators=(',', ':')).encode() + (b'\n' if outcome == 'match' else b'\r\n')
                    elif outcome == 'match':
                        expected = f'Server initialized.\r\nInitialized: true\r\nServer directory: {server}\r\n'.encode()
                    else:
                        expected = f"Error [{envelope['code']}]: {envelope['message']}\r\n".encode()
                    if machine and outcome == 'match':
                        require(stdout == expected and expected.strip() not in transcript, 'exact JSON success stream mismatch')
                    else:
                        require(transcript.endswith(expected), 'exact result/error suffix mismatch')
                    report = {'implementation': implementation, 'json': machine, 'case': outcome,
                              'exit': status, 'pipedStdout': 'exact JSON success envelope' if machine and outcome == 'match' else '', 'pipedStderr': '',
                              'terminalStream': 'stderr' if machine else 'stdout',
                              'resultSuffix': expected.decode(), 'ownerConfigured': outcome == 'match',
                              'hiddenBothPrompts': True, 'secretAbsentAllStreams': True,
                              'terminalRestored': restored, 'refusalDirectoryEmpty': outcome != 'match'}
                    reports.append(report)
                    print(json.dumps(report), flush=True)
        print(json.dumps({'checks': len(reports), 'installedSHA256': hashlib.sha256(cli.read_bytes()).hexdigest()}), flush=True)
    require(not root.exists(), 'scratch survived cleanup')
    print('PASS: all owned children reaped; server/HOME/XDG/CWD/prefix removed; no raw transcripts retained.')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        # Never allow a traceback, subprocess repr or captured bytes into retained evidence.
        print(json.dumps({'FAIL': phase, 'exceptionType': type(error).__name__,
                          'detail': str(error) if type(error) is AssertionError else 'captured streams and transcript discarded'}), flush=True)
        sys.exit(1)

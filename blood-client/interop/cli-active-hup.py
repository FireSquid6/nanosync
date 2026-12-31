"""Active hidden prompt input withdrawal; captured terminal bytes never leave memory."""
import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import re
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import termios
import time

PHASE = 'setup'
BUN_DIAGNOSTIC = '''27 |       return this;
28 |     }, Prototype.setRawMode = function(flag) {
29 |       flag = !!flag;
30 |       {
31 |         let state = this[kRawModeState] ??= new @Uint8Array(rawModeStateSize), err = ttySetMode(this.fd, flag, state);
32 |           return this.emit("error", Error("setRawMode failed with errno: " + err)), this;
                                ^
error: setRawMode failed with errno: 5
      at <anonymous> (node:tty:32:42)
      at [_setRawMode] (internal:readline/interface:171:28)
      at close (internal:readline/interface:242:24)
      at ontermend (internal:readline/interface:76:15)
      at emit (node:events:118:23)
      at endReadableNT (internal:streams/readable:901:50)
'''


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def read_result(descriptor):
    try:
        return {'count': len(os.read(descriptor, 1)), 'errno': None}
    except OSError as error:
        return {'count': -1, 'errno': error.errno}


def calibrate(canonical):
    """A separate child proves a pending slave read, not just post-HUP readiness."""
    master, slave = pty.openpty()
    attributes = termios.tcgetattr(slave)
    attributes[3] &= ~(termios.ECHO | termios.ECHONL)
    if not canonical:
        attributes[3] &= ~termios.ICANON
        attributes[6][termios.VMIN] = 1
        attributes[6][termios.VTIME] = 0
    termios.tcsetattr(slave, termios.TCSANOW, attributes)
    reader, writer = os.pipe()
    child = os.fork()
    if child == 0:
        try:
            os.setsid()
            os.close(master)
            os.close(reader)
            results = [read_result(slave), read_result(slave)]
            os.write(writer, json.dumps(results).encode())
            os._exit(0)
        except BaseException:
            os._exit(1)
    os.close(writer)
    descriptor = os.pidfd_open(child)
    reaped = False
    try:
        deadline = time.monotonic() + 60
        while True:
            require(time.monotonic() < deadline, 'calibration pending-read guard')
            syscall = Path(f'/proc/{child}/syscall').read_text().split()
            # Linux x86-64 SYS_read=0; fd identity proves this is the calibration read.
            if len(syscall) > 1 and syscall[0] == '0' and int(syscall[1], 16) == slave:
                break
            require(not select.select([descriptor], [], [], 0)[0], 'calibration early exit')
        os.close(master)
        master = None
        require(select.select([descriptor], [], [], 60)[0], 'calibration completion guard')
        _, status = os.waitpid(child, 0)
        reaped = True
        require(os.waitstatus_to_exitcode(status) == 0, 'calibration child failed')
        results = json.loads(os.read(reader, 4096))
        require(results == [{'count': -1, 'errno': errno.EIO}, {'count': 0, 'errno': None}],
                'pending EIO / subsequent zero calibration changed')
        poller = select.poll()
        poller.register(slave, select.POLLIN | select.POLLHUP | select.POLLERR)
        events = poller.poll(0)
        require(events and events[0][1] & select.POLLHUP, 'missing slave POLLHUP')
        try:
            termios.tcgetattr(slave)
        except termios.error as error:
            require(error.args[0] == errno.EIO, 'unexpected post-HUP ioctl errno')
        else:
            raise AssertionError('post-HUP ioctl unexpectedly succeeded')
        print(json.dumps({'calibration': 'canonical' if canonical else 'raw-vmin-1',
                          'pendingReadConfirmed': True, 'slaveReads': results,
                          'slavePollMask': events[0][1], 'slaveTCGETSErrno': errno.EIO}), flush=True)
    finally:
        if not reaped:
            os.kill(child, signal.SIGKILL)
            os.waitpid(child, 0)
        os.close(descriptor)
        os.close(reader)
        os.close(slave)
        if master is not None:
            os.close(master)
    master, slave = pty.openpty()
    os.close(slave)
    try:
        require(read_result(master) == {'count': -1, 'errno': errno.EIO},
                'reverse master EIO calibration failed')
    finally:
        os.close(master)


def drain(terminals, outputs):
    for index, (master, _) in enumerate(terminals):
        while select.select([master], [], [], 0)[0]:
            block = os.read(master, 65536)
            if not block:
                break
            outputs[index] += block
            require(len(outputs[index]) < 1048576, 'terminal output bound')


def observe(command, arguments, environment, work, native, machine):
    # Input, stdout, stderr and controlling tty are four different real PTYs.
    terminals = [pty.openpty() for _ in range(4)]
    saved = [termios.tcgetattr(slave) for _, slave in terminals]
    input_master, input_slave = terminals[0]
    control_slave = terminals[3][1]
    process = None
    descriptor = None
    outputs = [b'', b'']

    def child_terminal():
        os.setsid()
        fcntl.ioctl(control_slave, termios.TIOCSCTTY, 0)
        require(all(os.isatty(fd) for fd in [0, 1, 2]), 'child fd is not a tty')
        require(len({os.fstat(fd).st_rdev for fd in [0, 1, 2, control_slave]}) == 4,
                'terminal identities overlap')
        control = os.open('/dev/tty', os.O_RDWR)
        try:
            require(os.tcgetpgrp(control) == os.getpgrp(), 'controlling tty foreground mismatch')
        finally:
            os.close(control)

    try:
        process = subprocess.Popen(command + arguments, cwd=work, env=environment,
                                   stdin=input_slave, stdout=terminals[1][1], stderr=terminals[2][1],
                                   pass_fds=(control_slave,), preexec_fn=child_terminal)
        descriptor = os.pidfd_open(process.pid)
        deadline = time.monotonic() + 60
        while True:
            require(time.monotonic() < deadline, 'active prompt readiness guard')
            drain(terminals[1:3], outputs)
            attributes = termios.tcgetattr(input_slave)
            flags = attributes[3]
            if (b'Owner password' in outputs[1 if machine else 0] and
                    not flags & (termios.ECHO | termios.ECHONL) and
                    bool(flags & termios.ICANON) == native):
                break
            require(not select.select([descriptor], [], [], 0)[0], 'CLI exited before active prompt')
            select.select([terminals[1][0], terminals[2][0]], [], [], 0.01)
        input_identity = os.fstat(input_slave).st_rdev
        input_descriptors = []
        for entry in Path(f'/proc/{process.pid}/fd').iterdir():
            try:
                if entry.stat().st_rdev == input_identity:
                    input_descriptors.append(int(entry.name))
            except FileNotFoundError:
                continue  # Bun can close unrelated module descriptors during the snapshot.
        require(0 in input_descriptors, 'stdin descriptor identity lost')
        before = list(outputs)
        os.close(input_master)
        terminals[0] = (None, input_slave)
        deadline = time.monotonic() + 5  # Observation guard, not a completion assertion.
        while not select.select([descriptor], [], [], 0)[0] and time.monotonic() < deadline:
            drain(terminals[1:3], outputs)
            select.select([descriptor, terminals[1][0], terminals[2][0]], [], [],
                          max(0, deadline - time.monotonic()))
        guarded = not bool(select.select([descriptor], [], [], 0)[0])
        drain(terminals[1:3], outputs)
        observed_suffix = [output[len(prefix):] for output, prefix in zip(outputs, before)]
        # The independently retained controlling terminal remains alive throughout withdrawal.
        control_unchanged = termios.tcgetattr(control_slave) == saved[3]
        require(control_unchanged, 'independent controlling terminal changed')
        try:
            termios.tcgetattr(input_slave)
        except termios.error as error:
            require(error.args[0] == errno.EIO, 'unexpected withdrawn input ioctl errno')
        else:
            raise AssertionError('withdrawn input unexpectedly accepts TCGETS')
        if guarded:
            process.kill()  # Cleanup only, never translated into an EOF outcome.
        require(select.select([descriptor], [], [], 60)[0], 'owned child cleanup guard')
        waited = os.waitid(os.P_PID, process.pid, os.WEXITED | os.WNOWAIT)
        process.wait(timeout=60)
        drain(terminals[1:3], outputs)
        opposite = outputs[0 if machine else 1]
        require(len(opposite) < 4096, 'opposite diagnostic bound')
        if native:
            require(opposite == b'', 'unexpected native opposite stream')
            message = 'Could not read terminal input.'
            expected = ((json.dumps({'ok': False, 'code': 'OPERATION_FAILED', 'message': message,
                                     'exitCode': 2}, separators=(',', ':')) if machine else
                         'Error [OPERATION_FAILED]: ' + message).encode() + b'\r\n')
            require(not guarded and process.returncode == 2 and
                    waited.si_code == os.CLD_EXITED and waited.si_status == 2,
                    'native input-error completion changed')
            require(outputs[1 if machine else 0] == b'Owner password: \r\n' + expected,
                    'native exact complete stream changed; captures discarded')
            diagnostic = expected.decode()
        elif guarded:
            require(observed_suffix[0] == b'', 'Bun emitted post-withdrawal stdout bytes')
            normalized = re.sub(rb'\x1b\[[0-?]*[ -/]*[@-~]', b'', observed_suffix[1])
            normalized = normalized.replace(b'\r\n', b'\n')
            require(normalized.decode() == BUN_DIAGNOSTIC,
                    'Bun exact normalized stderr diagnostic changed; captures discarded')
            diagnostic = 'error: setRawMode failed with errno: 5'
            require(process.returncode == -signal.SIGKILL and waited.si_code == os.CLD_KILLED and
                    waited.si_status == signal.SIGKILL, 'Bun cleanup outcome changed')
        else:
            raise AssertionError('new Bun completion requires characterization; captures discarded')
        require(all(termios.tcgetattr(slave) == original
                    for (_, slave), original in zip(terminals[1:], saved[1:])),
                'output/control terminal attributes changed')
        return {'activePromptBarrier': True, 'canonicalAtWithdrawal': bool(flags & termios.ICANON),
                'echoAtWithdrawal': False, 'echonlAtWithdrawal': False,
                'vminAtWithdrawal': (attributes[6][termios.VMIN]
                                    if isinstance(attributes[6][termios.VMIN], int)
                                    else int.from_bytes(attributes[6][termios.VMIN])),
                'inputBytesSent': 0, 'inputDescriptorsAtBarrier': sorted(input_descriptors),
                'independentControllingTTYUnchanged': control_unchanged,
                'outcome': 'no observed completion' if guarded else 'CLI completion',
                'guardFired': guarded, 'exit': None if guarded else process.returncode,
                'diagnostic': diagnostic,
                'diagnosticStream': 'stderr' if not native or machine else 'stdout',
                'exactDiagnosticAsserted': True, 'stdoutPostWithdrawalEmpty': observed_suffix[0] == b'',
                'postWithdrawalBytes': sum(map(len, observed_suffix)),
                'cleanupSignal': 'SIGKILL' if guarded else None,
                'cleanupReturncode': process.returncode if guarded else None,
                'waitidCode': waited.si_code, 'waitidStatus': waited.si_status,
                'inputRestoration': 'unobservable: withdrawn slave TCGETS returns EIO'}
    finally:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()
        if descriptor is not None:
            os.close(descriptor)
        for master, slave in terminals:
            if master is not None:
                os.close(master)
            os.close(slave)


def main():
    global PHASE
    require(len(sys.argv) == 3, 'usage: cli-active-hup.py CLI BUN')
    binary, bun = [Path(value).resolve() for value in sys.argv[1:]]
    require(os.uname().machine == 'x86_64', 'calibration SYS_read requires Linux x86-64')
    for canonical in [True, False]:
        PHASE = 'kernel-calibration'
        calibrate(canonical)
    with tempfile.TemporaryDirectory(prefix='ns-cli-active-hup-') as scratch:
        root = Path(scratch)
        prefix = root / 'installed prefix with spaces' / 'bin'
        prefix.mkdir(parents=True)
        cli = prefix / 'nanosync'
        shutil.copy2(binary, cli)
        cli.chmod(0o700)
        home, work = root / 'home', root / 'outside checkout'
        home.mkdir(mode=0o700)
        work.mkdir(mode=0o700)
        environment = {'HOME': str(home), 'PATH': str(prefix), 'TERM': 'xterm-256color',
                       'NO_COLOR': '1', 'NANOSYNC_LEGACY_CLI': '/absent/legacy',
                       'BUN_RUNTIME_TRANSPILER_CACHE_PATH': '0'}
        for name in ['CONFIG', 'STATE', 'CACHE', 'DATA']:
            environment['XDG_' + name + '_HOME'] = str(home / name.lower())
        environment['XDG_RUNTIME_DIR'] = str(home / 'runtime')
        repo = Path(__file__).resolve().parents[2]
        for implementation, command in [('bun', [str(bun), str(repo / 'packages/cli/src/main.ts')]),
                                        ('native', [str(cli)])]:
            for machine in [False, True]:
                PHASE = f'{implementation}/{machine}/active-hidden-withdrawal'
                server = root / f'{implementation}-{machine}'
                server.mkdir(mode=0o700)
                arguments = ['server', '--server-dir', str(server), 'init']
                arguments += ['--json'] if machine else []
                report = observe(command, arguments, environment, work,
                                 implementation == 'native', machine)
                require(not list(server.iterdir()), 'server directory mutated')
                require(not list(home.rglob('*')) and not list(work.rglob('*')), 'HOME/XDG/CWD mutated')
                require(list(prefix.iterdir()) == [cli], 'installed prefix mutated')
                print(json.dumps({'implementation': implementation, 'json': machine,
                                  'serverDirectoryEmpty': True, 'homeXdgCwdEmpty': True, **report}), flush=True)
        print(json.dumps({'observations': 4,
                          'installedSHA256': hashlib.sha256(cli.read_bytes()).hexdigest()}), flush=True)
    require(not root.exists(), 'owned scratch survived')
    print('CHARACTERIZED: owned children reaped and scratch removed; no parity pass implied.', flush=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(json.dumps({'FAIL': PHASE, 'exceptionType': type(error).__name__,
                          'detail': str(error) if type(error) is AssertionError else 'captures discarded'}), flush=True)
        sys.exit(1)

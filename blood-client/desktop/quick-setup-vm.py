"""Serial-controlled installed-GUI proof. Refuses to run outside its disposable VM."""
import base64
import ctypes
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import traceback
import tty

MARKER = Path('/etc/nanosync-quick-setup-verification')
SESSION = 'n-nanosync-quick-setup'
HOME = Path('/home/verifier')
PREFIX = HOME / 'installed prefix'
CLIENT = HOME / '.nanosync'
UNIT = HOME / '.config/systemd/user/nanosync.service'


def emit(event, **values):
    print('T41 ' + json.dumps({'event': event, **values}), flush=True)


def run(args, check=True):
    result = subprocess.run([str(arg) for arg in args], capture_output=True, text=True)
    record = {'argv': [str(arg) for arg in args], 'exit': result.returncode,
              'out': result.stdout, 'err': result.stderr}
    if check and result.returncode:
        raise RuntimeError(record)
    return record


def native_pids():
    target = str(PREFIX / 'lib/nanosync-desktop/native')
    found = []
    for entry in Path('/proc').iterdir():
        if not entry.name.isdigit():
            continue
        try:
            if os.readlink(entry / 'exe') == target:
                found.append(int(entry.name))
        except (FileNotFoundError, PermissionError, ProcessLookupError):
            continue
    return found


def main():
    if not MARKER.is_file() or MARKER.read_text() != 'disposable-gui-user-manager\n':
        raise RuntimeError('Run only through quick-setup-vm.nix')
    assert os.getuid() == 1000 and os.environ['HOME'] == str(HOME)
    assert not PREFIX.exists() and not UNIT.exists() and not CLIENT.exists()
    # Reap the CLI's detached companion to retain its actual exit status.
    libc = ctypes.CDLL(None, use_errno=True)
    assert libc.prctl(36, 1, 0, 0, 0) == 0
    tty.setraw(sys.stdin.fileno())
    shutil.copytree(sys.argv[1], PREFIX)
    adm = sys.argv[2]
    cli = PREFIX / 'bin/nanosync'
    session = json.loads(run([adm, 'create', '--name', 'nanosync-quick-setup',
                              '--width', '1280', '--height', '900'])['out'])
    assert session['id'] == SESSION, session
    workspace = Path(session['directory'])
    apps = workspace / 'apps.log'
    apps.touch(exist_ok=True)

    def status():
        return run([cli, '--json', '--non-interactive', '--client-dir', CLIENT,
                    'client', 'status'], check=False)

    def manager():
        return run(['systemctl', '--user', 'show', 'nanosync.service',
                    '-p', 'MainPID', '-p', 'ActiveState', '-p', 'SubState',
                    '-p', 'UnitFileState', '-p', 'FragmentPath',
                    '-p', 'ExecMainStatus', '-p', 'NRestarts'], check=False)

    emit('ready', session=session, kernel=run(['uname', '-a']),
         systemd=run(['systemctl', '--version']), manager=manager(),
         bus=run(['systemctl', '--user', 'show', '-p', 'Version']),
         environment={key: os.environ[key] for key in
                      ['HOME', 'XDG_CONFIG_HOME', 'XDG_RUNTIME_DIR',
                       'DBUS_SESSION_BUS_ADDRESS', 'VK_DRIVER_FILES']})
    try:
        for line in sys.stdin:
            request = json.loads(line)
            action = request['action']
            emit('input', request=request)
            if action == 'launch':
                # ADM supplies an isolated display. Use the guest's normal user
                # session for systemctl; never an ADM-only bus or fake manager.
                script = 'case "$WAYLAND_DISPLAY" in /*) ;; *) export WAYLAND_DISPLAY="$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY";; esac; exec env HOME=/home/verifier XDG_CONFIG_HOME=/home/verifier/.config XDG_RUNTIME_DIR=/run/user/1000 DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/1000/bus PATH="$1/bin:/run/current-system/sw/bin" VK_DRIVER_FILES="$2" gio launch "$1/share/applications/nanosync-blood.desktop"'
                result = run([adm, 'exec', SESSION, 'sh', '-c', script, 'launch',
                              PREFIX, os.environ['VK_DRIVER_FILES']])
                emit(action, result=result, pids=native_pids(), manager=manager(),
                     unit_exists=UNIT.exists(), client_exists=CLIENT.exists())
            elif action == 'click':
                result = run([adm, 'click', SESSION, request['x'], request['y']])
                emit(action, result=result, manager=manager(), status=status(),
                     unit=UNIT.read_text() if UNIT.exists() else None)
            elif action == 'screen':
                screen = HOME / 'screen.png'
                run([adm, 'screenshot', SESSION, screen])
                encoded = base64.b64encode(screen.read_bytes()).decode()
                for offset in range(0, len(encoded), 1024):
                    emit('png', name=request['name'], data=encoded[offset:offset + 1024])
                emit(action, name=request['name'], windows=run([adm, 'windows', SESSION]))
            elif action == 'service_ready':
                journal = subprocess.Popen(['journalctl', '--user', '-u', 'nanosync.service',
                                            '--follow', '--output=cat'], stdout=subprocess.PIPE, text=True)
                try:
                    for record in journal.stdout:
                        if 'Client daemon listening' in record:
                            reply = status()
                            assert reply['exit'] == 0, reply
                            emit(action, journal=record, status=reply, manager=manager())
                            break
                finally:
                    journal.terminate()
                    journal.wait()
            elif action == 'logs':
                emit(action, log=apps.read_text()[-8192:])
            elif action == 'state':
                state = manager()
                fields = dict(item.split('=', 1) for item in state['out'].splitlines())
                pid = int(fields['MainPID'])
                owner = CLIENT / 'daemon/.sync-owner'
                identity = None
                if pid:
                    assert owner.read_text().startswith(str(pid) + ':')
                    identity = {'pid': pid, 'exe': os.readlink(f'/proc/{pid}/exe'),
                                'cmdline': Path(f'/proc/{pid}/cmdline').read_bytes().decode().split('\0'),
                                'cgroup': Path(f'/proc/{pid}/cgroup').read_text(),
                                'owner': owner.read_text()}
                emit(action, manager=state, status=status(), pids=native_pids(), identity=identity,
                     unit=UNIT.read_text() if UNIT.exists() else None,
                     enabled=run(['systemctl', '--user', 'is-enabled', 'nanosync.service'], False),
                     journal=run(['journalctl', '--user', '-u', 'nanosync.service', '--no-pager', '-o', 'cat']))
            elif action == 'close':
                pids = native_pids()
                assert len(pids) == 1, pids
                result = run([adm, 'window', 'close', SESSION, request['window']])
                pid, exit_status = os.waitpid(pids[0], 0)
                assert os.waitstatus_to_exitcode(exit_status) == 0
                assert not native_pids()
                emit(action, result=result, pid=pid, exit=os.waitstatus_to_exitcode(exit_status),
                     windows=run([adm, 'windows', SESSION]), manager=manager(), status=status())
            elif action == 'finish':
                stopped = run(['systemctl', '--user', 'disable', '--now', 'nanosync.service'])
                state = manager()
                assert 'ActiveState=inactive\n' in state['out'], state
                assert not (CLIENT / 'daemon/control.sock').exists()
                assert not (CLIENT / 'daemon/.sync-owner').exists()
                assert 'ExecMainStatus=0\n' in state['out'], state
                assert 'UnitFileState=disabled\n' in state['out'], state
                UNIT.unlink()
                run(['systemctl', '--user', 'daemon-reload'])
                emit(action, stopped=stopped, manager=manager(), status=status(),
                     unit_exists=UNIT.exists(), socket_exists=(CLIENT / 'daemon/control.sock').exists(),
                     daemon_files=[str(path.relative_to(CLIENT)) for path in CLIENT.rglob('*')
                                   if 'daemon' in path.parts])
                break
            elif action == 'abort':
                emit(action, manager=manager())
                break
            else:
                raise ValueError(action)
    finally:
        # Private guest only; stop even if an assertion or controller fails.
        run(['systemctl', '--user', 'disable', '--now', 'nanosync.service'], False)
        result = run([adm, 'destroy', SESSION], False)
        emit('cleanup', adm=result, workspace_exists=workspace.exists(), pids=native_pids())


if __name__ == '__main__':
    try:
        main()
    except Exception:
        emit('failure', traceback=traceback.format_exc())
        sys.exit(1)

"""Disposable real-command PTYs. Never print captured output, even on failure."""
from contextlib import closing
import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import re
import secrets
import select
import shutil
import signal
import stat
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


def terminal(command, arguments, environment, work, answers, *, hidden=True, observation=None):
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
                canonical_ready = (observation is None or 'expectedCanonical' not in observation or
                                   bool(flags & termios.ICANON) == observation['expectedCanonical'])
                if (marker in transcript[consumed:] and canonical_ready and
                        (not hidden or not flags & (termios.ECHO | termios.ECHONL))):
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
            if callable(answer):
                answer = answer(transcript)
            if isinstance(answer, int):
                require(answer == signal.SIGTERM and observation is not None, 'unsupported signal action')
                observation['bytesAtSignal'] = len(transcript)
                observation['echoAtSignal'] = bool(flags & termios.ECHO)
                observation['echonlAtSignal'] = bool(flags & termios.ECHONL)
                process.send_signal(answer)
            else:
                if answer == b'\x03' and observation is not None:
                    observation.update(bytesAtSignal=len(transcript), inputHex='03',
                                       echoAtKey=bool(flags & termios.ECHO),
                                       echonlAtKey=bool(flags & termios.ECHONL))
                if answer == b'\x04' and observation is not None:
                    attributes = termios.tcgetattr(slave)
                    observation.update(bytesAtSignal=len(transcript),
                                       canonicalAtKey=bool(attributes[3] & termios.ICANON),
                                       echoAtKey=bool(attributes[3] & termios.ECHO),
                                       echonlAtKey=bool(attributes[3] & termios.ECHONL),
                                       veofAtKey=attributes[6][termios.VEOF].hex())
                require(os.write(master, answer) == len(answer), 'incomplete PTY input')
        if observation is not None:
            # WNOWAIT preserves the real kernel outcome for Popen to reap normally.
            descriptor = os.pidfd_open(process.pid)
            try:
                ctrl_d = 'canonicalAtKey' in observation
                finished = bool(select.select([descriptor], [], [], 5 if ctrl_d else 60)[0])
                if ctrl_d:
                    observation['safetyAborted'] = not finished
                    before_cleanup = termios.tcgetattr(slave)
                    observation['terminalRestoredBeforeCleanup'] = before_cleanup == saved
                    observation['canonicalBeforeCleanup'] = bool(before_cleanup[3] & termios.ICANON)
                    observation['echoBeforeCleanup'] = bool(before_cleanup[3] & termios.ECHO)
                if not finished:
                    require(ctrl_d, 'SIGTERM exit hang guard')
                    # Separate cleanup action: never attribute its wait status to Ctrl-D.
                    process.kill()
                    require(bool(select.select([descriptor], [], [], 60)[0]), 'cleanup exit hang guard')
                waited = os.waitid(os.P_PID, process.pid, os.WEXITED | os.WNOWAIT)
            finally:
                os.close(descriptor)
            require(waited.si_pid == process.pid, 'waitid child mismatch')
            observation['waitidCode'] = waited.si_code
            observation['waitidStatus'] = waited.si_status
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
        after = termios.tcgetattr(slave)
        restored = after == saved
        if observation is not None:
            observation['postSignalBytes'] = len(transcript) - observation.pop('bytesAtSignal')
            observation['changedAttributeIndices'] = [index for index in range(len(saved)) if saved[index] != after[index]]
            observation['echoAfter'] = bool(after[3] & termios.ECHO)
            observation['canonicalAfter'] = bool(after[3] & termios.ICANON)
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


def verify_sigterm(commands, environment, work, root):
    global phase
    checked = 0
    for implementation, command in commands:
        for machine in [False, True]:
            for hidden in [False, True]:
                phase = f'{implementation}/{machine}/sigterm/{hidden}'
                server = root / (implementation + '-' + str(machine) + '-' + str(hidden))
                server.mkdir(mode=0o700)
                require(not list(server.iterdir()), 'nonempty initial state')
                value = secrets.token_hex(24).encode()
                arguments = ['server', '--server-dir', str(server), 'init'] if hidden else ['server', 'devices', 'view']
                if machine:
                    arguments.append('--json')
                answers = [(b'Owner password', value + b'\n'), (b'Confirm owner password', signal.SIGTERM)] if hidden else [
                    (b'Server directory (--server-dir)', signal.SIGTERM)]
                observation = {}
                status, stdout, stderr, transcript, restored = terminal(
                    command, arguments, environment, work, answers, hidden=hidden, observation=observation)
                no_disclosure([stdout, stderr, transcript], [value])
                require(stdout == stderr == b'', 'unexpected piped output')
                require(not list(server.iterdir()), 'SIGTERM mutated empty server directory')
                native = implementation == 'native'
                require(status == -signal.SIGTERM, 'SIGTERM wait outcome changed')
                require(observation['waitidCode'] == os.CLD_KILLED, 'waitid cause mismatch')
                require(observation['waitidStatus'] == signal.SIGTERM, 'waitid status mismatch')
                suffix = b''
                if native:
                    prompts = b'Owner password: \r\nConfirm owner password: ' if hidden else b'Server directory (--server-dir): '
                    require(transcript == prompts, 'exact SIGTERM terminal stream mismatch')
                    require(restored, 'native terminal restoration changed')
                else:
                    require(b'{"ok"' not in transcript and b'Error [' not in transcript, 'unexpected Bun result/error')
                    require(not restored, 'Bun terminal restoration observation changed')
                print(json.dumps({'implementation': implementation, 'json': machine, 'hiddenConfirmation': hidden,
                                  'returncode': status, 'shellMappedStatus': status if status >= 0 else 128 - status,
                                  'pipedStdout': '', 'pipedStderr': '', 'terminalStream': 'stderr' if machine else 'stdout',
                                  'resultSuffix': suffix.decode(), 'promptOnly': True,
                                  'terminalRestored': restored, 'serverDirectoryEmpty': True,
                                  'secretAbsentAllStreams': True, **observation}), flush=True)
                checked += 1
    print(json.dumps({'sigtermChecks': checked}), flush=True)


def verify_ctrl_d(commands, environment, work, root):
    global phase
    checked = 0
    for implementation, command in commands:
        native = implementation == 'native'
        for machine in [False, True]:
            for hidden in [False, True]:
                phase = f'{implementation}/{machine}/ctrl-d/{hidden}'
                server = root / (implementation + '-' + str(machine) + '-' + str(hidden))
                server.mkdir(mode=0o700)
                require(not list(server.iterdir()), 'nonempty initial state')
                value = secrets.token_hex(24).encode()
                arguments = (['server', '--server-dir', str(server), 'init'] if hidden else
                             ['server', 'devices', 'view']) + (['--json'] if machine else [])
                answers = ([(b'Owner password', value + b'\n'),
                            (b'Confirm owner password', b'\x04')] if hidden else
                           [(b'Server directory (--server-dir)', b'\x04')])
                observation = {'expectedCanonical': native}
                status, stdout, stderr, transcript, restored = terminal(
                    command, arguments, environment, work, answers,
                    hidden=hidden, observation=observation)
                no_disclosure([stdout, stderr, transcript], [value])
                require(stdout == stderr == b'', 'unexpected piped output')
                require(not list(server.iterdir()), 'Ctrl-D mutated empty server directory')
                created = [str(path.relative_to(root)) for directory in [work, Path(environment['HOME'])]
                           for path in directory.rglob('*')]
                require(not created, 'unexpected HOME/XDG/CWD paths: ' + json.dumps(created))
                aborted = observation['safetyAborted']
                if aborted:
                    require(status == -signal.SIGKILL and observation['waitidCode'] == os.CLD_KILLED and
                            observation['waitidStatus'] == signal.SIGKILL, 'cleanup wait mismatch')
                    require(b'{"ok"' not in transcript and b'Error [' not in transcript,
                            'unexpected result before clean abort')
                    suffix = b''
                else:
                    require(observation['waitidCode'] == os.CLD_EXITED and
                            observation['waitidStatus'] == status, 'Ctrl-D normal wait mismatch')
                    require(status == 130 and restored, 'Ctrl-D completion/restoration mismatch')
                    suffix = (b'{"ok":false,"code":"INTERRUPTED",'
                              b'"message":"User force closed the prompt",'
                              b'"exitCode":130}\r\n' if machine else
                              b'Error [INTERRUPTED]: User force closed the prompt\r\n')
                    require(transcript.endswith(suffix), 'Ctrl-D error suffix mismatch')
                if native and not aborted:
                    prompts = (b'Owner password: \r\nConfirm owner password: \r\n' if hidden else
                               b'Server directory (--server-dir): ')
                    require(transcript == prompts + suffix, 'exact native Ctrl-D stream mismatch')
                    require(observation['veofAtKey'] == '04', 'canonical VEOF mismatch')
                observation['postKeyBytes'] = observation.pop('postSignalBytes')
                print(json.dumps({'implementation': implementation, 'json': machine,
                                  'hiddenConfirmation': hidden, 'inputHex': '04',
                                  'outcome': ('inconclusive/clean aborted' if aborted else
                                              'Ctrl-D completion'),
                                  'cleanupAction': 'SIGKILL' if aborted else None,
                                  'returncode': status,
                                  'shellMappedStatus': status if status >= 0 else 128 - status,
                                  'pipedStdout': '', 'pipedStderr': '',
                                  'terminalStream': 'stderr' if machine else 'stdout',
                                  'resultSuffix': suffix.decode(), 'terminalRestoredAfterReap': restored,
                                  'serverDirectoryEmpty': True, 'homeXdgCwdEmpty': True,
                                  'secretAbsentAllStreams': True, **observation}), flush=True)
                checked += 1
    print(json.dumps({'ctrlDChecks': checked}), flush=True)


def eof_terminal(command, arguments, environment, work):
    reader, writer = os.pipe()
    os.close(writer)  # Permanent pipe EOF exists before spawn; no input bytes are sent.
    pipe = os.fstat(reader)
    require(stat.S_ISFIFO(pipe.st_mode) and not os.isatty(reader), 'stdin is not a pipe')
    require(os.read(reader, 1) == b'', 'parent did not observe actual pipe EOF')
    terminals = [pty.openpty(), pty.openpty()]
    saved = [termios.tcgetattr(slave) for _, slave in terminals]
    process = None

    def child_fds():
        os.setsid()
        fcntl.ioctl(1, termios.TIOCSCTTY, 0)
        inherited = os.fstat(0)
        require((inherited.st_dev, inherited.st_ino) == (pipe.st_dev, pipe.st_ino),
                'child stdin pipe identity mismatch')
        require(not os.isatty(0) and os.isatty(1) and os.isatty(2), 'child fd types differ')
        require(os.read(0, 1) == b'', 'child did not observe actual pipe EOF')

    try:
        process = subprocess.Popen(command + arguments, cwd=work, env=environment,
                                   stdin=reader, stdout=terminals[0][1], stderr=terminals[1][1],
                                   preexec_fn=child_fds)
        os.close(reader)
        reader = None
        descriptor = os.pidfd_open(process.pid)
        try:
            # Safety bound only; a guard kill is never a CLI EOF completion.
            guarded = not bool(select.select([descriptor], [], [], 5)[0])
            if guarded:
                process.kill()
            require(bool(select.select([descriptor], [], [], 60)[0]), 'EOF cleanup hang guard')
            waited = os.waitid(os.P_PID, process.pid, os.WEXITED | os.WNOWAIT)
        finally:
            os.close(descriptor)
        process.wait(timeout=60)
        outputs = []
        for master, _ in terminals:
            output = b''
            while select.select([master], [], [], 0)[0]:
                block = os.read(master, 65536)
                if not block:
                    break
                output += block
            outputs.append(output)
        restored = all(termios.tcgetattr(slave) == before
                       for (_, slave), before in zip(terminals, saved))
        return process.returncode, outputs, restored, guarded, waited
    finally:
        if process is not None and process.poll() is None:
            process.kill()
            process.wait()
        if reader is not None:
            os.close(reader)
        for (master, slave), before in zip(terminals, saved):
            termios.tcsetattr(slave, termios.TCSANOW, before)
            os.close(slave)
            os.close(master)


def verify_stdin_eof(commands, environment, work, root):
    global phase
    environment['BUN_RUNTIME_TRANSPILER_CACHE_PATH'] = '0'
    for implementation, command in commands:
        for machine in [False, True]:
            for hidden in [False, True]:
                phase = f'{implementation}/{machine}/stdin-eof/{hidden}'
                server = root / (implementation + '-eof-' + str(machine) + '-' + str(hidden))
                server.mkdir(mode=0o700)
                require(not list(server.iterdir()), 'nonempty initial state')
                arguments = (['server', '--server-dir', str(server), 'init'] if hidden else
                             ['server', 'devices', 'view']) + (['--json'] if machine else [])
                status, outputs, restored, guarded, waited = eof_terminal(
                    command, arguments, environment, work)
                if guarded:
                    print(json.dumps({'implementation': implementation, 'json': machine,
                                      'hiddenOwnerInit': hidden, 'outcome': 'inconclusive/guard aborted',
                                      'cleanupAction': 'SIGKILL', 'cleanupReturncode': status,
                                      'waitidCode': waited.si_code,
                                      'waitidStatus': waited.si_status}), flush=True)
                require(not guarded, 'EOF observation guard fired; not a CLI completion')
                require(waited.si_code == os.CLD_EXITED and waited.si_status == status == 2,
                        'EOF normal exit mismatch')
                message = ('Owner password is required; set NANOSYNC_PASSWORD '
                           'or supply --password-file <file>.' if hidden else
                           'Server directory (--server-dir) is required; supply its flag in scripts')
                envelope = {'ok': False, 'code': 'INPUT_REQUIRED', 'message': message, 'exitCode': 2}
                expected = (json.dumps(envelope, separators=(',', ':')) if machine else
                            'Error [INPUT_REQUIRED]: ' + message).encode() + b'\r\n'
                require(outputs == ([b'', expected] if machine else [expected, b'']),
                        'exact EOF streams mismatch; captured bytes discarded')
                require(restored, 'EOF terminal attributes changed')
                require(not list(server.iterdir()), 'EOF mutated empty server directory')
                require(not list(work.rglob('*')) and not list(Path(environment['HOME']).rglob('*')),
                        'EOF mutated HOME/XDG/CWD')
                print(json.dumps({'implementation': implementation, 'json': machine,
                                  'hiddenOwnerInit': hidden, 'stdin': 'pipe; writer closed before spawn',
                                  'parentAndChildReadEOF': True, 'childIsatty': [False, True, True],
                                  'inputBytesSent': 0, 'outcome': 'CLI exit', 'returncode': status,
                                  'waitidCode': waited.si_code, 'waitidStatus': waited.si_status,
                                  'guardFired': False, 'stdout': outputs[0].decode(),
                                  'stderr': outputs[1].decode(), 'noPromptObserved': True,
                                  'terminalAttributesUnchanged': restored, 'serverDirectoryEmpty': True,
                                  'homeXdgCwdEmpty': True}), flush=True)
    print(json.dumps({'stdinEOFChecks': 8}), flush=True)


def recovery_answer(transcript):
    matches = re.findall(rb'Vault recovery key: ((?:[a-z2-7]{5}-){11}[a-z2-7]{4})', transcript)
    require(len(matches) == 1, 'expected one synthetic recovery delivery; transcript discarded')
    return matches[0] + b'\n'


def vault_public_state(commands, environment, work, server, *, count=1):
    reports = []
    for arguments in [['vaults', 'view'], ['admin', 'storage']]:
        paired = []
        for _, command in commands:
            result = subprocess.run(
                command + ['server', '--server-dir', str(server)] + arguments +
                ['--json', '--non-interactive'], cwd=work, env=environment,
                stdin=subprocess.DEVNULL, capture_output=True, timeout=60)
            require(result.returncode == 0 and result.stderr == b'',
                    'public state prerequisite failed; captured streams discarded')
            envelope = json.loads(result.stdout)
            require(envelope['ok'] is True and envelope['code'] == 'OK',
                    'public state envelope differs')
            paired.append(envelope['data'])
        require(paired[0] == paired[1], 'paired public state prerequisite differs')
        reports.append(paired[0])
    vaults, storage = reports
    require(set(vaults) == {'vaults'} and len(vaults['vaults']) == count,
            'unexpected public vault count')
    require(all(set(vault) == {'vaultId', 'name', 'sequence'} and vault['sequence'] == 1
                for vault in vaults['vaults']), 'genesis vault public fields differ')
    require(sum(vault['name'] == 'existing-genesis' for vault in vaults['vaults']) == 1,
            'expected one existing genesis vault')
    require(set(storage) == {'total', 'unchecked', 'verified', 'missing', 'corrupt',
                             'ciphertextBytes'} and storage['total'] == count and
            storage['ciphertextBytes'] > 0, 'expected one catalogued genesis manifest')
    metadata_uri = (server / 'metadata.sqlite').as_uri() + '?mode=ro'
    with closing(sqlite3.connect(metadata_uri, uri=True)) as database:
        database.execute('PRAGMA query_only=ON')
        catalog = database.execute(
            'SELECT vault_id,object_id,object_type,ciphertext_length,integrity_status '
            'FROM object_catalog ORDER BY vault_id,object_id').fetchall()
        heads = database.execute(
            'SELECT vault_id,current_head_revision_id,current_sequence '
            'FROM server_state ORDER BY vault_id').fetchall()
    require(len(catalog) == len(heads) == count and
            all(row[2] == 'manifest' for row in catalog) and
            all(row[2] == 1 for row in heads), 'genesis public catalog/head projection differs')
    objects = server / 'objects'
    files = [item for item in objects.rglob('*') if item.is_file()]
    require(len(files) == count, 'unexpected extra object or owned storage stage')
    require(not list((objects / '.nanosync-tmp').iterdir()), 'owned storage stage survives')
    require(not list(server.glob('.sync-owner*')), 'server ownership survives command exit')
    inventory = [(str(item.relative_to(objects)), item.stat().st_ino,
                  item.stat().st_size, item.stat().st_mtime_ns) for item in files]
    return {'vaults': vaults, 'storage': storage, 'catalog': catalog, 'heads': heads,
            'objectMetadata': inventory}


def verify_vault_retry(commands, environment, work, server, before, prepared_by):
    global phase
    retry_by, command = next(entry for entry in commands if entry[0] != prepared_by)
    phase = f'vault-retry/{prepared_by}-to-{retry_by}/different-name'
    arguments = ['server', '--server-dir', str(server), 'vaults', 'create', '--json', '--name']
    status, stdout, stderr, transcript, restored = terminal(
        command, arguments + ['different-addition'], environment, work, [])
    message = ('Another vault creation uses this recovery delivery; '
               'retry its name or select a new output file')
    refusal = {'ok': False, 'code': 'OPERATION_FAILED', 'message': message, 'exitCode': 2}
    require(status == 2 and restored and stdout == stderr == b'' and
            transcript == json.dumps(refusal, separators=(',', ':')).encode() + b'\r\n',
            'different-name refusal prerequisite differs; captured streams discarded')
    require(vault_public_state(commands, environment, work, server) == before,
            'different-name refusal changed public state or existing object metadata')

    phase = f'vault-retry/{prepared_by}-to-{retry_by}/same-name'
    status, stdout, stderr, transcript, restored = terminal(
        command, arguments + ['cancelled-addition'], environment, work,
        [(b'Retype vault recovery key to confirm you saved it', recovery_answer)])
    require(status == 0 and stderr == b'' and restored,
            'same-name hidden acknowledgement retry failed; captured streams discarded')
    result = json.loads(stdout)
    require(set(result) == {'ok', 'code', 'data'} and result['ok'] is True and
            result['code'] == 'OK' and set(result['data']) == {'vaultId', 'name'} and
            result['data']['name'] == 'cancelled-addition', 'same-name result differs')
    vault_id = result['data']['vaultId']
    require(re.fullmatch(r'[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}',
                         vault_id) is not None, 'retry vault UUID differs')
    after = vault_public_state(commands, environment, work, server, count=2)
    added = {'vaultId': vault_id, 'name': 'cancelled-addition', 'sequence': 1}
    require(sorted(after['vaults']['vaults'], key=lambda vault: vault['vaultId']) ==
            sorted(before['vaults']['vaults'] + [added], key=lambda vault: vault['vaultId']),
            'retry did not add exactly the requested genesis vault')
    for field in ['catalog', 'heads', 'objectMetadata']:
        require(all(row in after[field] for row in before[field]),
                'retry changed existing public catalog/head or manifest inventory')
    new_catalog = [row for row in after['catalog'] if row[0] == vault_id]
    new_heads = [row for row in after['heads'] if row[0] == vault_id]
    require(len(new_catalog) == len(new_heads) == 1 and new_catalog[0][4] == 'unchecked' and
            new_heads[0][2] == 1, 'added genesis catalog/head identity differs')
    expected_storage = dict(before['storage'])
    expected_storage['total'] += 1
    expected_storage['unchecked'] += 1
    expected_storage['ciphertextBytes'] += new_catalog[0][3]
    require(after['storage'] == expected_storage, 'added genesis storage differs')
    print(json.dumps({'preparedBy': prepared_by, 'retriedBy': retry_by, 'json': True,
                      'differentNameRefused': True, 'refusalPublicStateUnchanged': True,
                      'sameNameHiddenAcknowledgement': True, 'terminalRestored': restored,
                      'addedVault': added, 'existingVaultCatalogHeadManifestPreserved': True,
                      'publicViewsAgree': True, 'storage': after['storage'],
                      'noOwnedStages': True, 'recoveryContinuityTested': False}), flush=True)


def verify_vault_cancel(commands, environment, work, root):
    global phase
    phase = 'vault-cancel/legacy-template-init'
    template = root / 'legacy template'
    template.mkdir(mode=0o700)
    password = secrets.token_hex(24).encode()
    arguments = ['server', '--server-dir', str(template)]
    status, stdout, stderr, transcript, restored = terminal(
        commands[0][1], arguments + ['init', '--json'], environment, work,
        [(b'Owner password', password + b'\n'),
         (b'Confirm owner password', password + b'\n')])
    no_disclosure([stdout, stderr, transcript], [password])
    initialized = {'ok': True, 'code': 'OK', 'data': {
        'initialized': True, 'serverDirectory': str(template)}}
    require(status == 0 and stderr == b'' and restored and
            stdout == json.dumps(initialized, separators=(',', ':')).encode() + b'\n',
            'legacy template initialization prerequisite differs')
    phase = 'vault-cancel/legacy-template-genesis'
    marker = b'Retype vault recovery key to confirm you saved it'
    status, stdout, stderr, transcript, restored = terminal(
        commands[0][1], arguments + ['vaults', 'create', '--name', 'existing-genesis', '--json'],
        environment, work, [(marker, recovery_answer)])
    no_disclosure([stdout, stderr, transcript], [password])
    require(status == 0 and stderr == b'' and restored, 'legacy genesis prerequisite failed')
    result = json.loads(stdout)
    require(result['ok'] is True and result['code'] == 'OK' and
            result['data']['name'] == 'existing-genesis', 'legacy genesis result differs')
    baseline = vault_public_state(commands, environment, work, template)
    require(baseline['vaults']['vaults'][0]['vaultId'] == result['data']['vaultId'],
            'genesis identity differs')
    checked = 0
    retries = []
    for implementation, command in commands:
        for machine in [False, True]:
            phase = f'vault-cancel/{implementation}/{machine}'
            server = root / f'cancel-{implementation}-{machine}'
            shutil.copytree(template, server)
            before = vault_public_state(commands, environment, work, server)
            require(before['vaults'] == baseline['vaults'] and before['catalog'] == baseline['catalog'],
                    'disjoint fixture copy differs')
            observation = {}
            status, stdout, stderr, transcript, restored = terminal(
                command, ['server', '--server-dir', str(server), 'vaults', 'create',
                          '--name', 'cancelled-addition'] + (['--json'] if machine else []),
                environment, work, [(marker, b'\x03')], observation=observation)
            no_disclosure([stdout, stderr, transcript], [password])
            recovery_answer(transcript)  # Validate delivery without retaining or logging its value.
            require(status == 130 and observation['waitidCode'] == os.CLD_EXITED and
                    observation['waitidStatus'] == 130, 'Ctrl-C process outcome differs')
            require(restored and observation['changedAttributeIndices'] == [] and
                    not observation['echoAtKey'] and not observation['echonlAtKey'],
                    'hidden readiness or full terminal restoration differs')
            require(stdout == stderr == b'', 'unexpected piped cancellation output')
            message = 'User force closed the prompt with SIGINT'
            envelope = {'ok': False, 'code': 'INTERRUPTED', 'message': message, 'exitCode': 130}
            suffix = (json.dumps(envelope, separators=(',', ':')) if machine else
                      f'Error [INTERRUPTED]: {message}').encode() + b'\r\n'
            require(transcript.endswith(suffix), 'exact cancellation envelope/suffix differs')
            after = vault_public_state(commands, environment, work, server)
            require(before == after,
                    'cancellation changed public catalog/state or existing object metadata')
            projection = {key: value for key, value in before.items() if key != 'objectMetadata'}
            digest = hashlib.sha256(json.dumps(projection, sort_keys=True).encode()).hexdigest()
            require(not list((root / 'home').rglob('*')) and not list(work.iterdir()),
                    'HOME/XDG/CWD mutation')
            print(json.dumps({'implementation': implementation, 'json': machine, 'inputHex': '03',
                              'exit': status, 'waitidCode': observation['waitidCode'],
                              'waitidStatus': observation['waitidStatus'], 'hiddenReady': True,
                              'terminalRestored': restored, 'exactErrorSuffix': suffix.decode(),
                              'pipedStdout': '', 'pipedStderr': '', 'publicStateUnchanged': True,
                              'publicProjectionSHA256': digest, 'vaults': before['vaults'],
                              'storage': before['storage'], 'noOwnedStages': True}), flush=True)
            checked += 1
            if machine:
                retries.append((server, before, implementation))
    print(json.dumps({'vaultCancellationChecks': checked}), flush=True)
    for server, before, prepared_by in retries:
        verify_vault_retry(commands, environment, work, server, before, prepared_by)
    require(not list((root / 'home').rglob('*')) and not list(work.iterdir()),
            'retry HOME/XDG/CWD mutation')
    print(json.dumps({'vaultReciprocalRetryChecks': len(retries)}), flush=True)


def main():
    global phase
    sigterm = sys.argv[3:] == ['--sigterm']
    ctrl_d = sys.argv[3:] == ['--ctrl-d']
    stdin_eof = sys.argv[3:] == ['--stdin-eof']
    vault_cancel = sys.argv[3:] == ['--vault-cancel']
    require(len(sys.argv) == 3 or sigterm or ctrl_d or stdin_eof or vault_cancel,
            'usage: cli-hidden-pty.py CLI BUN [--sigterm|--ctrl-d|--stdin-eof|--vault-cancel]')
    binary, bun = (Path(argument).resolve() for argument in sys.argv[1:3])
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
        if vault_cancel:
            environment['BUN_RUNTIME_TRANSPILER_CACHE_PATH'] = '0'
            verify_vault_cancel(commands, environment, work, root)
            require(list(prefix.iterdir()) == [cli], 'unexpected copied-prefix files')
        if sigterm:
            verify_sigterm(commands, environment, work, root)
        if ctrl_d:
            # Keep Bun's disposable transpiler cache out of the no-files observation.
            environment['BUN_RUNTIME_TRANSPILER_CACHE_PATH'] = '0'
            verify_ctrl_d(commands, environment, work, root)
            require(list(prefix.iterdir()) == [cli], 'unexpected installed files')
        if stdin_eof:
            verify_stdin_eof(commands, environment, work, root)
            require(list(prefix.iterdir()) == [cli], 'unexpected installed files')
        for implementation, command in (
                [] if sigterm or ctrl_d or stdin_eof or vault_cancel else commands):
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
                    require(implementation != 'native' or b'Initializing server' not in transcript,
                            'native capable-TTY progress changed')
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

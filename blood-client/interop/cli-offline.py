import errno
import fcntl
import hashlib
import http.client
import json
import os
from pathlib import Path
import pty
import secrets
import select
import sqlite3
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import termios
import uuid


binary, bun = map(Path, sys.argv[1:3])
server_selection = sys.argv[3:] == ["--server-selection"]
password_file = sys.argv[3:] == ["--password-file"]
vault_create = sys.argv[3:] == ["--vault-create"]
legacy_state = sys.argv[3:] == ["--legacy-state"]
forward_vault = sys.argv[3:] == ["--forward-vault"]
server_audit = sys.argv[3:] == ["--server-audit"]
server_run = sys.argv[3:] == ["--server-run"]
server_reports = sys.argv[3:] == ["--server-reports"]
prompt_probe = Path(sys.argv[3]) if len(sys.argv) > 3 and not (
    server_selection or password_file or vault_create or legacy_state or forward_vault or
    server_run or server_reports or server_audit
) else None
repository = Path(__file__).resolve().parents[2]


def run(command, arguments, environment, work):
    return subprocess.run(
        command + arguments, cwd=work, env=environment, stdin=subprocess.DEVNULL,
        capture_output=True, timeout=60,
    )


def drain(master):
    output = b""
    while True:
        try:
            block = os.read(master, 65536)
        except OSError as error:
            if error.errno == errno.EIO:
                return output
            raise
        if not block:
            return output
        output += block


def controlling_terminal():
    os.setsid()
    fcntl.ioctl(0, termios.TIOCSCTTY, 0)


def terminal(command, arguments, environment, work, label=None, redirected=False, actions=None):
    master, slave = pty.openpty()
    saved = termios.tcgetattr(slave)
    process = subprocess.Popen(
        command + arguments, cwd=work, env=environment, stdin=slave,
        preexec_fn=controlling_terminal,
        stdout=subprocess.PIPE if redirected or "--json" in arguments else slave,
        stderr=subprocess.PIPE if redirected or "--json" not in arguments else slave,
    )
    transcript = b""
    try:
        consumed = 0
        for marker, answer in actions if actions is not None else ([(label, b"\x03")] if label else []):
            while marker not in transcript[consumed:]:
                ready, _, _ = select.select([master], [], [], 60)
                assert ready, f"prompt did not arrive: {transcript!r}"
                block = os.read(master, 65536)
                assert block, f"prompt stream closed: {transcript!r}"
                transcript += block
            consumed = len(transcript)
            if isinstance(answer, int):
                process.send_signal(answer)
            else:
                os.write(master, answer)
        stdout, stderr = process.communicate(timeout=60)
        require_private(termios.tcgetattr(slave) == saved, "terminal settings were not restored")
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        os.close(slave)
        try:
            transcript += drain(master)
        finally:
            os.close(master)
    return process.returncode, stdout or b"", stderr or b"", transcript


def require_private(condition, message):
    if not condition:
        raise AssertionError(message)


def no_file_disclosure(outputs, value):
    require_private(all(value not in output for output in outputs),
                    "secret disclosure detected; captured streams discarded")


def verify_server_reports(commands, environment, work, root):
    progress = "Preparing server report…\n".encode()
    storage = dict.fromkeys(["total", "unchecked", "verified", "missing", "corrupt", "ciphertextBytes"], 0)
    diagnostics = {
        "storage": storage,
        "retention": dict.fromkeys(["selected", "protected", "notSelected", "deletableRevisions"], 0),
        "gc": {"potential": 0, "eligible": 0, "pending": 0, "graceMs": 86400000},
    }
    storage_body = (b"Total: 0\nUnchecked: 0\nVerified: 0\nMissing: 0\nCorrupt: 0\nCiphertext bytes: 0\n")
    report_bodies = {
        "storage": b"Storage report\n" + storage_body,
        "retention-dry-run": (b"Retention dry run (no changes made)\nSelected: 0\nProtected: 0\n"
                              b"Not selected: 0\nDeletable revisions: 0\n"),
        "gc-dry-run": (b"Garbage collection dry run (no changes made)\nPotential: 0\nEligible: 0\n"
                       b"Pending: 0\nGrace ms: 86400000\n"),
        "scan": (b"Integrity scan batch\nCursor: \nDone: true\nCounts:\n"
                 b"  Verified: 0\n  Missing: 0\n  Corrupt: 0\n"),
        "diagnostics": (b"Server diagnostics\nStorage:\n  Total: 0\n  Unchecked: 0\n  Verified: 0\n"
                        b"  Missing: 0\n  Corrupt: 0\n  Ciphertext bytes: 0\nRetention:\n"
                        b"  Selected: 0\n  Protected: 0\n  Not selected: 0\n  Deletable revisions: 0\n"
                        b"GC:\n  Potential: 0\n  Eligible: 0\n  Pending: 0\n  Grace ms: 86400000\n"),
    }
    password = b"disposable synthetic report fixture password"
    source = root / "synthetic-password"
    with source.open("xb") as stream:
        os.fchmod(stream.fileno(), 0o600)
        stream.write(password + b"\n")
    for implementation, command in zip(["bun", "native"], commands):
        server = root / f"{implementation}-reports"
        server.mkdir(mode=0o700)
        # Both report implementations expect initialized object storage, not a listener.
        (server / "objects").mkdir(mode=0o700)
        local = ["--server-dir", str(server), "--non-interactive"]
        initialized = run(command, ["server", "init", *local,
                          "--password-file", str(source), "--json"], environment, work)
        no_file_disclosure([initialized.stdout, initialized.stderr], password)
        require_private(initialized.returncode == 0 and initialized.stderr == b"" and
                        json.loads(initialized.stdout) == {"ok": True, "code": "OK", "data": {
                            "initialized": True, "serverDirectory": str(server)}},
                        "report fixture init failed")
        for report, expected in [
            ("storage", storage), ("retention-dry-run", diagnostics["retention"]),
            ("gc-dry-run", diagnostics["gc"]),
            ("scan", {"cursor": "", "done": True, "counts": {
                "verified": 0, "missing": 0, "corrupt": 0}}),
            ("diagnostics", diagnostics),
        ]:
            entries = list(server.rglob("*"))
            require_private(len(entries) <= 32 and not any(item.is_symlink() for item in entries) and
                            sum(item.stat().st_size for item in entries if item.is_file()) <= 4 * 1024 * 1024,
                            "report fixture exceeds small owned-state bound")
            require_private(all(item.is_dir() for item in (server / "objects").rglob("*")),
                            "report object fixture contains data; refusing maintenance")
            with sqlite3.connect((server / "metadata.sqlite").as_uri() + "?mode=ro", uri=True) as database:
                database.execute("PRAGMA query_only=ON")
                for table in ["object_catalog", "revisions", "gc_candidates"]:
                    require_private(database.execute(f"SELECT count(*) FROM {table}").fetchone() == (0,),
                                    "report fixture is not empty; refusing maintenance")
            arguments = ["server", "admin", report, *local]
            human = run(command, arguments, environment, work)
            machine = run(command, arguments + ["--json"], environment, work)
            no_file_disclosure([human.stdout, human.stderr, machine.stdout, machine.stderr], password)
            require_private(human.returncode == machine.returncode == 0 and
                            human.stderr == machine.stderr == b"", "report status/stream differs")
            require_private(human.stdout.startswith(progress) and human.stdout.count(progress) == 1,
                            "report progress prefix/count differs")
            body = human.stdout[len(progress):]
            require_private(body == report_bodies[report],
                            "principal report body differs; inspect separately, do not normalize")
            expected_json = json.dumps({"ok": True, "code": "OK", "data": expected}, separators=(",", ":"))
            require_private(machine.stdout == expected_json.encode() + b"\n", "report JSON differs")
            require_private(machine.stdout.count(b"\n") == 1 and b"Preparing" not in machine.stdout,
                            "JSON contains progress/extra output")
            if implementation == "native":
                status, stdout, stderr, transcript = terminal(command, arguments,
                    {**environment, "TERM": "xterm-256color"}, work)
                no_file_disclosure([stdout, stderr, transcript], password)
                require_private(status == 0 and stdout == stderr == b"" and
                                transcript == body.replace(b"\n", b"\r\n"),
                                "native capable terminal changed or emitted progress")
            print(json.dumps({"implementation": implementation, "report": report, "exit": 0,
                              "stdout": human.stdout.decode(), "stderr": "",
                              "jsonStdout": machine.stdout.decode(), "jsonStderr": ""}))
        shutil.rmtree(server)
    source.unlink()
    print("20 ordinary report commands: exact paired bodies, one human stdout progress line, "
          "no JSON/other progress; 5 native capable-TTY checks suppress progress. "
          "Scan limited to empty owned fixture; no listener/services; owned state removed.")


def verify_server_run(commands, environment, work, root):
    for implementation, command in zip(["bun", "native"], commands):
        for machine in [False, True]:
            server = root / f"{implementation}-run-{machine}"
            server.mkdir(mode=0o700)
            source = root / "synthetic-password"
            value = secrets.token_hex(32).encode()
            with source.open("xb") as stream:
                os.fchmod(stream.fileno(), 0o600)
                stream.write(value + b"\n")
            local = ["--server-dir", str(server), "--non-interactive"]
            try:
                initialized = run(command, ["server", "init", *local,
                                  "--password-file", str(source), "--json"], environment, work)
                no_file_disclosure([initialized.stdout, initialized.stderr], value)
                require_private(initialized.returncode == 0 and initialized.stderr == b"",
                                "server-run fixture initialization failed")
                require_private(json.loads(initialized.stdout) == {
                    "ok": True, "code": "OK", "data": {
                        "initialized": True, "serverDirectory": str(server)}}, "init result differs")
            finally:
                source.unlink()
            with socket.socket() as reservation:
                reservation.bind(("127.0.0.1", 0))
                port = reservation.getsockname()[1]
            ready = f"Server listening at http://127.0.0.1:{port}/\n".encode()
            process = subprocess.Popen(
                command + ["server", "run", *local, "--host", "127.0.0.1", "--port", str(port)]
                + (["--json"] if machine else []), cwd=work, env=environment,
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            streams = {process.stdout.fileno(): "stdout", process.stderr.fileno(): "stderr"}
            captured = {"stdout": b"", "stderr": b""}
            stopped = False
            try:
                while streams:
                    readable, _, _ = select.select(list(streams), [], [], 60)
                    require_private(bool(readable), "server-run stream hang guard")
                    for descriptor in readable:
                        block = os.read(descriptor, 65536)
                        if not block:
                            del streams[descriptor]
                            continue
                        captured[streams[descriptor]] += block
                    if not stopped and ready in captured["stderr" if machine else "stdout"]:
                        # The JS fetch callback runs after the caller's synchronous signal registration.
                        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=60)
                        try:
                            connection.request("GET", "/v1/capabilities")
                            response = connection.getresponse()
                            require_private(response.status == 200, "capabilities barrier refused")
                            response.read()
                        finally:
                            connection.close()
                        process.send_signal(signal.SIGTERM)
                        stopped = True
                status = process.wait(timeout=60)
            finally:
                if process.poll() is None:
                    process.kill()
                    process.wait()
                process.stdout.close()
                process.stderr.close()
            no_file_disclosure(list(captured.values()), value)
            result = (b'{"ok":true,"code":"OK","data":{"stopped":true}}\n' if machine
                      else b"Server stopped.\nStopped: true\n")
            expected_out = result if machine else b"Starting server\xe2\x80\xa6\n" + ready + result
            require_private(stopped and status == 0, "readiness/SIGTERM exit differs")
            require_private(captured == {"stdout": expected_out, "stderr": ready if machine else b""},
                            "exact server-run streams differ")
            # A completed HTTP connection may leave TIME_WAIT; test listener absence, not rebinding.
            with socket.socket() as released:
                released.settimeout(60)
                require_private(released.connect_ex(("127.0.0.1", port)) == errno.ECONNREFUSED,
                                "owned listener still reachable after exit")
            shutil.rmtree(server)
            require_private(not server.exists(), "owned server state teardown failed")
            print(json.dumps({"implementation": implementation, "json": machine, "exit": status,
                              "stdout": expected_out.decode(), "stderr": ready.decode() if machine else "",
                              "capabilitiesStatus": 200, "listenerReleased": True, "stateRemoved": True}))


def verify_password_files(commands, environment, work, root):
    # Failure diagnostics must never interpolate captured streams or secret values.
    try:
        no_file_disclosure([b"disclosure-self-check"], b"disclosure-self-check")
    except AssertionError as error:
        require_private("disclosure-self-check" not in str(error), "unsafe disclosure diagnostic")
    else:
        raise AssertionError("disclosure self-check did not refuse")

    checked = 0
    for implementation, command in zip(["bun", "native"], commands):
        for machine in [False, True]:
            cases = [(case, "dumb") for case in ["private", "unsafe-mode", "symlink", "missing"]]
            if not machine:
                cases.append(("private", "xterm-256color"))
            for case, term in cases:
                server = root / f"{implementation}-{machine}-{case}-{term}-server"
                server.mkdir(mode=0o700)
                value = secrets.token_hex(32).encode()
                source = root / "synthetic-input"
                link = root / "synthetic-link"
                # Set exact modes despite umask, only on our freshly O_EXCL-created file.
                mode = 0o640 if case == "unsafe-mode" else 0o600
                with os.fdopen(os.open(source, os.O_WRONLY | os.O_CREAT | os.O_EXCL,
                                       0o600), "wb") as stream:
                    os.fchmod(stream.fileno(), mode)
                    stream.write(value + b"\n")
                try:
                    metadata = source.stat()
                    require_private(metadata.st_uid == os.getuid() and
                                    metadata.st_mode & 0o777 == mode and metadata.st_nlink == 1,
                                    "input fixture metadata differs")
                    arguments = ["server", "init", "--server-dir", str(server),
                                 "--non-interactive"]
                    if machine:
                        arguments.append("--json")
                    if case == "symlink":
                        link.symlink_to(source)
                    if case != "missing":
                        arguments += ["--password-file", str(link if case == "symlink" else source)]
                    try:
                        result = run(command, arguments, {**environment, "TERM": term}, work)
                    except subprocess.TimeoutExpired as error:
                        no_file_disclosure([error.stdout or b"", error.stderr or b""], value)
                        raise AssertionError("password-file child hit hang guard") from None
                    no_file_disclosure([result.stdout, result.stderr], value)
                    success = case == "private"
                    require_private(result.returncode == (0 if success else 2), "exit status differs")
                    if success:
                        envelope = {"ok": True, "code": "OK", "data": {
                            "initialized": True, "serverDirectory": str(server)}}
                        human = f"Initializing server…\nServer initialized.\nInitialized: true\nServer directory: {server}\n"
                        database_path = server / "metadata.sqlite"
                        require_private(database_path.is_file(), "successful init has no metadata")
                        with sqlite3.connect(database_path.as_uri() + "?mode=ro", uri=True) as database:
                            database.execute("PRAGMA query_only=ON")
                            owner = database.execute(
                                "SELECT EXISTS(SELECT 1 FROM accounts WHERE singleton=1)"
                            ).fetchone() == (1,)
                        require_private(owner, "successful init has no owner")
                    else:
                        code = "INPUT_REQUIRED" if case == "missing" else "OPERATION_FAILED"
                        message = "Owner password is required; set NANOSYNC_PASSWORD or supply --password-file <file>."
                        if case != "missing":
                            message = "Secret input must be an owned regular mode-0600 file, at most 4096 bytes."
                            if implementation == "bun":
                                message = "secret file must be owned, regular, mode 0600 and bounded"
                                if case == "symlink":
                                    message = f"ELOOP: too many symbolic links encountered, open '{link}'"
                        envelope = {"ok": False, "code": code, "message": message, "exitCode": 2}
                        human = f"Error [{code}]: {message}\n"
                        require_private(not list(server.iterdir()), "refusal left server state")
                    expected = (json.dumps(envelope, separators=(",", ":")) + "\n").encode()
                    if not machine:
                        expected = human.encode()
                    stdout, stderr = (b"", expected) if machine and not success else (expected, b"")
                    require_private((result.stdout, result.stderr) == (stdout, stderr),
                                    "exact stream/envelope differs")
                    print(json.dumps({"implementation": implementation, "json": machine,
                                      "case": case, "term": term, "status": result.returncode,
                                      "code": envelope["code"], "owner": success,
                                      "refusalDirectoryEmpty": not success,
                                      "noDisclosure": True, "exactStreams": True}))
                    checked += 1
                finally:
                    link.unlink(missing_ok=True)
                    source.unlink(missing_ok=True)
    print(f"Password-file checks: {checked}; disclosure diagnostic self-check passed.")


def private_file_metadata(path):
    info = path.lstat()
    require_private(info.st_uid == os.getuid() and info.st_mode & 0o177777 == 0o100600 and
                    info.st_nlink == 1, "protected fixture file is not private/owned/single-link")
    return (info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_nlink)


def verify_legacy_views(commands, environment, work, server, root, created):
    protected = [server / "metadata.sqlite", server / "pepper.hex", *root.glob("*-recovery")]
    before = {path: private_file_metadata(path) for path in protected}
    expected_vaults = sorted(created, key=lambda vault: vault["name"].lower())
    envelope = {"ok": True, "code": "OK", "data": {"vaults": expected_vaults}}
    machine = (json.dumps(envelope, separators=(",", ":")) + "\n").encode()
    lines = ["Server vaults", "Vaults:"]
    for index, vault in enumerate(expected_vaults, 1):
        lines += [f"  Record {index}:", f"    Vault ID: {vault['vaultId']}",
                  f"    Name: {vault['name']}", f"    Sequence: {vault['sequence']}"]
    human = ("\n".join(lines) + "\n").encode()
    for phase, command in zip(["legacy-before", "blood", "legacy-after"],
                              [commands[0], commands[1], commands[0]]):
        arguments = ["server", "--server-dir", str(server), "--non-interactive", "vaults", "view"]
        for flags, expected in [([], human), (["--json"], machine)]:
            result = run(command, arguments + flags, environment, work)
            require_private((result.returncode, result.stdout, result.stderr) == (0, expected, b""),
                            "legacy-state view exact status/streams differ; output discarded")
            require_private({path: private_file_metadata(path) for path in protected} == before,
                            "protected file presence/identity/permissions differ")
            print(json.dumps({"phase": phase, "json": bool(flags), "exit": 0,
                              "stdout": expected.decode(), "stderr": ""}))
    print("Legacy/Blood/legacy public views agree; protected file identity/permissions agree. "
          "No database bytes/journal preservation or migration claim; no repairs invoked.")


def public_activity(server):
    # Match OwnerMetadataOperations.recentActivity; never select audit details or secret tables.
    metadata = server / "metadata.sqlite"
    private_file_metadata(metadata)
    with sqlite3.connect(metadata.as_uri() + "?mode=ro", uri=True) as database:
        database.execute("PRAGMA query_only=ON")
        database.row_factory = sqlite3.Row
        rows = database.execute(
            "SELECT sequence,event_type AS action,occurred_at_ms AS occurredAtMs,origin,"
            "actor_id AS actorId,target_id AS targetId FROM audit_events WHERE event_type IN "
            "('enrollment.approved','enrollment.denied','device.revoked','vault.created',"
            "'vault.renamed','vault.deleted') ORDER BY sequence DESC LIMIT 100"
        ).fetchall()
        return [dict(row) for row in rows]


def verify_server_audit(commands, environment, work, server, root, created):
    vault = created[0]
    before = public_activity(server)
    require_private(len(before) == 1, "expected exactly one public creation event")
    creation = before[0]
    require_private(type(creation["occurredAtMs"]) is int and
                    0 <= creation["occurredAtMs"] <= 9007199254740991,
                    "creation timestamp is not a baseline timestamp")
    require_private(creation == {"sequence": 1, "action": "vault.created",
                    "occurredAtMs": creation["occurredAtMs"], "origin": "server-local",
                    "actorId": None, "targetId": vault["vaultId"]},
                    "creation public audit projection differs")
    verify_legacy_views(commands, environment, work, server, root, created)
    protected = [server / "metadata.sqlite", server / "pepper.hex",
                 root / "synthetic-password", *root.glob("*-recovery")]
    metadata = {path: private_file_metadata(path) for path in protected}
    name = "audit-renamed-synthetic"
    arguments = ["server", "--server-dir", str(server), "--non-interactive", "vaults",
                 "rename", "--vault", vault["vaultId"], "--name", name, "--json"]
    result = run(commands[1], arguments, environment, work)
    expected = (json.dumps({"ok": True, "code": "OK", "data": {
        "vaultId": vault["vaultId"], "name": name}}, separators=(",", ":")) + "\n").encode()
    require_private((result.returncode, result.stdout, result.stderr) == (0, expected, b""),
                    "rename exact status/streams differ; output discarded")
    require_private({path: private_file_metadata(path) for path in protected} == metadata,
                    "rename changed protected file identity/permissions")
    after = public_activity(server)
    require_private(len(after) == 2 and after[1:] == before,
                    "previous public audit fields/order differ or unexpected row count")
    renamed = after[0]
    require_private(type(renamed["occurredAtMs"]) is int and
                    0 <= renamed["occurredAtMs"] <= 9007199254740991,
                    "rename timestamp is not a baseline timestamp")
    require_private(renamed == {"sequence": creation["sequence"] + 1, "action": "vault.renamed",
                    "occurredAtMs": renamed["occurredAtMs"], "origin": "server-local",
                    "actorId": None, "targetId": vault["vaultId"]},
                    "rename public audit projection differs")
    verify_legacy_views(commands, environment, work, server, root, [{**vault, "name": name}])
    require_private(public_activity(server) == after, "views changed public audit projection")
    print(json.dumps({"mutation": "blood-rename", "exit": 0,
                      "stdout": expected.decode(), "stderr": "", "before": before, "after": after}))
    print("One compatible rename; previous public audit fields preserved, one expected new row. "
          "No full audit retention, release migration, DB/journal or rollback claim.")


def verify_vault_create(commands, environment, work, root, handoff=False, forward=False, audit=False):
    # Never read recovery files or interpolate unverified child output, even on failure.
    password = root / "synthetic-password"
    with password.open("xb") as stream:
        os.fchmod(stream.fileno(), 0o600)
        stream.write(b"disposable vault presentation fixture password\n")
    checked = 0
    implementations = list(zip(["bun", "native"], commands))
    for implementation, command in implementations[:1] if handoff else implementations:
        server = root / (implementation + "-server")
        server.mkdir(mode=0o700)
        created = []
        local = ["server", "--server-dir", str(server), "--non-interactive"]
        initialized = run(command, local + ["init", "--password-file", str(password), "--json"],
                          environment, work)
        envelope = {"ok": True, "code": "OK", "data": {
            "initialized": True, "serverDirectory": str(server)}}
        require_private((initialized.returncode, initialized.stdout, initialized.stderr) ==
                        (0, (json.dumps(envelope, separators=(",", ":")) + "\n").encode(), b""),
                        "vault fixture initialization differs")
        if audit:
            private_file_metadata(password)
            require_private(public_activity(server) == [], "fresh init has unexpected public activity")
        cases = [("create", "dumb"), ("create", "xterm-256color"),
                 ("missing-name", "dumb"), ("missing-recovery", "dumb")]
        for machine in [False] if audit else [False, True]:
            for case, term in cases[:1] if handoff else cases:
                name = f"presentation-{machine}-{case}-{term}"
                recovery = root / f"{implementation}-{machine}-{case}-{term}-recovery"
                require_private(not recovery.exists(), "recovery path is not fresh")
                arguments = local + ["vaults", "create"]
                if case != "missing-name":
                    arguments += ["--name", name]
                if case != "missing-recovery":
                    arguments += ["--recovery-output", str(recovery)]
                if machine:
                    arguments.append("--json")
                before = set(server.rglob("*")) if case != "create" else set()
                creator = commands[1] if forward and machine else command
                if forward and machine:
                    protected = [server / "metadata.sqlite", server / "pepper.hex",
                                 password, *root.glob("*-recovery")]
                    before_create = {path: private_file_metadata(path) for path in protected}
                result = run(creator, arguments, {**environment, "TERM": term}, work)
                if case == "create":
                    metadata = recovery.lstat()
                    require_private(metadata.st_mode & 0o177777 == 0o100600,
                                    "recovery is not a private regular file")
                    if machine:
                        data = json.loads(result.stdout)["data"]
                        identity = data["vaultId"]
                    else:
                        identity = result.stdout.decode().split("Vault ID: ", 1)[1].split("\n", 1)[0]
                    require_private(str(uuid.UUID(identity)) == identity, "public vault ID differs")
                    envelope = {"ok": True, "code": "OK", "data": {
                        "vaultId": identity, "name": name}}
                    created.append({"vaultId": identity, "name": name, "sequence": 1})
                    human = f"Creating vault…\nVault created.\nVault ID: {identity}\nName: {name}\n"
                    status = 0
                else:
                    message = ("Vault name (--name) is required; supply its flag in scripts" if case == "missing-name" else
                               "--recovery-output is required in scripts")
                    envelope = {"ok": False, "code": "INPUT_REQUIRED", "message": message, "exitCode": 2}
                    human = f"Error [INPUT_REQUIRED]: {message}\n"
                    status = 2
                    require_private(not recovery.exists(), "precondition refusal delivered recovery")
                    require_private(set(server.rglob("*")) == before,
                                    "precondition refusal changed server file inventory")
                expected = ((json.dumps(envelope, separators=(",", ":")) + "\n") if machine else human).encode()
                streams = (b"", expected) if machine and status else (expected, b"")
                require_private((result.returncode, result.stdout, result.stderr) ==
                                (status, *streams), "vault create exact streams/status differ")
                print(json.dumps({"implementation": "native" if forward and machine else implementation,
                                  "json": machine, "case": case, "term": term, "status": status,
                                  "exactStreams": True, "recoveryRead": False}))
                if forward:
                    private_file_metadata(recovery)
                    directory = server.lstat()
                    require_private(directory.st_uid == os.getuid() and
                                    directory.st_mode & 0o177777 == 0o40700,
                                    "server directory is not private/owned")
                    if machine:
                        after_create = {path: private_file_metadata(path) for path in protected}
                        require_private(after_create == before_create,
                                        "forward create changed protected file identity/permissions")
                    print(json.dumps({"creator": "blood" if machine else "legacy",
                                      "exit": status, "stdout": expected.decode(), "stderr": ""}))
                    print("Public views: " + ("after Blood create" if machine else "before Blood create"))
                    verify_legacy_views(commands, environment, work, server, root, created)
                checked += 1
        if audit:
            verify_server_audit(commands, environment, work, server, root, created)
        elif handoff:
            require_private(len({vault["vaultId"] for vault in created}) == 2,
                            "legacy-state requires two distinct fresh vaults")
            if not forward:
                verify_legacy_views(commands, environment, work, server, root, created)
    print(f"Vault-create checks: {checked}; recovery contents never read; no listener/services.")


def verify_server_selection(commands, environment, work, root):
    password = root / "password"
    password.write_text("disposable synthetic selection fixture password\n")
    password.chmod(0o600)
    secrets = [password.read_bytes().strip()]
    error = (b'{"ok":false,"code":"INVALID_INPUT",'
             b'"message":"vault name confirmation mismatch","exitCode":2}')
    checked = 0
    identities = set()
    for implementation, command in zip(["bun", "native"], commands):
        server = root / (implementation + "-server")
        server.mkdir(mode=0o700)
        local = ["server", "--server-dir", str(server)]

        def success(arguments):
            result = run(command, local + arguments + ["--json", "--non-interactive"], environment, work)
            assert result.returncode == 0, (arguments, result.returncode, result.stderr)
            envelope = json.loads(result.stdout)
            assert envelope["ok"] is True and envelope["code"] == "OK"
            return envelope["data"]

        success(["init", "--password-file", str(password)])
        for name in ["t41-alpha-keep", "t41-beta-decline"]:
            recovery = root / (implementation + "-" + name + "-recovery")
            success(["vaults", "create", "--name", name, "--recovery-output", str(recovery)])
            secrets.append(recovery.read_bytes().strip())
        before = success(["vaults", "view"])
        vaults = before["vaults"]
        assert [item["name"] for item in vaults] == ["t41-alpha-keep", "t41-beta-decline"]
        server_ids = {item["vaultId"] for item in vaults}
        assert len(server_ids) == 2 and identities.isdisjoint(server_ids)
        identities.update(server_ids)
        # Hash only: evidence must not contain password hashes, wraps, or recovery material.
        state = {str(path.relative_to(server)): hashlib.sha256(path.read_bytes()).hexdigest()
                 for path in server.rglob("*") if path.is_file()}
        refusals = [(0, [], b"\n"), (0, ["--json"], b"No\n"),
                    (1, [], b"\n"), (1, ["--json"], b"\n"),
                    (1, [], b"No\n"), (1, ["--json"], b"No\n")]
        for selected, flags, answer in refusals:
            target = vaults[selected]
            markers = [(f"> {index + 1}) " if implementation == "native" else "❯ ").encode() +
                       vault["name"].encode() for index, vault in enumerate(vaults)]
            actions = [(markers[0], b"\n")]
            if selected:
                # Positive barriers require the selected-row pointer, not a name in the unselected list.
                actions = [(markers[0], b"\x1b[B"), (markers[1], b"\x1b[A"),
                           (markers[0], b"\x1b[B"), (markers[1], b"\n")]
            actions.append((f"Type exact vault name: {target['name']}".encode(), answer))
            status, stdout, stderr, transcript = terminal(
                command, local + ["vaults", "delete"] + flags,
                {**environment, "TERM": "xterm-256color"}, work, actions=actions,
            )
            assert status == 2 and stdout == stderr == b"", (status, stdout, stderr, transcript)
            warning = (f"PERMANENT deletion: {server} / {target['name']} / {target['vaultId']}. "
                       "History, encrypted objects and recovery wraps are destroyed. "
                       "Recovery keys cannot restore data without a server backup. "
                       "Offline clients may have unsynced work. Client files are preserved.").encode()
            assert warning in transcript, transcript
            assert f"Type exact vault name: {vaults[1 - selected]['name']}".encode() not in transcript
            suffix = error if flags else b"Error [INVALID_INPUT]: vault name confirmation mismatch"
            assert transcript.endswith(suffix + b"\r\n"), transcript
            assert all(secret not in transcript for secret in secrets)

            assert success(["vaults", "view"]) == before
            after = {str(path.relative_to(server)): hashlib.sha256(path.read_bytes()).hexdigest()
                     for path in server.rglob("*") if path.is_file()}
            assert after == state, (implementation, state, after)
            print(json.dumps({"implementation": implementation, "json": bool(flags),
                              "answer": answer.decode().strip() or "Enter", "status": status,
                              "stdout": "", "stderr": "", "selectedVault": target,
                              "stateFilesUnchanged": sorted(state), "transcript": transcript.decode()}))
            checked += 1
        if implementation == "native":
            for flags in [[], ["--json"]]:
                for cancellation, expected in [(b"\x03", 130), (signal.SIGTERM, -signal.SIGTERM), (b"\x04", 130)]:
                    status, stdout, stderr, transcript = terminal(
                        command, local + ["vaults", "delete"] + flags,
                        {**environment, "TERM": "xterm-256color"}, work,
                        actions=[(b"> 1) t41-alpha-keep", b"\x1b[B"),
                                 (b"> 2) t41-beta-decline", cancellation)],
                    )
                    require_private(status == expected and stdout == stderr == b"",
                                    "selector cancellation status/stream mismatch")
                    require_private(b"Type exact vault name:" not in transcript,
                                    "cancelled selection reached exact-name confirmation")
                    no_file_disclosure([transcript], secrets[0])
                    require_private(all(secret not in transcript for secret in secrets), "secret disclosure")
            for flags in [[], ["--json"]]:
                status, stdout, stderr, transcript = terminal(
                    command, local + ["vaults", "delete"] + flags,
                    {**environment, "TERM": "xterm-256color"}, work,
                    actions=[(b"> 1) t41-alpha-keep", b"0\n"),
                             (b"Choose one of the listed numbers.", b"2\n"),
                             (b"Type exact vault name: t41-beta-decline", b"No\n")],
                )
                require_private(status == 2 and stdout == stderr == b"" and
                                b"vault name confirmation mismatch" in transcript,
                                "numeric selection/refusal failed")
                require_private(all(secret not in transcript for secret in secrets), "secret disclosure")
            require_private(success(["vaults", "view"]) == before, "cancellation/numeric changed vaults")
            require_private({str(path.relative_to(server)): hashlib.sha256(path.read_bytes()).hexdigest()
                             for path in server.rglob("*") if path.is_file()} == state,
                            "cancellation/numeric changed server bytes")
            print("Native selector: six cancellation/EOF restorations and two numeric retry/refusals passed.")
    print(f"Real server selection/deletion refusals: {checked}; "
          "exact name safeguard, not Yes/No; state byte-identical.")


with tempfile.TemporaryDirectory(prefix="ns-cli-offline-") as scratch:
    root = Path(scratch)
    prefix = root / "installed prefix with spaces"
    (prefix / "bin").mkdir(parents=True)
    cli = prefix / "bin/nanosync"
    shutil.copy2(binary.resolve(), cli)
    cli.chmod(0o700)
    work = root / "outside checkout"
    work.mkdir()
    home = root / "home"
    home.mkdir(mode=0o700)
    client = root / "client"
    client.mkdir(mode=0o700)
    environment = {
        "HOME": str(home), "PATH": str(prefix / "bin"), "TERM": "dumb",
        "XDG_CONFIG_HOME": str(home / "config"), "XDG_STATE_HOME": str(home / "state"),
        "XDG_CACHE_HOME": str(home / "cache"), "XDG_RUNTIME_DIR": str(home / "runtime"),
        "XDG_DATA_HOME": str(home / "data"),
        "NANOSYNC_LEGACY_CLI": "/absent/legacy-nanosync", "NO_COLOR": "1",
    }
    commands = [[str(bun.resolve()), str(repository / "packages/cli/src/main.ts")], [str(cli)]]
    if server_reports:
        try:
            verify_server_reports(commands, environment, work, root)
        except Exception:
            raise SystemExit("Server-report verification failed; captured output discarded.") from None
        print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
        print("Owned input/server/HOME/XDG/prefix scratch removed on exit; children reaped.")
        sys.exit(0)
    if server_run:
        try:
            verify_server_run(commands, environment, work, root)
        except AssertionError as error:
            raise SystemExit(f"Server-run verification failed: {error}; captured output discarded.") from None
        except Exception:
            raise SystemExit("Server-run verification failed; captured output discarded.") from None
        print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
        print("Owned server/input/HOME/XDG/prefix scratch removed on exit; children reaped.")
        sys.exit(0)
    if vault_create or legacy_state or forward_vault or server_audit:
        try:
            verify_vault_create(commands, environment, work, root,
                                handoff=legacy_state or forward_vault or server_audit,
                                forward=forward_vault, audit=server_audit)
        except Exception:
            raise SystemExit("Vault-create/legacy-state verification failed; captured output discarded.") from None
        print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
        print("Private server/recovery/HOME/XDG/prefix scratch removed on exit.")
        sys.exit(0)
    if password_file:
        try:
            verify_password_files(commands, environment, work, root)
        except Exception:
            raise SystemExit("Password-file verification failed; captured output discarded.") from None
        print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
        print("Private input/server/HOME/XDG/prefix scratch removed on exit; no listener/auth activity.")
        sys.exit(0)
    if server_selection:
        try:
            verify_server_selection(commands, environment, work, root)
        except Exception:
            raise SystemExit("Server-selection verification failed; captured output discarded.") from None
        print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
        print("Owned server/HOME/XDG/prefix scratch removed on exit; no listener or deletion invoked.")
        sys.exit(0)
    cases = [
        (["server", "devices", "view"], "INPUT_REQUIRED"),
        (["server", "vaults", "delete"], "INPUT_REQUIRED"),
        (["client", "connections", "add"], "INPUT_REQUIRED"),
        (["client", "status"], "DAEMON_UNAVAILABLE"),
        (["job", "run"], "INPUT_REQUIRED"),
        (["job", "trigger", "build"], "INPUT_REQUIRED"),
        (["desktop"], "DESKTOP_NOT_INSTALLED"),
    ]
    comparisons = 0
    for arguments, code in cases:
        for flags in [[], ["--json"], ["--non-interactive"], ["--json", "--non-interactive"]]:
            invocation = arguments + flags + ["--client-dir", str(client)]
            expected, actual = [run(command, invocation, environment, work) for command in commands]
            assert (actual.returncode, actual.stdout, actual.stderr) == (
                expected.returncode, expected.stdout, expected.stderr,
            ), (invocation, expected, actual)
            assert actual.returncode == 2
            if "--json" in flags:
                assert actual.stdout == b""
                assert json.loads(actual.stderr)["code"] == code
            else:
                assert actual.stderr == b"" and f"Error [{code}]:".encode() in actual.stdout
            comparisons += 1

    for arguments in [["--help"], ["client", "--help", "--json"]]:
        actual = run([str(cli)], arguments, environment, work)
        assert actual.returncode == 0 and actual.stdout.startswith(b"Usage:") and not actual.stderr

    prompts = [
        (["server", "devices", "view"], b"Server directory (--server-dir)"),
        (["client", "connections", "add"], b"Server URL (--url)"),
        (["job", "run"], b"Job group (--group)"),
    ]
    cancellations = 0
    suppressed = 0
    for arguments, label in prompts:
        for flags in [[], ["--json"]]:
            invocation = arguments + flags + ["--client-dir", str(client)]
            for command in commands:
                status, stdout, stderr, transcript = terminal(
                    command, invocation, {**environment, "TERM": "xterm-256color"}, work, label,
                )
                assert status == 130, (command, invocation, status, transcript)
                assert stdout == stderr == b"", (stdout, stderr)
                assert b"INTERRUPTED" in transcript, transcript
                if flags:
                    error = json.loads(transcript[transcript.index(b'{"ok":'):])
                    assert error["ok"] is False and error["exitCode"] == 130
                    assert error == {"ok": False, "code": "INTERRUPTED",
                                     "message": "User force closed the prompt with SIGINT", "exitCode": 130}
                    assert transcript[transcript.index(b'{"ok":'):] == (
                        b'{"ok":false,"code":"INTERRUPTED",'
                        b'"message":"User force closed the prompt with SIGINT","exitCode":130}\r\n'
                    ), transcript
                else:
                    assert transcript.endswith(
                        b"Error [INTERRUPTED]: User force closed the prompt with SIGINT\r\n"
                    ), transcript
                print(json.dumps({"prompt": arguments, "json": bool(flags),
                                  "native": command == commands[1],
                                  "transcript": transcript.decode()}))
                cancellations += 1

                for extra, term, redirected in [
                    (["--non-interactive"], "xterm-256color", False),
                    ([], "dumb", False),
                    ([], "xterm-256color", True),
                ]:
                    status, stdout, stderr, transcript = terminal(
                        command, invocation + extra, {**environment, "TERM": term}, work,
                        redirected=redirected,
                    )
                    assert status == 2, (command, invocation, status, transcript)
                    output = transcript + stdout + stderr
                    assert b"INPUT_REQUIRED" in output, output
                    if flags:
                        assert stdout == b""
                        assert json.loads(transcript + stderr)["code"] == "INPUT_REQUIRED"
                    else:
                        assert stderr == b"" and b"Error [INPUT_REQUIRED]:" in output
                    suppressed += 1

    if prompt_probe:
        probe_commands = [
            [str(bun.resolve()), str(repository / "blood-client/interop/cli-prompts.ts")],
            [str(prompt_probe.resolve())],
        ]
        terminal_environment = {**environment, "TERM": "xterm-256color"}
        for mode in ["text", "default", "confirm", "choose", "empty"]:
            for flags in [["--non-interactive"], ["--non-interactive", "--json"]]:
                expected, actual = [
                    run(command, [mode] + flags, environment, work) for command in probe_commands
                ]
                assert (actual.returncode, actual.stdout, actual.stderr) == (
                    expected.returncode, expected.stdout, expected.stderr,
                ), (mode, flags, expected, actual)
                assert actual.returncode == 2
        print("Public non-secret noninteractive checks: 10 exact oracle comparisons.")
        ordinary = [
            ("text", b"Fixture text", b"hello world\n", b'"hello world"'),
            ("text", b"Fixture text", b"\n", b'""'),
            ("default", b"Fixture text", b"\n", b'"fallback"'),
            ("default", b"Fixture text", b"override\n", b'"override"'),
            ("confirm", b"Continue?", b"\n", b"false"),
            ("confirm", b"Continue?", b"y\n", b"true"),
            ("confirm", b"Continue?", b"YES\n", b"true"),
            ("confirm", b"Continue?", b"ye\n", b"true"),
            ("confirm", b"Continue?", b" YeS \n", b"true"),
            ("confirm", b"Continue?", b"n\n", b"false"),
            ("confirm", b"Continue?", b"no\n", b"false"),
            ("choose", b"Choose item", b"2\n", b'"beta"'),
        ]
        checked = 0
        for mode, marker, answer, expected in ordinary:
            for flags in [[], ["--json"]]:
                for command in probe_commands:
                    status, stdout, stderr, transcript = terminal(
                        command, [mode] + flags, terminal_environment, work,
                        actions=[(marker, answer)],
                    )
                    result = b"RESULT " + expected + (b"\n" if flags else b"\r\n")
                    assert status == 0 and stderr == b"", (mode, command, status, stderr, transcript)
                    assert (stdout == result and result not in transcript) if flags else (
                        stdout == b"" and transcript.endswith(result)
                    ), (mode, command, stdout, transcript)
                    checked += 1
        for flags in [[], ["--json"]]:
            for command, answer in zip(probe_commands, [b"\x15y\n", b"y\n"]):
                status, stdout, stderr, transcript = terminal(
                    command, ["confirm"] + flags, terminal_environment, work,
                    actions=[(b"Continue?", b"maybe\n"), (b'You must answer with "Yes" or "No"', answer)],
                )
                result = b"RESULT true" + (b"\n" if flags else b"\r\n")
                assert status == 0 and stderr == b""
                assert stdout == result if flags else stdout == b"" and transcript.endswith(result)
                checked += 1

        # The same public selection contract, using each implementation's existing UI.
        for flags in [[], ["--json"]]:
            for command, answer in zip(probe_commands, [b"\x1b[B\n", b"2\n"]):
                status, stdout, stderr, transcript = terminal(
                    command, ["choose"] + flags, terminal_environment, work,
                    actions=[(b"Choose item", answer)],
                )
                result = b'RESULT "beta"' + (b"\n" if flags else b"\r\n")
                assert status == 0 and stderr == b""
                assert stdout == result if flags else stdout == b"" and transcript.endswith(result)
                checked += 1

        for flags in [[], ["--json"]]:
            for command in probe_commands:
                status, stdout, stderr, transcript = terminal(
                    command, ["empty"] + flags, terminal_environment, work,
                )
                error = (
                    b'{"ok":false,"code":"NOT_FOUND","message":"No fixture choices","exitCode":2}\r\n'
                    if flags else b"Error [NOT_FOUND]: No fixture choices\r\n"
                )
                assert (status, stdout, stderr, transcript) == (2, b"", b"", error)
                checked += 1

        # Native EOF and SIGTERM share EINTR, but neither may claim a SIGINT occurred.
        for flags in [[], ["--json"]]:
            for answer in [b"\x04", signal.SIGTERM]:
                status, stdout, stderr, transcript = terminal(
                    probe_commands[1], ["text"] + flags, terminal_environment, work,
                    actions=[(b"Fixture text", answer)],
                )
                assert status == 130 and stdout == stderr == b""
                error = (
                    b'{"ok":false,"code":"INTERRUPTED",'
                    b'"message":"User force closed the prompt","exitCode":130}\r\n'
                    if flags else b"Error [INTERRUPTED]: User force closed the prompt\r\n"
                )
                assert transcript == b"Fixture text: " + error, transcript
                checked += 1
        print(f"Public non-secret prompt checks: {checked} (including 4 native-only EOF/SIGTERM guards).")

    assert list((prefix / "bin").iterdir()) == [cli]
    assert not (client / "daemon/control.sock").exists()
    assert not (home / "config").exists()
    print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
    print(f"Offline: {comparisons} exact oracle comparisons, 2 installed help checks; "
          f"PTY: {cancellations} prompt cancellations, {suppressed} suppressed prompts.")
    print("Only nanosync on native PATH; no daemon/server/account/service started; scratch removed on exit.")

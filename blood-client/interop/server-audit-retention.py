"""One disposable legacy/Blood password-success retention pair; never emit captured streams."""
import base64
from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
import select
import shutil
import signal
import socket
import sqlite3
import stat
import subprocess
import sys
import tempfile


FUTURE = 8_640_000_000_000_000
TARGET = "11111111-1111-4111-8111-111111111111"
ACTOR = "22222222-2222-4222-8222-222222222222"
SEEDED = [
    (3, "vault.renamed", FUTURE, "browser", ACTOR, TARGET),
    (2, "vault.created", FUTURE, "server-local", None, TARGET),
    (1, "vault.deleted", 0, "server-local", None, TARGET),
]
AUDIT_SQL = (
    "SELECT sequence,event_type AS action,occurred_at_ms AS occurredAtMs,"
    "origin,actor_id AS actorId,target_id AS targetId "
    "FROM audit_events ORDER BY sequence DESC"
)
PHASE = "preflight"


def private(path, directory=False):
    info = path.lstat()
    expected = (stat.S_IFDIR | 0o700) if directory else (stat.S_IFREG | 0o600)
    assert info.st_mode == expected and info.st_uid == os.getuid()
    assert directory or info.st_nlink == 1
    return info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_nlink


@contextmanager
def database(server, writable=False):
    path = server / "metadata.sqlite"
    private(server, True)
    private(path)
    connection = sqlite3.connect(f"file:{path}?mode={'rw' if writable else 'ro'}", uri=True)
    try:
        connection.execute("PRAGMA foreign_keys=ON")
        if not writable:
            connection.execute("PRAGMA query_only=ON")
        yield connection
    finally:
        connection.close()


def snapshot(server):
    with database(server) as connection:
        schema = connection.execute("SELECT * FROM sqlite_master ORDER BY type,name").fetchall()
        tables = connection.execute(
            "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
        ).fetchall()
        # Values stay in memory for equality only; no dumps, hashes or exception payloads.
        state = {name: connection.execute(f'SELECT * FROM "{name}" ORDER BY rowid').fetchall()
                 for (name,) in tables
                 if name not in {"audit_events", "password_sessions", "sqlite_sequence"}}
        sequences = connection.execute("SELECT * FROM sqlite_sequence ORDER BY name").fetchall()
        audit = connection.execute(AUDIT_SQL).fetchall()
        sessions = connection.execute(
            "SELECT principal_id,device_id,created_at_ms,expires_at_ms,length(token_digest) "
            "FROM password_sessions"
        ).fetchall()
    return schema, state, sequences, audit, sessions


def validate_retained(rows, created):
    assert type(created) is int and 31_536_000_000 < created < FUTURE - 31_536_000_000
    assert rows == [(4, "login.success", created, "server-local", None, None)] + SEEDED[:2]


def selfcheck():
    created = 1_790_640_000_000
    good = [(4, "login.success", created, "server-local", None, None)] + SEEDED[:2]
    validate_retained(good, created)
    bad = [good + [SEEDED[2]], good[:-1], list(reversed(good))]
    for column in range(6):
        changed = list(good)
        row = list(changed[1])
        row[column] = "incorrect"
        changed[1] = tuple(row)
        bad.append(changed)
    for rows in bad:
        try:
            validate_retained(rows, created)
        except AssertionError:
            continue
        raise AssertionError("verifier accepted a changed retained projection")


def command(cli, arguments, environment, work):
    result = subprocess.run(
        cli + arguments + ["--non-interactive", "--json"], cwd=work, env=environment,
        stdin=subprocess.DEVNULL, capture_output=True, timeout=60,
    )
    assert result.returncode == 0
    return json.loads(result.stdout)


@contextmanager
def serving(cli, server, environment, work):
    with socket.socket() as reserve:
        reserve.bind(("127.0.0.1", 0))
        port = reserve.getsockname()[1]
    child = subprocess.Popen(
        cli + ["server", "run", "--server-dir", str(server), "--host", "127.0.0.1",
               "--port", str(port), "--json", "--non-interactive"],
        cwd=work, env=environment, stdin=subprocess.DEVNULL,
        stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    try:
        marker = f"Server listening at http://127.0.0.1:{port}/\n".encode()
        captured = b""
        while marker not in captured:
            readable, _, _ = select.select([child.stderr], [], [], 60)
            assert readable, "readiness guard expired"
            block = os.read(child.stderr.fileno(), 4096)
            assert block and len(captured) + len(block) < 16384
            captured += block
        yield port
    finally:
        if child.poll() is None:
            child.send_signal(signal.SIGTERM)
        try:
            child.communicate(timeout=60)
        except subprocess.TimeoutExpired:
            child.kill()
            child.communicate()
            raise AssertionError("shutdown guard expired") from None
        assert child.returncode == 0


def request(port, path, body=None):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=60)
    try:
        payload = None if body is None else json.dumps(body)
        connection.request("GET" if body is None else "POST", path, payload,
                           {} if body is None else {"Content-Type": "application/json"})
        response = connection.getresponse()
        assert response.status == 200
        return json.loads(response.read(16384))
    finally:
        connection.close()


def run_pair(binary, bun, work):
    global PHASE
    repository = Path(__file__).resolve().parents[2]
    legacy = [str(bun), "run", str(repository / "packages/cli/src/main.ts")]
    prefix = work / "copied prefix with spaces"
    prefix.mkdir(mode=0o700)
    copied = prefix / "nanosync"
    shutil.copyfile(binary, copied)
    copied.chmod(0o700)
    native = [str(copied)]
    home = work / "home"
    home.mkdir(mode=0o700)
    environment = {"HOME": str(home), "PATH": "/absent", "LC_ALL": "C.UTF-8"}
    if "LD_LIBRARY_PATH" in os.environ:
        environment["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]
    for name in ("CONFIG", "CACHE", "DATA", "STATE", "RUNTIME"):
        directory = home / name.lower()
        directory.mkdir(mode=0o700)
        environment[f"XDG_{name}_HOME" if name != "RUNTIME" else "XDG_RUNTIME_DIR"] = str(directory)
    password = "disposable audit retention fixture"
    password_file = work / "password"
    descriptor = os.open(password_file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w") as stream:
        stream.write(password + "\n")
    private(password_file)
    original = work / "original"
    PHASE = "legacy owner setup"
    initialized = command(legacy, ["server", "init", "--server-dir", str(original),
                                   "--password-file", str(password_file)], environment, work)
    assert initialized == {"ok": True, "code": "OK", "data": {
        "initialized": True, "serverDirectory": str(original)}}
    # Normal legacy startup provisions its bootstrap file before measured copies are made.
    with serving(legacy, original, environment, work) as port:
        assert request(port, "/v1/health") == {"protocolVersion": 1, "status": "ok"}
    assert snapshot(original)[3:] == ([], [])

    for label, cli in (("legacy", legacy), ("blood", native)):
        PHASE = label + " stopped synthetic seed"
        server = work / label
        shutil.copytree(original, server)
        private(server, True)
        with database(server, writable=True) as connection:
            assert connection.execute("SELECT count(*) FROM audit_events").fetchone() == (0,)
            connection.executemany(
                "INSERT INTO audit_events(sequence,event_type,occurred_at_ms,origin,actor_id,"
                "target_id,details_json) VALUES(?,?,?,?,?,?,'{}')", reversed(SEEDED))
            connection.commit()
        before = snapshot(server)
        assert before[2:] == ([("audit_events", 3)], SEEDED, [])
        protected = {name: private(server / name) for name in
                     ("metadata.sqlite", "pepper.hex", "bootstrap.hex")}
        secret_metadata = {name: ((server / name).stat().st_size, (server / name).stat().st_mtime_ns)
                           for name in ("pepper.hex", "bootstrap.hex")}
        PHASE = label + " idle and public read"
        with serving(cli, server, environment, work) as port:
            assert snapshot(server) == before
            assert request(port, "/v1/health") == {"protocolVersion": 1, "status": "ok"}
            assert request(port, "/v1/capabilities")["protocolVersions"] == [1]
            assert snapshot(server) == before

            PHASE = label + " ordinary password success"
            login = request(port, "/v1/auth/password", {"protocolVersion": 1, "password": password})
            assert set(login) == {"protocolVersion", "status", "sessionToken", "expiresAtMs"}
            assert login["protocolVersion"] == 1 and login["status"] == "authenticated"
            token = login["sessionToken"]
            assert len(token) == 43 and len(
                base64.b64decode(token + "=", altchars=b"-_", validate=True)) == 32

        PHASE = label + " stopped state and legacy reopen"
        after = snapshot(server)
        assert after[:2] == before[:2]
        assert after[2] == [("audit_events", 4)]

        principal = before[1]["accounts"][0][1]
        assert len(after[4]) == 1
        session = after[4][0]
        created = session[2]
        assert session == (principal, None, created, created + 600_000, 32)
        assert login["expiresAtMs"] == created + 600_000
        validate_retained(after[3], created)

        assert command(legacy, ["server", "vaults", "view", "--server-dir", str(server)],
                       environment, work) == {"ok": True, "code": "OK", "data": {"vaults": []}}
        assert snapshot(server) == after
        assert {name: private(server / name) for name in protected} == protected
        assert {name: ((server / name).stat().st_size, (server / name).stat().st_mtime_ns)
                for name in secret_metadata} == secret_metadata

        print(json.dumps({"implementation": label, "publicReadNoPrune": True,
                          "passwordSuccess": True, "oldPruned": True,
                          "retainedExactSixFields": True, "sequenceOrder": [4, 3, 2],
                          "otherTablesUnchanged": True, "legacyReopenUnchanged": True}))


def main():
    global PHASE
    selfcheck()
    assert len(sys.argv) == 3
    binary, bun = map(Path, sys.argv[1:])
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="ns-audit-retention-") as temporary:
        work = Path(temporary)
        private(work, True)
        run_pair(binary, bun, work)
        PHASE = "teardown"
    assert not work.exists()
    print("retention pair passed; disposable state removed")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print(f"retention gate failed in phase: {PHASE}; captured streams discarded", file=sys.stderr)
        sys.exit(1)

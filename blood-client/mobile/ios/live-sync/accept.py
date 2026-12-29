#!/usr/bin/env python3
import argparse
import base64
import hashlib
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import select
import shlex
import signal
import socket
import sqlite3
import subprocess
import tempfile
import time
import uuid
from contextlib import contextmanager

SOURCE = Path(__file__).resolve().parent
MACHINE = "minibox-one"
PEER = "firesquid@minibox-one.trex-city.ts.net"
REMOTE = ["hc", "exec", "--on", MACHINE, "--"]
REMOTE_IN = ["hc", "exec", "-i", "--on", MACHINE, "--"]
SSH = ["ssh", "-F", str(Path.home() / ".ssh/herdr-onboard/config"),
       "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10"]
BUNDLE = "org.nanosync.blood.livesync"
REVISION = "17ba30c9-a7e4-4788-96a6-52c57155a865"
DIGEST = "a8bf8f2229356e05220eee08a9b53a8b625bbad6083d700be0aac1a5fed1f567"
WRITER_EDIT = "ddc9a878-bdeb-43b3-a971-d70def61769e"
READER_EDIT = "b9c72cf4-36eb-43c0-b2e3-cf53f9eae941"
FILENAME = "Étage.bin"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def output(args, *, data=None, timeout=35):
    result = subprocess.run(args, input=data, capture_output=True, timeout=timeout, check=True)
    return result.stdout


def owner(root, operation, payload):
    wire = json.dumps({"operation": operation, "input": payload}).encode()
    command = REMOTE_IN + [f"{root}/server", "--disposable-owner", f"{root}/state"]
    return json.loads(output(command, data=wire))


def shutdown(root, terminal):
    record = json.loads(output(["hc", "get", terminal]))
    if record["state"] == "live":
        program = """import os, pathlib, signal, sys
pid = int(sys.argv[1])
descriptor = os.pidfd_open(pid)
try:
    if pathlib.Path(f'/proc/{pid}/exe').readlink() != pathlib.Path(sys.argv[2]):
        sys.exit(1)
    signal.pidfd_send_signal(descriptor, signal.SIGTERM)
finally:
    os.close(descriptor)
"""
        output(REMOTE_IN + ["python3", "-", str(record["pid"]), f"{root}/server"], data=program.encode())
    result = json.loads(output(["hc", "wait", terminal, "--timeout", "15"]))
    require(result["reason"] == "exit" and result["exit_code"] == 0, "server did not exit 0")
    output(REMOTE + ["test", "!", "-e", f"{root}/state/.sync-owner"])
    output(["hc", "rm", terminal])
    print(f"CLEANUP server={terminal} pid={record['pid']} exited 0; lease released", flush=True)


@contextmanager
def server(tools):
    root = output(REMOTE + ["mktemp", "-d", "/tmp/nanosync-ios-sync.XXXXXXXX"]).decode().strip()
    require(re.fullmatch(r"/tmp/nanosync-ios-sync\.[A-Za-z0-9]{8}", root), "unexpected fixture root")
    terminal = None
    port = None
    try:
        output(REMOTE + ["cp", f"{tools}/server", f"{tools}/nanosync", root])
        output(REMOTE + [f"{root}/server", "--disposable-init", f"{root}/state"])
        password = secrets.token_urlsafe(36)
        setup = owner(root, "setup", {"protocolVersion": 1, "password": password})
        require(setup["status"] == "sealed", "setup")
        create = REMOTE + [f"{root}/nanosync", "server", "vaults", "create", "--server-dir",
                           f"{root}/state", "--name", "iOS shared proof", "--recovery-output",
                           f"{root}/recovery.key", "--json", "--non-interactive"]
        vault = json.loads(output(create))["data"]["vaultId"]
        terminal = json.loads(output(["hc", "run", "--on", MACHINE, "--json", "--bg", "--no-notify",
                                      "--name", "ios-shared-proof-server", "--", f"{root}/server",
                                      "--disposable-existing", f"{root}/state", "--port", "0"]))["address"]
        output(["hc", "wait", terminal, "--output", "http://127.0.0.1:", "--timeout", "15"])
        announcement = output(["hc", "read", "--lines", "20", terminal]).decode()
        match = re.search(r"^http://127\.0\.0\.1:([1-9][0-9]{0,4})\s*$", announcement, re.M)
        require(match and int(match[1]) <= 65535, "missing IPv4 server port")
        port = int(match[1])
        print(f"READY isolated Blood server {terminal} {root} port={port}", flush=True)
        yield root, vault, password, port
    finally:
        if terminal is not None:
            shutdown(root, terminal)
        output(REMOTE + ["rm", "-rf", "--", root])
        output(REMOTE + ["test", "!", "-e", root])
        print(f"CLEANUP removed {root}", flush=True)
        if port is not None:
            probe = ("import socket, sys\n"
                     "with socket.socket(socket.AF_INET) as check:\n"
                     "    sys.exit(check.connect_ex(('127.0.0.1', int(sys.argv[1]))) == 0)\n")
            output(REMOTE_IN + ["python3", "-", str(port)], data=probe.encode())
            print(f"CLEANUP Linux port={port} closed", flush=True)


@contextmanager
def forward(work, remote_port):
    with socket.socket(socket.AF_INET) as reserved:
        reserved.bind(("127.0.0.1", 0))
        local = reserved.getsockname()[1]
    control = str(work / "ssh-control")
    flags = SSH + ["-M", "-S", control, "-fN", "-o", "ExitOnForwardFailure=yes", "-o", "ControlPersist=no",
                   "-o", "GatewayPorts=no", "-L", f"127.0.0.1:{local}:127.0.0.1:{remote_port}"]
    output(flags + [PEER])
    try:
        require(request(local, "/v1/health") == {"protocolVersion": 1, "status": "ok"}, "health")
        print(f"READY strict IPv4 SSH loopback Mac={local} Linux={remote_port}", flush=True)
        yield local, control
    finally:
        output(SSH + ["-S", control, "-O", "exit", PEER])
        with socket.socket(socket.AF_INET) as check:
            require(check.connect_ex(("127.0.0.1", local)) != 0, "Mac forward still listening")
        print(f"CLEANUP closed SSH forward port={local}", flush=True)


def request(port, path, body=None, *, token=None, vault=None, expected=200):
    connection = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"
    if token is not None:
        headers["Authorization"] = "Bearer " + token
    if vault is not None:
        headers["X-Nanosync-Vault-Id"] = vault
    try:
        connection.request("GET" if body is None else "POST", path,
                           body=None if body is None else json.dumps(body).encode(), headers=headers)
        result = connection.getresponse()
        require(result.status == expected,
                f"fixture route {path} returned {result.status}, expected {expected}")
        raw = result.read(8193)
        require(len(raw) <= 8192, "unexpected fixture reply length")
        return json.loads(raw)
    finally:
        connection.close()


def enroll(root, port, password, name, *, platform="ios", owner_action=owner):
    session = request(port, "/v1/auth/password", {"protocolVersion": 1, "password": password})
    require(session["status"] == "authenticated", "password session")
    token = session["sessionToken"]
    require(re.fullmatch(r"[A-Za-z0-9_-]{43}", token), "session shape")
    identity = str(uuid.uuid4())
    enrollment = dict(protocolVersion=1, deviceId=identity, displayName=name, platform=platform,
                      clientVersion="1", fingerprint=secrets.token_urlsafe(32))
    pending = request(port, "/v1/auth/enrollments", enrollment, token=token, expected=202)
    require(pending["deviceId"] == identity and pending["status"] == "pending", "pending enrollment")
    records = owner_action(root, "pending", {})
    require(len(records) == 1 and records[0]["deviceId"] == identity
            and records[0]["platform"] == platform, "owner pending device mismatch")
    owner_action(root, "decide", {"protocolVersion": 1, "deviceId": identity, "decision": "approve"})
    approved = request(port, "/v1/auth/enrollments", enrollment, token=token)
    require(approved["deviceId"] == identity and approved["status"] == "approved", "approval replay")
    return {"device": identity, "token": token}


def recovery(control, path):
    program = """import os, stat, sys
path = sys.argv[1]
fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC | os.O_NONBLOCK)
try:
    info = os.fstat(fd)
    if (not stat.S_ISREG(info.st_mode) or stat.S_IMODE(info.st_mode) != 0o600
            or info.st_uid != os.geteuid() or info.st_nlink != 1 or info.st_size != 71):
        sys.exit(1)
    os.unlink(path)
    if os.fstat(fd).st_nlink != 0:
        sys.exit(1)
    sys.stdout.buffer.write(os.read(fd, 72))
finally:
    os.close(fd)
"""
    consume = shlex.join(["python3", "-", path])
    raw = output(SSH + ["-S", control, "-T", PEER, consume], data=program.encode())
    require(re.fullmatch(rb"(?:[a-z2-7]{5}-){11}[a-z2-7]{4}\n", raw), "private recovery input shape")
    return raw[:-1]


@contextmanager
def simulator(work):
    devices = work / "devices"
    devices.mkdir()
    sim = ["xcrun", "simctl", "--set", devices]
    create = sim + ["create", "Nanosync Live Sync Proof", "com.apple.CoreSimulator.SimDeviceType.iPhone-17",
                    "com.apple.CoreSimulator.SimRuntime.iOS-27-2"]
    udid = output(create).decode().strip()
    try:
        output(sim + ["bootstatus", udid, "-b"], timeout=180)
        output(sim + ["install", udid, work / "NanosyncLiveSync.app"], timeout=60)
        print(f"OWNED iOS 27.2 simulator {udid}", flush=True)
        yield sim, udid, (devices / udid).resolve(strict=True)
    finally:
        listing = json.loads(output(sim + ["list", "devices", "-j"]))
        if any(device["udid"] == udid and device["state"] != "Shutdown"
               for group in listing["devices"].values() for device in group):
            output(sim + ["shutdown", udid], timeout=60)
        output(sim + ["delete", udid], timeout=60)
        require(not any(json.loads(output(sim + ["list", "devices", "-j"]))["devices"].values()),
                "owned simulator set not empty")
        print(f"CLEANUP deleted {udid}; device set empty", flush=True)


def launch(sim, udid, phase, port, *, at_barrier=None):
    command = sim + ["launch", "--console-pty", "--terminate-running-process", udid, BUNDLE,
                     str(phase), str(port)]
    if at_barrier is not None:
        app = Path(output(sim + ["get_app_container", udid, BUNDLE, "app"]).decode().strip())
        return stop_after_accept(command, app / "NanosyncLiveSync", at_barrier)
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120)
    lines = result.stdout.decode(errors="replace").splitlines()
    if phase < 3:
        chunk_pair = r"([a-f0-9]{64},[a-f0-9]{64})"
        pattern = rf"PASS phase={phase} pid=([1-9][0-9]*) chunks={chunk_pair} sha256={DIGEST}"
    else:
        pattern = rf"PASS scenario={phase} pid=([1-9][0-9]*)"
    matches = [match for line in lines if (match := re.fullmatch(pattern, line))]
    advances = [match for line in lines if (match := re.fullmatch(
        rf"ADVANCE phase={phase} pid=([1-9][0-9]*) sha256=([a-f0-9]{{64}})", line))]
    failure = r"FAIL (?:input|namespace|locked|bytes|recovery|transport|native|(?:io|anchor|blood)\([-0-9, ]+\))"
    for line in lines:
        if re.fullmatch(failure, line):
            print(f"phase={phase} {line}", flush=True)
    if phase in (3, 4):
        require(len(advances) == 1, f"phase {phase} did not reach the one advance checkpoint")
        print(advances[0][0], flush=True)
    elif phase == 9:
        require(len(advances) <= 1, "duplicate recovery advance")
        if advances:
            print(advances[0][0], flush=True)
    else:
        require(not advances, "unexpected advance checkpoint")
    if phase == 3:
        require(not matches, "interrupted pass returned")
        pid = int(advances[0][1])
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            print(f"STOPPED pid={pid} before advance send; simctl status={result.returncode}", flush=True)
        else:
            raise RuntimeError("interrupted app process still exists")
        return advances[0].groups()
    require(result.returncode == 0 and len(matches) == 1, f"phase {phase} failed (simctl {result.returncode})")
    print(matches[0][0], flush=True)
    if advances:
        require(advances[0][1] == matches[0][1], "replay process mismatch")
        return advances[0].groups()
    return matches[0].groups()


def accepted_marker(stream):
    deadline = time.monotonic() + 120
    pending = b""
    pattern = rb"^POST_ACCEPT phase=8 pid=([1-9][0-9]*) sha256=([a-f0-9]{64})\r?$"
    while time.monotonic() < deadline:
        ready, _, _ = select.select([stream], [], [], max(0, deadline - time.monotonic()))
        if not ready:
            break
        chunk = os.read(stream.fileno(), 4096)
        require(chunk, "app console closed before the post-accept barrier")
        pending += chunk
        *lines, pending = pending.split(b"\n")
        for line in lines:
            if match := re.fullmatch(pattern, line):
                return match[1].decode(), match[2].decode()
        require(len(pending) <= 8192, "oversized app console line")
    raise RuntimeError("timed out waiting for the post-accept barrier")


def stop_after_accept(command, executable, at_barrier):
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as console:
        try:
            pid, digest = accepted_marker(console.stdout)
            print(f"POST_ACCEPT phase=8 pid={pid} sha256={digest}", flush=True)
            verified = at_barrier(digest)
            require(console.poll() is None, "console exited while verifying accepted revision")
            running = Path(output(["ps", "-ww", "-p", pid, "-o", "comm="]).decode().strip())
            require(running.resolve() == executable.resolve(), "barrier PID is not the owned app")
            os.kill(int(pid), signal.SIGKILL)
            tail, _ = console.communicate(timeout=15)
            require(not re.search(rb"^PASS scenario=8 ", tail, re.M), "interrupted pass returned")
            try:
                os.kill(int(pid), 0)
            except ProcessLookupError:
                print(f"STOPPED pid={pid} after native reply, before engine delivery; "
                      f"simctl status={console.returncode}", flush=True)
            else:
                raise RuntimeError("interrupted app process still exists")
            return pid, digest, verified
        finally:
            if console.poll() is None:
                console.kill()


def transfer(sim, udid, guest, root, vault, password, port, control, conflict_recovery, *, post_accept=False):
    writer = enroll(root, port, password, "iOS proof writer")
    reader = enroll(root, port, password, "iOS proof reader")
    reply = request(port, "/v1/recovery-wrap", token=reader["token"], vault=vault)
    require(set(reply) == {"protocolVersion", "recoveryWrap"} and reply["protocolVersion"] == 1,
            "wrap shape")
    location = output(sim + ["get_app_container", udid, BUNDLE, "data"]).decode().strip()
    container = Path(location).resolve(strict=True)
    require(container.is_dir() and container.is_relative_to(guest), "app container outside owned simulator")
    payload = dict(vault=vault, writer=writer, reader=reader,
                   recovery=base64.b64encode(recovery(control, f"{root}/recovery.key")).decode(),
                   wrap=base64.b64encode(json.dumps(reply["recoveryWrap"]).encode()).decode())
    wire = bytearray(json.dumps(payload).encode())
    del payload
    path = container / ".live-sync-bootstrap"
    pids = set()

    def run_phase(phase, *, at_barrier=None):
        descriptor = os.open(path, os.O_WRONLY | os.O_NOFOLLOW | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(descriptor, "wb") as secret:
            secret.write(wire)
        try:
            pid, *result = launch(sim, udid, phase, port, at_barrier=at_barrier)
            require(not path.exists(), "one-shot bootstrap still present")
            require(pid not in pids, "expected a fresh app process")
            pids.add(pid)
            return result
        finally:
            path.unlink(missing_ok=True)

    def query(route):
        return request(port, route, token=reader["token"], vault=vault)

    try:
        checks = [run_phase(phase)[0] for phase in range(3)]
        require(len(set(checks)) == 1, "reopen mismatch")
        head = query("/v1/head")
        require(head["sequence"] == 2 and head["revisionId"] == REVISION, "live head mismatch")
        print(f"PASS head=2/{REVISION} bytes=4206649 chunk-lengths=4194304,12345; journal guards passed",
              flush=True)
        if conflict_recovery or post_accept:
            verify_scenario(container / "Library", writer["device"], head, run_phase, query, post_accept=post_accept)
    finally:
        wire[:] = bytearray(len(wire))


@contextmanager
def journal(slot):
    uri = (slot / "journal/local.sqlite").as_uri() + "?mode=ro"
    database = sqlite3.connect(uri, uri=True)
    try:
        yield database
    finally:
        database.close()


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify_frozen(slot, writer, sent_hash):
    with journal(slot) as database:
        rows = database.execute("SELECT revision, request_json, manifest, digest, state, accepted_sequence "
                                "FROM proposals").fetchall()
        heads = database.execute("SELECT revision, sequence FROM heads").fetchall()
    require(heads == [(REVISION, 2)] * 3, "interruption advanced local heads")
    require(len(rows) == 1, "missing or duplicate durable proposal")
    revision, wire, frame, digest, state, accepted = rows[0]
    wire = wire.encode()
    request_data = json.loads(wire)
    proposed = request_data["proposedRevision"]
    require(revision == proposed["revisionId"] == WRITER_EDIT and proposed["creatingDeviceId"] == writer
            and request_data["expectedRevisionId"] == REVISION and proposed["parents"] == [REVISION]
            and state == "prepared" and accepted is None, "not the prepared writer edit")
    manifest_hash = sha(frame)
    refs = [ref for ref in proposed["references"] if ref["objectId"] == proposed["encryptedManifestObjectId"]]
    require(len(refs) == 1 and refs[0]["ciphertextLength"] == len(frame)
            and refs[0]["ciphertextChecksum"] == manifest_hash
            and digest == sha(wire + b"\0" + manifest_hash.encode()) and sha(wire) == sent_hash,
            "frozen proposal bytes differ from checkpoint or reference")
    print(f"PASS durable prepared request={sent_hash} manifest={manifest_hash}", flush=True)
    return proposed


def files(slot):
    entries = list((slot / "files").iterdir())
    require(all(path.is_file() and not path.is_symlink() for path in entries), "unexpected visible entry type")
    return {path.name: path.read_bytes() for path in entries}


def verify_clean(slot, head, observed, expected):
    require(files(slot) == expected, "visible files differ from exact variants")
    with journal(slot) as database:
        heads = dict((kind, (revision, sequence)) for kind, revision, sequence in
                     database.execute("SELECT kind, revision, sequence FROM heads"))
        require(heads == dict(applied=head, accepted=head, observed=observed), "journal heads not converged")
        for table in ("proposals", "restores", "hydration"):
            require(not database.execute(f"SELECT 1 FROM {table}").fetchone(), f"pending {table}")
        for table in ("operations", "transfers"):
            require(not database.execute(f"SELECT 1 FROM {table} WHERE state<>'done'").fetchone(),
                    f"pending {table}")
        inventory = database.execute("SELECT id, path, fingerprint, hydration, revision, executable FROM entries "
                                     "WHERE kind='file' ORDER BY path").fetchall()
        require([(path, fingerprint, hydration, revision, executable)
                 for _, path, fingerprint, hydration, revision, executable in inventory] ==
                [(path, sha(data), "downloaded", head[0], 0) for path, data in sorted(expected.items())],
                "journal inventory differs from disk or accepted head")
        conflicts = database.execute("SELECT entry_id, source_revision, state FROM conflicts").fetchall()
        copies = [(entry, READER_EDIT, "open") for entry, path, *_ in inventory if path != FILENAME]
        require(conflicts == copies, "expected exactly the original reader branch lineage")
        return inventory, conflicts


def verify_scenario(library, writer, base_head, run_phase, query, *, slots=None, verify_prepared=None,
                    post_accept=False):
    if slots is None:
        slots = [library / str(uuid.UUID(json.loads((library / role).read_text())["handle"])).upper()
                 for role in ("writer", "reader")]
    base = files(slots[0])[FILENAME]
    require(sha(base) == DIGEST and files(slots[1]) == {FILENAME: base}, "edits lack a common base")
    left = base[:128] + bytes.fromhex("00fe8001") + base[132:]
    right = base[:128] + bytes.fromhex("00ff8102") + base[132:]
    writer_revision = f"/v1/revisions/{WRITER_EDIT}"
    writer_head = (WRITER_EDIT, 3)

    def frozen(checkpoint):
        require([files(slot) for slot in slots] == [{FILENAME: left}, {FILENAME: right}], "overlap not staged")
        return verify_frozen(slots[0], writer, checkpoint)

    def verify_accepted(proposed):
        live = query("/v1/head")
        require((live["revisionId"], live["sequence"]) == writer_head, "unexpected accepted head")
        revision = query(writer_revision)
        require(revision["sequence"] == 3 and revision["revision"] == proposed,
                "live accepted revision differs from the frozen proposal")
        return live

    if post_accept:
        def at_barrier(checkpoint):
            proposed = frozen(checkpoint)
            live = verify_accepted(proposed)
            print(f"PASS live accepted head=3/{WRITER_EDIT}; engine journal still prepared", flush=True)
            return proposed, live

        checkpoint, (proposed, live) = run_phase(8, at_barrier=at_barrier)
        require(frozen(checkpoint) == proposed, "frozen proposal did not survive the kill")
        replay = run_phase(9)
        require(verify_accepted(proposed) == live, "recovery changed the live head")
        observed = writer_head
    else:
        checkpoint, = run_phase(3)
        require(query("/v1/head") == base_head, "server moved before intentional pre-send stop")
        proposed = frozen(checkpoint)
        if verify_prepared is not None:
            verify_prepared(proposed)
        replay = run_phase(4)
        revision = query(writer_revision)
        require(revision["sequence"] == 3 and revision["revision"] == proposed, "wrong replay published")
        observed = (REVISION, 2)
    require(replay == [checkpoint] or (post_accept and not replay), "advance replay changed the frozen request")
    require(files(slots[1]) == {FILENAME: right}, "recovery touched the unsynced reader")
    verify_clean(slots[0], writer_head, observed, {FILENAME: left})
    recovery_mode = "exact replay" if replay else "recovered without replay"
    print(f"PASS {recovery_mode} head=3/{WRITER_EDIT}", flush=True)

    run_phase(5)
    head = query("/v1/head")
    require(head["sequence"] == 4, "conflict should publish exactly one additional head")
    merge = query(f"/v1/revisions/{head['revisionId']}")
    require(merge["sequence"] == 4 and set(merge["revision"]["parents"]) == {WRITER_EDIT, READER_EDIT},
            "merge did not preserve the two overlapping branches")
    visible = files(slots[1])
    copies = visible.keys() - {FILENAME}
    require(len(copies) == 1, "expected exactly one visible conflict copy")
    copy, = copies
    expected = {FILENAME: left, copy: right}
    require(visible == expected, "merge lost or modified a variant")

    run_phase(6)
    final = (head["revisionId"], 4)
    before_reopen = [files(slot) for slot in slots]
    require(before_reopen == [expected, expected], "replicas differ before reopen")
    run_phase(7)
    require(query("/v1/head") == head, "unchanged reopen published another head")
    require(verify_clean(slots[0], final, final, expected) == verify_clean(slots[1], final, final, expected),
            "replica inventory or conflict journals differ")
    print(f"PASS preserve-both head=4/{final[0]} path={copy!r} "
          f"writer-sha256={sha(left)} reader-sha256={sha(right)}; clean converged journals", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("tools", help="private minibox-one directory containing pinned server and CLI")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--conflict-recovery", action="store_true", help="interrupt before sending the advance")
    mode.add_argument("--post-accept", action="store_true", help="interrupt after native reply, before engine delivery")
    args = parser.parse_args()
    require(re.fullmatch(r"/tmp/nanosync-ios-(?:live|postaccept)-tools\.[A-Za-z0-9]{8}", args.tools),
            "unexpected tools directory")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="ios-live-sync-", dir="/private/tmp") as directory:
        work = Path(directory)
        build = ["bash", SOURCE / "build.sh", work, args.archive.resolve(strict=True)]
        subprocess.run(build, check=True, timeout=600)
        with simulator(work) as (sim, udid, guest), server(args.tools) as (root, vault, password, remote_port):
            with forward(work, remote_port) as (port, control):
                transfer(sim, udid, guest, root, vault, password, port, control, args.conflict_recovery,
                         post_accept=args.post_accept)
    print("CLEANUP removed local scratch, native app and journal state", flush=True)


if __name__ == "__main__":
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)
    try:
        main()
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError, OSError, ValueError, KeyError) as error:
        # Subprocess replies and parse errors can carry private bootstrap bytes.
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        if isinstance(error, subprocess.CalledProcessError):
            detail += f" ({Path(error.cmd[0]).name} exit {error.returncode})"
        raise SystemExit(f"Live sync stopped: {detail}") from None

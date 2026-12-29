#!/usr/bin/env python3
import argparse
import base64
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import shlex
import signal
import socket
import subprocess
import tempfile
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


def launch(sim, udid, phase, port):
    command = sim + ["launch", "--console-pty", "--terminate-running-process", udid, BUNDLE,
                     str(phase), str(port)]
    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120)
    lines = result.stdout.decode(errors="replace").splitlines()
    chunk_pair = r"([a-f0-9]{64},[a-f0-9]{64})"
    pattern = rf"PASS phase={phase} pid=([1-9][0-9]*) chunks={chunk_pair} sha256={DIGEST}"
    matches = [match for line in lines if (match := re.fullmatch(pattern, line))]
    failure = r"FAIL (?:input|namespace|locked|bytes|recovery|transport|native|(?:io|anchor|blood)\([-0-9, ]+\))"
    for line in lines:
        if re.fullmatch(failure, line):
            print(f"phase={phase} {line}", flush=True)
    require(result.returncode == 0 and len(matches) == 1, f"phase {phase} failed without expected marker")
    print(matches[0][0], flush=True)
    return matches[0][1], matches[0][2]


def transfer(sim, udid, guest, root, vault, password, port, control):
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
    checks = []
    try:
        for phase in range(3):
            descriptor = os.open(path, os.O_WRONLY | os.O_NOFOLLOW | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(descriptor, "wb") as secret:
                secret.write(wire)
            try:
                checks.append(launch(sim, udid, phase, port))
                require(not path.exists(), "one-shot bootstrap still present")
            finally:
                path.unlink(missing_ok=True)
    finally:
        wire[:] = bytearray(len(wire))
    require(len({pid for pid, _ in checks}) == 3 and len({ids for _, ids in checks}) == 1, "reopen mismatch")
    head = request(port, "/v1/head", token=reader["token"], vault=vault)
    require(head["sequence"] == 2 and head["revisionId"] == REVISION, "live head mismatch")
    print(f"PASS head=2/{REVISION} bytes=4206649 chunk-lengths=4194304,12345; journal guards passed",
          flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("tools", help="private minibox-one directory containing pinned server and CLI")
    args = parser.parse_args()
    require(re.fullmatch(r"/tmp/nanosync-ios-live-tools\.[A-Za-z0-9]{8}", args.tools), "unexpected tools directory")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="ios-live-sync-", dir="/private/tmp") as directory:
        work = Path(directory)
        build = ["bash", SOURCE / "build.sh", work, args.archive.resolve(strict=True)]
        subprocess.run(build, check=True, timeout=600)
        with simulator(work) as (sim, udid, guest), server(args.tools) as (root, vault, password, remote_port):
            with forward(work, remote_port) as (port, control):
                transfer(sim, udid, guest, root, vault, password, port, control)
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

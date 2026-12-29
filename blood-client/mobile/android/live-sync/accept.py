#!/usr/bin/env python3
import argparse
import base64
from contextlib import contextmanager
import json
import os
from pathlib import Path
import re
import secrets
import select
import shlex
import signal
import subprocess
import sys
import tempfile

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parents[1] / "ios/live-sync"))
from accept import DIGEST, PEER, REVISION, SSH, enroll, forward, output, recovery, request, require


def remote(*args, data=None):
    return output(SSH + ["-T", PEER, shlex.join(args)], data=data)


def owner(root, operation, payload):
    wire = json.dumps({"operation": operation, "input": payload}).encode()
    return json.loads(remote(f"{root}/server", "--disposable-owner", f"{root}/state", data=wire))


def marker(process, pattern):
    require(select.select([process.stdout], [], [], 20)[0], "server startup timeout")
    line = process.stdout.readline(256).decode("ascii").strip()
    match = re.fullmatch(pattern, line)
    require(match is not None, "missing safe server startup marker")
    return int(match[1])


def shutdown(root, process, pid):
    if pid is None:
        require(process.poll() is not None, "server PID unavailable; preserve isolated fixture")
        return
    stop = """import os, pathlib, signal, sys
pid = int(sys.argv[1])
descriptor = os.pidfd_open(pid)
try:
    if pathlib.Path(f'/proc/{pid}/exe').readlink() != pathlib.Path(sys.argv[2]):
        sys.exit(1)
    signal.pidfd_send_signal(descriptor, signal.SIGTERM)
finally:
    os.close(descriptor)
"""
    remote("python3", "-", str(pid), f"{root}/server", data=stop.encode())
    require(process.wait(timeout=20) == 0, "remote Blood server exit was not zero")
    remote("test", "!", "-e", f"{root}/state/.sync-owner")
    print(f"CLEANUP minibox-one PID={pid} exited 0; lease absent", flush=True)


@contextmanager
def server(tools):
    root = remote("mktemp", "-d", "/tmp/nanosync-android-sync.XXXXXXXX").decode().strip()
    require(re.fullmatch(r"/tmp/nanosync-android-sync\.[A-Za-z0-9]{8}", root), "fixture path")
    process = pid = port = None
    try:
        require(remote("stat", "-c", "%a", root).strip() == b"700", "fixture permissions")
        remote("cp", "--", f"{tools}/server", f"{tools}/nanosync", root)
        print("Linux machine:", remote("uname", "-sm").decode().strip(), flush=True)
        print(remote("file", f"{root}/server", f"{root}/nanosync").decode().strip(), flush=True)
        print(remote("sha256sum", f"{root}/server", f"{root}/nanosync").decode().strip(), flush=True)
        remote(f"{root}/server", "--disposable-init", f"{root}/state")
        password = secrets.token_urlsafe(36)
        result = owner(root, "setup", {"protocolVersion": 1, "password": password})
        require(result["status"] == "sealed", "fixture setup")
        create = remote(f"{root}/nanosync", "server", "vaults", "create", "--server-dir", f"{root}/state",
                        "--name", "Android live sync proof", "--recovery-output", f"{root}/recovery.key",
                        "--json", "--non-interactive")
        vault = json.loads(create)["data"]["vaultId"]
        command = shlex.join([f"{root}/server", "--disposable-existing", f"{root}/state", "--port", "0"])
        launch = f"umask 077; printf 'PID %s\\n' \"$$\"; exec {command}"
        process = subprocess.Popen(SSH + ["-T", PEER, launch], stdin=subprocess.DEVNULL,
                                   stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=0)
        try:
            pid = marker(process, r"PID ([1-9][0-9]*)")
            port = marker(process, r"http://127\.0\.0\.1:([1-9][0-9]{0,4})")
            require(port <= 65535, "invalid server port")
            print(f"READY minibox-one PID={pid} fixture={root} port={port}", flush=True)
            yield root, vault, password, port
        finally:
            try:
                shutdown(root, process, pid)
            finally:
                process.stdout.close()
    finally:
        if process is None or process.poll() is not None:
            remote("rm", "-rf", "--", root)
            remote("test", "!", "-e", root)
            print(f"CLEANUP removed {root}", flush=True)
        if port is not None:
            probe = ("import socket, sys\n"
                     "with socket.socket() as sock:\n"
                     "    sys.exit(sock.connect_ex(('127.0.0.1', int(sys.argv[1]))) == 0)\n")
            remote("python3", "-", str(port), data=probe.encode())
            print(f"CLEANUP Linux port={port} closed", flush=True)


def run_guest(apks, port, console, adb, wire):
    command = ["bash", SOURCE / "accept.sh", apks, str(port), console, adb]
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as guest:
        try:
            text, _ = guest.communicate(wire, timeout=600)
        except (KeyboardInterrupt, subprocess.TimeoutExpired):
            guest.terminate()
            guest.communicate(timeout=180)
            raise
    print(text.decode(errors="replace"), end="", flush=True)
    require(guest.returncode == 0, "owned emulator run or cleanup failed")
    lines = text.decode().splitlines()
    checks = []
    chunk_pair = r"([0-9a-f]{64},[0-9a-f]{64})"
    for phase in range(3):
        pattern = rf"PASS phase={phase} pid=([1-9][0-9]*) chunks={chunk_pair} sha256={DIGEST}"
        matches = [match for line in lines if (match := re.fullmatch(pattern, line))]
        require(len(matches) == 1, f"expected exactly one phase {phase} result")
        checks.append(matches[0].groups())
    require(len({pid for pid, _ in checks}) == 3 and len({chunks for _, chunks in checks}) == 1,
            "fresh process and ordered chunk correlation")


def transfer(args, root, vault, password, port, control):
    writer = enroll(root, port, password, "Android proof writer", platform="android", owner_action=owner)
    reader = enroll(root, port, password, "Android proof reader", platform="android", owner_action=owner)
    reply = request(port, "/v1/recovery-wrap", token=reader["token"], vault=vault)
    require(set(reply) == {"protocolVersion", "recoveryWrap"} and reply["protocolVersion"] == 1,
            "wrap shape")
    genesis = request(port, "/v1/head", token=reader["token"], vault=vault)
    require(genesis["sequence"] == 1 and genesis["revisionId"], "expected genesis")
    print(f"READY server head=1/{genesis['revisionId']}", flush=True)
    payload = dict(vault=vault, writer=writer, reader=reader,
                   recovery=base64.b64encode(recovery(control, f"{root}/recovery.key")).decode(),
                   wrap=base64.b64encode(json.dumps(reply["recoveryWrap"]).encode()).decode())
    line = json.dumps(payload, separators=(",", ":")).encode() + b"\n"
    wire = bytearray(line * 3)
    del payload, line
    try:
        run_guest(args.apks, port, args.console, args.adb, wire)
    finally:
        wire[:] = bytearray(len(wire))
    head = request(port, "/v1/head", token=reader["token"], vault=vault)
    require(head["sequence"] == 2 and head["revisionId"] == REVISION, "live server head mismatch")
    print(f"PASS head=2/{REVISION} bytes=4206649 chunk-lengths=4194304,12345; journal guards passed",
          flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("apks", type=Path)
    parser.add_argument("tools")
    parser.add_argument("console")
    parser.add_argument("adb")
    args = parser.parse_args()
    tools_pattern = r"/tmp/nanosync-android-live-tools\.[A-Za-z0-9]{8}"
    require(re.fullmatch(tools_pattern, args.tools), "unexpected tools directory")
    args.apks = args.apks.resolve(strict=True)
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="android-live-ssh-", dir="/private/tmp") as directory:
        with server(args.tools) as (root, vault, password, remote_port):
            with forward(Path(directory), remote_port) as (port, control):
                transfer(args, root, vault, password, port, control)


if __name__ == "__main__":
    def interrupted(_signal, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)
    try:
        main()
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError, OSError, ValueError, KeyError) as error:
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        if isinstance(error, subprocess.CalledProcessError):
            detail += f" ({Path(error.cmd[0]).name} exit {error.returncode})"
        raise SystemExit(f"Android live sync stopped: {detail}") from None

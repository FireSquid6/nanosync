#!/usr/bin/env python3
import argparse
import base64
from contextlib import contextmanager
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import select
import shlex
import shutil
import signal
import subprocess
import sys
import tarfile
import tempfile

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parents[1] / "ios/live-sync"))
from accept import (DIGEST, PEER, REVISION, SSH, WRITER_EDIT, enroll, forward, journal, output,
                    recovery, request, require, sha, verify_scenario)

BASE_PHASE = rf"PASS phase=(\d) pid=([1-9][0-9]*) chunks=([0-9a-f]{{64}},[0-9a-f]{{64}}) sha256={DIGEST}"
STOP = r"STOPPED phase=3 pid=([1-9][0-9]*) pre-send; instrumentation adb=0 code=0"
HELD = r"HELD phase=8 pid=([1-9][0-9]*) post-accept"
KILLED = r"STOPPED phase=8 pid=([1-9][0-9]*) post-accept; instrumentation adb=0 code=0"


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
    for phase in range(3):
        matches = [match for line in lines
                   if (match := re.fullmatch(BASE_PHASE, line)) and int(match[1]) == phase]
        require(len(matches) == 1, f"expected exactly one phase {phase} result")
        checks.append(matches[0].groups()[1:])
    require(len({pid for pid, _ in checks}) == 3 and len({chunks for _, chunks in checks}) == 1,
            "fresh process and ordered chunk correlation")


def read_snapshot(work, phase, slots, handles):
    with tarfile.open(work / f"{phase}.tar", "r:") as snapshot:
        current = []
        for role in ("writer", "reader"):
            binding = snapshot.getmember(role)
            require(binding.isfile() and binding.mode == 0o600 and binding.size < 512,
                    "invalid snapshot binding")
            prefix = snapshot.extractfile(binding).read(33)
            require(re.fullmatch(rb"[0-9a-f]{32}\0", prefix), "invalid slot handle")
            current.append(prefix[:-1].decode())
        require(len(set(current)) == 2 and (not handles or handles == current), "slot identity changed")
        handles[:] = current
        for slot in slots:
            if slot.exists():
                shutil.rmtree(slot)
            for directory in ("files", "journal"):
                (slot / directory).mkdir(parents=True)
        destinations = dict(zip(handles, slots))
        seen = set()
        journal_names = {"local.sqlite", "local.sqlite-wal", ".advance-frozen", ".advance-replay"}
        for entry in snapshot:
            path = entry.name.split("/")
            if entry.name in ("writer", "reader"):
                continue
            require(path[0] in destinations and entry.name not in seen,
                    "foreign or duplicate snapshot entry")
            seen.add(entry.name)
            if len(path) == 2 and path[1] == "files" and entry.isdir():
                continue
            require(len(path) == 3 and path[2] not in ("", ".", "..") and entry.isfile() and
                    not entry.mode & 0o111 and 0 < entry.size <= 16 * 1024**2 and
                    (path[1] == "files" or (path[1] == "journal" and path[2] in journal_names)),
                    "unexpected snapshot entry")
            target = destinations[path[0]] / path[1] / path[2]
            with snapshot.extractfile(entry) as source, target.open("xb") as copy:
                shutil.copyfileobj(source, copy)
    (work / f"{phase}.tar").unlink()


def phase_result(guest, phase, *, held=False):
    if phase < 3:
        pattern = BASE_PHASE
    elif phase == 3:
        pattern = STOP
    elif phase == 8:
        pattern = HELD if held else KILLED
    else:
        pattern = rf"PASS scenario={phase} pid=([1-9][0-9]*)"
    while True:
        require(select.select([guest.stdout], [], [], 300)[0], f"guest barrier timeout at phase {phase}")
        raw = guest.stdout.readline(8192)
        require(raw, f"guest exited before phase {phase} checkpoint")
        line = raw.decode(errors="replace").strip()
        print(line, flush=True)
        match = re.fullmatch(pattern, line)
        if match:
            if phase < 3:
                require(int(match[1]) == phase, "unexpected baseline phase")
                return int(match[2]), match[3]
            return int(match[1]), None


def verify_objects(port, token, vault, proposed, base):
    request(port, f"/v1/revisions/{proposed['revisionId']}", token=token, vault=vault, expected=404)
    before = {ref["objectId"] for ref in base["references"]}
    fresh = [ref for ref in proposed["references"] if ref["objectId"] not in before]
    require({ref["objectType"] for ref in fresh} >= {"chunk", "manifest"}, "no newly staged edit objects")
    headers = {"X-Nanosync-Vault-Id": vault, "Authorization": "Bearer " + token}
    for ref in proposed["references"]:
        size, kind, name = ref["ciphertextLength"], ref["objectType"], ref["objectId"]
        connection = http.client.HTTPConnection("127.0.0.1", port, timeout=15)
        try:
            connection.request("GET", f"/v1/objects/{kind}/{name}", headers=headers)
            response = connection.getresponse()
            require(response.status == 200, "prepared object not available before replay")
            frame = response.read(size + 1)
            require(len(frame) == size and sha(frame) == ref["ciphertextChecksum"],
                    "uploaded frame mismatch")
        finally:
            connection.close()
    print(f"PASS pre-send revision absent; all {len(proposed['references'])} exact referenced frames live "
          f"({len(fresh)} new)", flush=True)


def recorded_work(slots):
    history = []
    for slot in slots:
        with journal(slot) as database:
            history.append(tuple(database.execute(f"SELECT * FROM {table} ORDER BY id").fetchall()
                                 for table in ("operations", "transfers")))
    return history


def conflict_guest(args, port, vault, writer, reader, wire):
    with tempfile.TemporaryDirectory(prefix="android-live-snapshot-", dir="/private/tmp") as directory:
        work = Path(directory)
        slots = [work / role for role in ("writer", "reader")]
        command = ["bash", SOURCE / "accept.sh", args.apks, str(port), args.console, args.adb, work]
        if args.post_accept:
            command += ["", "", "--post-accept"]
        with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0) as guest:
            pids, handles = set(), []
            frozen = work_after_merge = None

            def advance_record(name, pid):
                record = (slots[0] / "journal" / name).read_bytes()
                recorded_pid, _, payload = record.partition(b"\n")
                require(recorded_pid == str(pid).encode() and 0 < len(payload) <= 8192,
                        "invalid advance record")
                return payload

            def run_phase(phase, *, at_barrier=None):
                nonlocal frozen, work_after_merge
                count = guest.stdin.write(wire)
                require(count == len(wire), "short phase input")
                pid, chunks = phase_result(guest, phase, held=phase == 8)
                require(pid not in pids, "expected fresh app process")
                pids.add(pid)
                if phase == 8:
                    read_snapshot(work, "8-live", slots, handles)
                    frozen = advance_record(".advance-frozen", pid)
                    checkpoint = sha(frozen)
                    checked = at_barrier(checkpoint)
                    release = f"KILL {pid}\n".encode()
                    require(guest.stdin.write(release) == len(release), "short barrier release")
                    stopped, _ = phase_result(guest, 8)
                    require(stopped == pid, "stopped PID differs from held PID")
                    read_snapshot(work, 8, slots, handles)
                    require(advance_record(".advance-frozen", pid) == frozen, "frozen bytes changed across kill")
                    return checkpoint, checked
                if phase >= 2:
                    read_snapshot(work, phase, slots, handles)
                if phase == 6:
                    work_after_merge = recorded_work(slots)
                if phase == 7:
                    require(recorded_work(slots) == work_after_merge, "unchanged reopen duplicated work")
                    print("PASS no duplicate operation or transfer records on reopen", flush=True)
                if phase not in (3, 4, 9):
                    return [chunks] if phase < 3 else []
                name = ".advance-frozen" if phase == 3 else ".advance-replay"
                if phase == 9 and not (slots[0] / "journal" / name).exists():
                    return []
                payload = advance_record(name, pid)
                if phase == 3:
                    frozen = payload
                    wal = (slots[0] / "journal/local.sqlite-wal").is_file()
                    print(f"READY stopped writer SQLite snapshot (WAL present: {wal})", flush=True)
                else:
                    require(payload == frozen, "replay changed the exact typed advance bytes")
                    head = query("/v1/head")
                    require((head["sequence"], head["revisionId"]) == (3, WRITER_EDIT), "wrong replay head")
                digest = sha(payload)
                print(f"ADVANCE phase={phase} pid={pid} sha256={digest}", flush=True)
                return [digest]

            def query(route):
                return request(port, route, token=reader["token"], vault=vault)

            try:
                require(len({run_phase(phase)[0] for phase in range(3)}) == 1, "baseline chunk correlation")
                head = query("/v1/head")
                verify_base_head(head)
                base = query(f"/v1/revisions/{REVISION}")["revision"]

                def prepared(proposed):
                    verify_objects(port, writer["token"], vault, proposed, base)
                    require(query("/v1/head") == head, "server head changed before replay release")

                verify_scenario(None, writer["device"], head, run_phase, query,
                                slots=slots, verify_prepared=prepared, post_accept=args.post_accept)
            finally:
                guest.stdin.close()
                guest.stdin = None
                try:
                    text, _ = guest.communicate(timeout=180)
                except subprocess.TimeoutExpired:
                    guest.terminate()
                    text, _ = guest.communicate(timeout=180)
                print(text.decode(errors="replace"), end="", flush=True)
            require(guest.returncode == 0, "owned conflict emulator run or cleanup failed")
    print("CLEANUP removed private read-only journal snapshots and advance records", flush=True)


def verify_base_head(head):
    require(head["sequence"] == 2 and head["revisionId"] == REVISION, "live server head mismatch")
    print(f"PASS head=2/{REVISION} bytes=4206649 chunk-lengths=4194304,12345; journal guards passed", flush=True)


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
    scenario = args.conflict_recovery or args.post_accept
    wire = bytearray(line if scenario else line * 3)
    del payload, line
    try:
        if scenario:
            conflict_guest(args, port, vault, writer, reader, wire)
        else:
            run_guest(args.apks, port, args.console, args.adb, wire)
            verify_base_head(request(port, "/v1/head", token=reader["token"], vault=vault))
    finally:
        wire[:] = bytearray(len(wire))


def main():
    parser = argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--conflict-recovery", action="store_true")
    mode.add_argument("--post-accept", action="store_true",
                      help="interrupt after native reply, before engine delivery")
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
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError, OSError, ValueError, KeyError,
            tarfile.TarError) as error:
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        if isinstance(error, subprocess.CalledProcessError):
            detail += f" ({Path(error.cmd[0]).name} exit {error.returncode})"
        raise SystemExit(f"Android live sync stopped: {detail}") from None

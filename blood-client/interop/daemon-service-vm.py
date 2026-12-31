import http.client
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import stat
import subprocess
import sys


UNIT = "nanosync.service"
HOME = Path.home()
CLIENT = HOME / 'client %$"\\\''
OWNER = CLIENT / "daemon/.sync-owner"
SOCKET = CLIENT / "daemon/control.sock"
EXECUTABLE = HOME / "preview %$"


def command(*args):
    result = subprocess.run(args, text=True, capture_output=True, check=True)
    print("COMMAND", list(args), result.stdout.strip(), flush=True)
    return result.stdout.strip()


def control(*args):
    return command("systemctl", "--user", *args)


def property_value(name):
    return control("show", UNIT, "--property=" + name, "--value")


def ready(journal, previous=0, announcement="ready"):
    for line in journal.stdout:
        record = json.loads(line)
        print("JOURNAL", record.get("MESSAGE"), flush=True)
        assert record.get("MESSAGE") != "Blood daemon stopped on a control or state error", record
        if record.get("MESSAGE") != announcement:
            continue
        pid = int(record["_PID"])
        if pid == previous:
            continue
        assert pid == int(property_value("MainPID")), record
        owner = OWNER.read_text()
        assert owner.startswith(str(pid) + ":"), owner
        assert OWNER.stat().st_nlink == 1
        private_modes = [(CLIENT, 0o700), (OWNER.parent, 0o700), (OWNER, 0o600), (SOCKET, 0o600)]
        for path, mode in private_modes:
            assert stat.S_IMODE(path.stat().st_mode) == mode, path
        connection = http.client.HTTPConnection("localhost")
        connection.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        connection.sock.connect(str(SOCKET))
        body = json.dumps({"version": 1, "method": "status", "params": {}})
        connection.request("POST", "/rpc", body, {"Content-Type": "application/json"})
        response = connection.getresponse()
        payload = response.read().decode()
        connection.close()
        assert response.status == 200, (response.status, payload)
        print("RPC", payload, flush=True)
        envelope = json.loads(payload)
        assert envelope == {"ok": True, "result": {"points": []}}, envelope
        print("READY", pid, "owner", owner.strip(),
              "invocation", record.get("_SYSTEMD_INVOCATION_ID"), flush=True)
        return pid
    raise AssertionError("journal ended before daemon readiness")


def stopped():
    control("stop", UNIT)
    assert property_value("ActiveState") == "inactive"
    assert property_value("ExecMainStatus") == "0"
    assert property_value("Result") == "success"
    assert not OWNER.exists() and not SOCKET.exists()
    print("GRACEFUL_STOP: ownership and IPC removed, exit 0", flush=True)


def verify():
    marker = Path("/etc/nanosync-service-verification").read_text()
    if marker != "disposable-nanosync-service-vm\n":
        raise RuntimeError("Run this fixture only through daemon-service-vm.nix")
    assert os.getuid() == 1000
    assert Path("/proc/1/comm").read_text().strip() == "systemd"
    control("--version")
    shutil.copyfile(sys.argv[1], EXECUTABLE)
    EXECUTABLE.chmod(0o700)
    command(str(EXECUTABLE), "--client-dir", str(CLIENT), "--make-systemd")
    unit = HOME / ".config/systemd/user" / UNIT
    assert stat.S_IMODE(unit.stat().st_mode) == 0o600
    assert not CLIENT.exists()
    control("daemon-reload")
    assert property_value("UnitFileState") == "disabled"
    assert property_value("ActiveState") == "inactive"
    print("INSTALL_ONLY: disabled/inactive and client absent", flush=True)
    print("GENERATED_UNIT\n" + unit.read_text(), flush=True)

    CLIENT.mkdir(mode=0o700)
    journal = subprocess.Popen(
        ["journalctl", "--user-unit=" + UNIT, "--follow",
         "--no-tail", "--output=json", "--no-pager"],
        stdout=subprocess.PIPE, text=True,
    )
    try:
        control("enable", "--now", UNIT)
        assert property_value("UnitFileState") == "enabled"
        first = ready(journal)
        stopped()

        control("start", UNIT)
        second = ready(journal, first)
        control("restart", UNIT)
        third = ready(journal, second)
        assert not Path(f"/proc/{second}").exists()
        print("GRACEFUL_RESTART", second, "->", third, flush=True)

        old_owner = OWNER.read_text()
        restarts = int(property_value("NRestarts"))
        control("kill", "--kill-whom=main", "--signal=SIGKILL", UNIT)
        fourth = ready(journal, third)
        assert fourth != third
        assert OWNER.read_text() != old_owner
        assert int(property_value("NRestarts")) == restarts + 1
        print("AUTOMATIC_SIGKILL_RESTART", third, "->", fourth, flush=True)
        stopped()

        foreground = subprocess.Popen(
            [str(EXECUTABLE), "--client-dir", str(CLIENT)],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        try:
            assert foreground.stdout.readline() == "ready\n"
            stale_owner = OWNER.read_text()
            foreground.kill()
            assert foreground.wait() == -signal.SIGKILL
            assert OWNER.read_text() == stale_owner
            assert stat.S_ISSOCK(SOCKET.stat().st_mode)
            with socket.socket(socket.AF_UNIX) as probe:
                try:
                    probe.connect(str(SOCKET))
                except ConnectionRefusedError:
                    print("STALE_IPC: connection refused after awaited SIGKILL", flush=True)
                else:
                    raise AssertionError("stale socket unexpectedly accepted a connection")
            control("start", UNIT)
            fifth = ready(journal, fourth)
            assert OWNER.read_text() != stale_owner
            print("STALE_OWNER_IPC_RECOVERED", foreground.pid, "->", fifth, flush=True)
            stopped()
        finally:
            if foreground.poll() is None:
                foreground.kill()
                foreground.wait()
        control("disable", UNIT)
        assert property_value("UnitFileState") == "disabled"
        print("DAEMON_SERVICE_VM_PASS", flush=True)
    finally:
        journal.terminate()
        journal.wait()


if __name__ == "__main__":
    verify()

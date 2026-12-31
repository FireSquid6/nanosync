import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
from types import SimpleNamespace


def command(*args):
    result = subprocess.run(args, text=True, capture_output=True)
    print("COMMAND", list(args), "exit", result.returncode,
          result.stdout.strip(), result.stderr.strip(), flush=True)
    result.check_returncode()
    return result.stdout.strip()


def guard(uid):
    assert Path("/etc/nanosync-login-verification").read_text() == "disposable-pam-login\n"
    assert Path("/proc/1/comm").read_text().strip() == "systemd"
    assert os.getuid() == uid
    assert not Path("/var/lib/systemd/linger/verifier").exists()


def system_property(unit, name):
    return command("systemctl", "show", unit, "--property=" + name, "--value")


def login():
    guard(1000)
    assert Path.home() == Path("/home/verifier")
    helper = SimpleNamespace(**runpy.run_path(sys.argv[2]))
    normal_cli = sys.argv[4:] == ["normal-cli"]
    if normal_cli:
        helper.EXECUTABLE = Path.home() / "private %$/bin/nanosync"
    arguments = ["client", "daemon"] if normal_cli else []
    announcement = f"Client daemon listening at {helper.SOCKET}" if normal_cli else "ready"
    state = Path.home() / "login-state.json"
    session = os.environ["XDG_SESSION_ID"]
    metadata = dict(line.split("=", 1) for line in command(
        "loginctl", "show-session", session).splitlines() if "=" in line)
    for key, value in {"User": "1000", "Name": "verifier", "Service": "login",
                       "TTY": "ttyS0", "Type": "tty", "Class": "user",
                       "Remote": "no", "Active": "yes"}.items():
        assert metadata[key] == value, (key, metadata)
    assert os.ttyname(0) == "/dev/ttyS0"
    ancestors = []
    current = os.getpid()
    while current > 1:
        ancestors.append(current)
        status = Path(f"/proc/{current}/status").read_text()
        current = int(status.split("PPid:\t")[1].split()[0])
    assert int(metadata["Leader"]) in ancestors
    assert command("loginctl", "show-user", "verifier", "--property=Linger", "--value") == "no"
    manager = int(system_property("user@1000.service", "MainPID"))
    assert manager > 0 and Path(f"/proc/{manager}").stat().st_uid == 1000
    assert b"--user" in Path(f"/proc/{manager}/cmdline").read_bytes().split(b"\0")
    assert "user@1000.service" in Path(f"/proc/{manager}/cgroup").read_text()
    print("PAM_LOGIN", session, "leader", metadata["Leader"], "manager", manager, flush=True)
    unit = Path.home() / ".config/systemd/user/nanosync.service"
    if not state.exists():
        assert not helper.CLIENT.exists()
        if normal_cli:
            helper.EXECUTABLE.parent.parent.mkdir(mode=0o700)
            helper.EXECUTABLE.parent.mkdir(mode=0o700)
        shutil.copyfile(sys.argv[1], helper.EXECUTABLE)
        helper.EXECUTABLE.chmod(0o700)
        command(str(helper.EXECUTABLE), *arguments, "--client-dir", str(helper.CLIENT), "--make-systemd")
        executable_word = '"' + str(helper.EXECUTABLE).replace("%", "%%") + '"'
        client_word = '"' + str(helper.CLIENT).replace("\\", "\\\\").replace('"', '\\"').replace("%", "%%").replace("$", "$$") + '"'
        tokens = " client daemon" if normal_cli else ""
        expected = f'ExecStart={executable_word}{tokens} "--client-dir" {client_word}'
        assert [line for line in unit.read_text().splitlines() if line.startswith("ExecStart=")] == [expected]
        assert unit.stat().st_uid == 1000 and unit.stat().st_mode & 0o777 == 0o600
        assert not helper.CLIENT.exists()
        assert not (unit.parent / "default.target.wants/nanosync.service").exists()
        helper.control("daemon-reload")
        assert helper.property_value("UnitFileState") == "disabled"
        assert helper.property_value("ActiveState") == "inactive"
        print("GENERATED_UNIT\n" + unit.read_text(), flush=True)
        helper.control("enable", helper.UNIT)
        assert helper.property_value("UnitFileState") == "enabled"
        assert helper.property_value("ActiveState") == "inactive"
        assert helper.property_value("MainPID") == "0"
        assert not helper.CLIENT.exists() and not helper.OWNER.exists() and not helper.SOCKET.exists()
        helper.CLIENT.mkdir(mode=0o700)
        state.write_text(json.dumps({"session": session, "manager": manager,
                                     "leader": int(metadata["Leader"]), "inode": unit.stat().st_ino}))
        print("FIRST_LOGIN_ENABLED_INACTIVE: normal enable only; logging out", flush=True)
        return

    previous = json.loads(state.read_text())
    assert session != previous["session"] and manager != previous["manager"]
    assert not Path(f"/proc/{previous['manager']}").exists()
    assert not Path(f"/proc/{previous['leader']}").exists()
    assert unit.stat().st_ino == previous["inode"]
    assert helper.property_value("UnitFileState") == "enabled"
    journal = subprocess.Popen(
        ["journalctl", "--user-unit=" + helper.UNIT, "--follow", "--no-tail",
         "--output=json", "--no-pager"], stdout=subprocess.PIPE, text=True)
    try:
        daemon_pid = helper.ready(journal, announcement=announcement)
        expected_arguments = [str(helper.EXECUTABLE), *arguments, "--client-dir", str(helper.CLIENT)]
        assert Path(f"/proc/{daemon_pid}/cmdline").read_bytes().split(b"\0") == [
            item.encode() for item in expected_arguments] + [b""]
        print("EXACT_DAEMON_ARGV", expected_arguments, flush=True)
        assert Path(f"/proc/{daemon_pid}").stat().st_uid == 1000
        assert Path(f"/proc/{daemon_pid}/exe").resolve() == helper.EXECUTABLE
        assert "user@1000.service/app.slice/nanosync.service" in Path(
            f"/proc/{daemon_pid}/cgroup").read_text()
        assert helper.property_value("NRestarts") == "0"
        print("SECOND_LOGIN_AUTOSTART", session, "manager", manager, "daemon", daemon_pid, flush=True)
        helper.stopped()
        if normal_cli:
            output = []
            for line in journal.stdout:
                record = json.loads(line)
                if record.get("_PID") != str(daemon_pid):
                    continue
                output.append(record.get("MESSAGE"))
                if record.get("MESSAGE") == "Stopped: true":
                    break
            assert output == ["Client daemon", "Stopped: true"], output
            print("CLI_GRACEFUL_OUTPUT", output, flush=True)
        assert not Path(f"/proc/{daemon_pid}").exists()
        helper.control("disable", helper.UNIT)
        assert helper.property_value("UnitFileState") == "disabled"
        unit.unlink()
        helper.control("daemon-reload")
        assert helper.property_value("MainPID") == "0"
        assert not helper.OWNER.exists() and not helper.SOCKET.exists()
        shutil.rmtree(helper.CLIENT)
        helper.EXECUTABLE.unlink()
        if normal_cli:
            helper.EXECUTABLE.parent.rmdir()
            helper.EXECUTABLE.parent.parent.rmdir()
        state.write_text(json.dumps({"session": session, "manager": manager,
                                     "leader": int(metadata["Leader"]), "done": True}))
        print("SECOND_LOGIN_STOP_DISABLED: logging out", flush=True)
    finally:
        journal.terminate()
        journal.wait()


def logout_barrier(journal, done):
    home = Path("/home/verifier")
    state = home / "login-state.json"
    for line in journal.stdout:
        record = json.loads(line)
        unit = record.get("UNIT", record.get("_SYSTEMD_UNIT", ""))
        if not (unit.startswith(("user@", "user-runtime-dir@", "session-", "serial-getty@"))
                or unit == "systemd-logind.service"):
            continue
        print("BARRIER_JOURNAL", unit, record.get("MESSAGE"), flush=True)
        assert not (home / "login-failed").exists(), "guest login verifier failed"
        if not state.exists():
            continue
        previous = json.loads(state.read_text())
        if bool(previous.get("done")) != done:
            continue
        units = ["serial-getty@ttyS0.service", "session-" + previous["session"] + ".scope",
                 "user@1000.service", "user-runtime-dir@1000.service"]
        if any(system_property(name, "ActiveState") != "inactive" for name in units):
            continue
        assert system_property("user@1000.service", "MainPID") == "0"
        for pid in (previous["manager"], previous["leader"]):
            assert not Path(f"/proc/{pid}").exists(), pid
        sessions = json.loads(command("loginctl", "list-sessions", "--json=short"))
        assert not any(str(item["uid"]) == "1000" for item in sessions), sessions
        assert not Path("/run/user/1000").exists()
        assert not Path("/var/lib/systemd/linger/verifier").exists()
        assert not list(home.glob("client*/daemon/control.sock"))
        assert not list(home.glob("client*/daemon/.sync-owner"))
        print("LOGOUT_BARRIER", previous, "session/manager/runtime gone; no linger or IPC", flush=True)
        return
    raise AssertionError("journal ended before logout barrier")


def orchestrate():
    guard(0)
    assert system_property("user@1000.service", "MainPID") == "0"
    assert system_property("user@1000.service", "ActiveState") == "inactive"
    assert not Path("/run/user/1000").exists()
    assert system_property("serial-getty@ttyS0.service", "Restart") == "no"
    journal = subprocess.Popen(
        ["journalctl", "-b", "--follow", "--no-tail", "--output=json", "--no-pager"],
        stdout=subprocess.PIPE, text=True)
    try:
        Path("/run/daemon-login-allowed").touch()
        command("systemctl", "start", "serial-getty@ttyS0.service")
        logout_barrier(journal, False)
        command("systemctl", "start", "serial-getty@ttyS0.service")
        logout_barrier(journal, True)
        print("DAEMON_LOGIN_VM_PASS", flush=True)
    finally:
        journal.terminate()
        journal.wait()


if __name__ == "__main__":
    phase = sys.argv[3]
    if phase == "login":
        guard(1000)
        try:
            login()
        except BaseException:
            (Path.home() / "login-failed").touch()
            raise
    elif phase == "orchestrate":
        guard(0)
        try:
            orchestrate()
        finally:
            command("systemctl", "--force", "--force", "poweroff")
    else:
        raise ValueError("Unknown guest phase: " + phase)

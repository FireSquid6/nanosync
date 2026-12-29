import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import select
import shutil
import subprocess
import sys
import tempfile
import termios


binary, bun = map(Path, sys.argv[1:])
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


def terminal(command, arguments, environment, work, label=None, redirected=False):
    master, slave = pty.openpty()
    process = subprocess.Popen(
        command + arguments, cwd=work, env=environment, stdin=slave,
        preexec_fn=controlling_terminal,
        stdout=subprocess.PIPE if redirected or "--json" in arguments else slave,
        stderr=subprocess.PIPE if redirected or "--json" not in arguments else slave,
    )
    transcript = b""
    try:
        if label:
            while label not in transcript:
                ready, _, _ = select.select([master], [], [], 60)
                assert ready, f"prompt did not arrive: {transcript!r}"
                block = os.read(master, 65536)
                assert block, f"prompt stream closed: {transcript!r}"
                transcript += block
            os.write(master, b"\x03")
        stdout, stderr = process.communicate(timeout=60)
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
        "NANOSYNC_LEGACY_CLI": "/absent/legacy-nanosync", "NO_COLOR": "1",
    }
    commands = [[str(bun.resolve()), str(repository / "packages/cli/src/main.ts")], [str(cli)]]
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
                    assert error["code"] == "INTERRUPTED"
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

    assert list((prefix / "bin").iterdir()) == [cli]
    assert not (client / "daemon/control.sock").exists()
    assert not (home / "config").exists()
    print(f"Installed ELF SHA256: {hashlib.sha256(cli.read_bytes()).hexdigest()}")
    print(f"Offline: {comparisons} exact oracle comparisons, 2 installed help checks; "
          f"PTY: {cancellations} prompt cancellations, {suppressed} suppressed prompts.")
    print("Only nanosync on native PATH; no daemon/server/account/service started; scratch removed on exit.")

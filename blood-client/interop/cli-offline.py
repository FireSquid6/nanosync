import errno
import fcntl
import hashlib
import json
import os
from pathlib import Path
import pty
import select
import shutil
import signal
import subprocess
import sys
import tempfile
import termios


binary, bun = map(Path, sys.argv[1:3])
prompt_probe = Path(sys.argv[3]) if len(sys.argv) > 3 else None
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

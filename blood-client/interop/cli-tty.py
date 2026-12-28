import errno
import json
import os
import pty
import select
import signal
import subprocess
import sys
import termios

cli, root, url = sys.argv[1:]
environment = {**os.environ, "TERM": "xterm-256color"}


def read_until(master, process, expected):
    output = b""
    while expected not in output:
        readable, _, _ = select.select([master], [], [], 30)
        assert readable, f"prompt did not arrive: {output!r}"
        try:
            block = os.read(master, 65536)
        except OSError as error:
            if error.errno == errno.EIO:
                raise AssertionError(f"process exited before prompt: {output!r}") from error
            raise
        assert block, f"prompt stream closed: {output!r}"
        output += block
    return output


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


# TTY detection follows the presentation stream: JSON prompts use stderr, never stdout.
master, slave = pty.openpty()
saved = termios.tcgetattr(slave)
process = subprocess.Popen(
    [cli, "client", "connections", "add", "--url", url + "/tty", "--alias", "tty",
     "--device-name", "tty", "--wait-ms", "0", "--json", "--client-dir", root],
    stdin=slave, stdout=subprocess.PIPE, stderr=slave, env=environment,
)
try:
    transcript = read_until(master, process, b"Owner password: ")
    terminal_flags = termios.tcgetattr(slave)[3]
    assert not terminal_flags & termios.ECHO, "echo must be off before displaying the password prompt"
    os.write(master, b"must-never-echo")
    process.send_signal(signal.SIGINT)
    stdout, _ = process.communicate(timeout=30)
    assert process.returncode == 130
    assert stdout == b""
    assert termios.tcgetattr(slave) == saved, "interrupt must restore terminal settings"
    os.write(master, b"\n")
    assert os.read(slave, 8192) == b"\n", "partial secret must not remain for the parent shell"
finally:
    if process.poll() is None:
        process.kill()
        process.wait()
    os.close(slave)
transcript += drain(master)
os.close(master)
assert b"must-never-echo" not in transcript
assert b'"code":"INTERRUPTED"' in transcript

# Even one server and one vault require explicit choices; interruption has no mutation.
master, slave = pty.openpty()
process = subprocess.Popen(
    [cli, "client", "vaults", "connect", "--path", root, "--json", "--client-dir", root],
    stdin=slave, stdout=subprocess.PIPE, stderr=slave, env=environment,
)
try:
    transcript = read_until(master, process, b"Choose a server (--server) (number): ")
    assert b"1) home:" in transcript
    os.write(master, b"\n")
    read_until(master, process, b"Choose a server (--server) (number): ")
    os.write(master, b"1\n")
    read_until(master, process, b"Choose a vault (--vault) (number): ")
    process.send_signal(signal.SIGINT)
    stdout, _ = process.communicate(timeout=30)
    assert process.returncode == 130 and stdout == b""
finally:
    if process.poll() is None:
        process.kill()
        process.wait()
    os.close(slave)
    drain(master)
    os.close(master)

for flags, term in [(["--non-interactive"], "xterm"), ([], "dumb")]:
    master, slave = pty.openpty()
    process = subprocess.Popen(
        [cli, "client", "connections", "add", "--client-dir", root, "--json", *flags],
        stdin=slave, stdout=subprocess.PIPE, stderr=slave, env={**environment, "TERM": term},
    )
    try:
        stdout, _ = process.communicate(timeout=30)
        assert process.returncode == 2 and stdout == b""
    finally:
        if process.poll() is None:
            process.kill()
            process.wait()
        os.close(slave)
    result = json.loads(drain(master).decode().strip())
    os.close(master)
    assert result["code"] == "INPUT_REQUIRED"

# A terminal stdin alone is insufficient: the human presentation stream is redirected.
master, slave = pty.openpty()
process = subprocess.Popen(
    [cli, "client", "connections", "add", "--client-dir", root],
    stdin=slave, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=environment,
)
try:
    stdout, stderr = process.communicate(timeout=30)
    assert process.returncode == 2
    assert stdout.startswith(b"Error [INPUT_REQUIRED]:") and stderr == b""
finally:
    if process.poll() is None:
        process.kill()
        process.wait()
    os.close(slave)
    os.close(master)
print("TTY prompt safety, explicit selections, hidden input restoration, and stream routing passed.")

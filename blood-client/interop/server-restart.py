"""Namespace-only copied CLI restart proof; fixed labels, no raw child output."""
import json
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import tempfile


stage = "SETUP"
children = []


def require(condition):
    if not condition:
        raise AssertionError("suppressed")


def main():
    global stage
    binary, probe = map(lambda value: str(Path(value).resolve()), sys.argv[1:3])
    blocked = sys.argv[3:] == ["--expect-blocked"]
    require(len(sys.argv) == 3 or blocked)
    with tempfile.TemporaryDirectory(prefix="ns-cli-restart-") as temporary:
        scratch = Path(temporary)
        prefix = scratch / "copied prefix with spaces" / "bin"
        prefix.mkdir(parents=True, mode=0o700)
        cli = prefix / "nanosync"
        shutil.copyfile(binary, cli)
        cli.chmod(0o700)
        home = scratch / "home"
        home.mkdir(mode=0o700)
        cwd = scratch / "outside checkout"
        cwd.mkdir(mode=0o700)
        env = {"HOME": str(home), "PATH": str(prefix), "TERM": "dumb",
               "NANOSYNC_LEGACY_CLI": "/absent/legacy-nanosync"}
        for name in ["CONFIG", "STATE", "CACHE", "DATA", "RUNTIME"]:
            directory = home / name.lower()
            directory.mkdir(mode=0o700)
            env[f"XDG_{name}_HOME" if name != "RUNTIME" else "XDG_RUNTIME_DIR"] = str(directory)
        root = scratch / "server"
        password = scratch / "password"
        password.write_text("disposable restart fixture password\n")
        password.chmod(0o600)

        def invoke(args):
            return subprocess.run([str(cli), "server", *args, "--server-dir", str(root),
                                   "--json", "--non-interactive"], cwd=cwd, env=env,
                                  stdin=subprocess.DEVNULL, capture_output=True)

        stage = "NORMAL_INIT"
        initialized = invoke(["init", "--password-file", str(password)])
        require(initialized.returncode == 0 and initialized.stderr == b"")
        require(json.loads(initialized.stdout)["data"]["initialized"] is True)
        port = 7340
        listening = f"Server listening at http://127.0.0.1:{port}/\n".encode()
        args = ["run", "--host", "127.0.0.1", "--port", str(port)]

        def start(web=False):
            child = subprocess.Popen([str(cli), "server", *args,
                                      *(["--web-ui"] if web else []),
                                      "--server-dir", str(root), "--json", "--non-interactive"],
                                     cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            children.append(child)
            require(child.stderr.readline() == listening)
            return child

        def stop(child):
            child.terminate()
            out, err = child.communicate()
            require(child.returncode == 0 and err == b"")
            require(out == b'{"ok":true,"code":"OK","data":{"stopped":true}}\n')
            require(not (root / ".sync-owner").exists())
            print("CLI_EXACT_STOP_OWNERSHIP_RELEASE_PASS")

        def bind_probe(expected):
            result = subprocess.run([probe, "--probe", str(port)], capture_output=True)
            require(result.returncode == 0 and result.stderr == b"" and result.stdout == expected)
            print(expected.decode().strip())

        stage = "FIRST_READY"
        first = start()
        stage = "ACTIVE_OWNERSHIP_REFUSAL"
        refused = invoke(args)
        require(refused.returncode == 2 and refused.stdout == b"")
        require(json.loads(refused.stderr)["code"] == "OPERATION_FAILED")
        bind_probe(b"BIND_ERRNO_EADDRINUSE\n")
        print("ACTIVE_OWNER_AND_LISTENER_REFUSAL_PASS")

        stage = "COMPLETED_SERVER_ACTIVE_CLOSE"
        with socket.create_connection(("127.0.0.1", port)) as client:
            client_port = client.getsockname()[1]
            client.sendall((f"GET /v1/capabilities HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                            "Connection: close\r\n\r\n").encode())
            chunks = []
            while chunk := client.recv(65536):
                chunks.append(chunk)
            wire = b"".join(chunks)

            headers, separator, body = wire.partition(b"\r\n\r\n")
            require(separator and headers.startswith(b"HTTP/1.1 200 "))

            fields = dict(line.lower().split(b": ", 1) for line in headers.split(b"\r\n")[1:])
            require(fields[b"connection"] == b"close" and int(fields[b"content-length"]) == len(body))
            require(json.loads(body)["webAdministration"] == {"enabled": False})

            client.shutdown(socket.SHUT_WR)
        print("COMPLETED_CAPABILITIES_200_SERVER_EOF_PASS")
        stage = "OWNED_TIME_WAIT"
        local = f"0100007F:{port:04X}"
        remote = f"0100007F:{client_port:04X}"
        rows = [line.split() for line in Path("/proc/net/tcp").read_text().splitlines()[1:]]
        require(sum(row[1:4] == [local, remote, "06"] for row in rows) == 1)
        print("CLI_OWNED_SERVER_TUPLE_TIME_WAIT_PASS")
        stage = "FIRST_STOP"
        stop(first)
        stage = "REBIND_PROBE"
        bind_probe(b"BIND_ERRNO_EADDRINUSE\n" if blocked else b"BIND_OK\n")
        if blocked:
            stage = "SECOND_BIND_REFUSAL"
            refused = invoke([*args, "--web-ui"])
            require(refused.returncode == 2 and refused.stdout == b"")
            require(json.loads(refused.stderr)["code"] == "OPERATION_FAILED")
            require(not (root / ".sync-owner").exists())
            print("CLI_SECOND_SAME_PORT_START_REFUSED_PASS")
        else:
            stage = "SECOND_ENABLED_READY"
            second = start(web=True)
            print("CLI_SECOND_SAME_PORT_ENABLED_READY_PASS")
            # Complete HTTP before signalling, without executing the dashboard.
            with socket.create_connection(("127.0.0.1", port)) as client:
                client.sendall((f"GET /v1/capabilities HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                                "Connection: close\r\n\r\n").encode())
                chunks = []
                while chunk := client.recv(65536):
                    chunks.append(chunk)
            headers, _, body = b"".join(chunks).partition(b"\r\n\r\n")
            require(headers.startswith(b"HTTP/1.1 200 "))
            require(json.loads(body)["webAdministration"] == {"enabled": True})
            stage = "SECOND_STOP"
            stop(second)
        stage = "CLEANUP"
    require(not scratch.exists())
    print("CLI_RESTART_SCRATCH_REMOVED_PASS")


try:
    main()
except Exception:
    print(f"CLI_RESTART_BLOCKED_{stage}")
    sys.exit(1)
finally:
    for child in children:
        if child.poll() is None:
            child.kill()
        child.communicate()

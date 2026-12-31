"""Two disposable loopback peers; native recv pipe is the ordering barrier, not time."""
import json
import os
from pathlib import Path
import signal
import socket
import struct
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit


def response(peer):
    data = bytearray()
    while True:
        part = peer.recv(16384)
        if not part:
            break
        data.extend(part)
    header, body = bytes(data).split(b"\r\n\r\n", 1)
    assert header.split(b"\r\n")[0] == b"HTTP/1.1 200 Response"
    assert json.loads(body) == {"protocolVersion": 1, "status": "ok"}


def read_count(barrier, expected):
    received = 0
    while received < expected:
        event = barrier.read(8)
        assert len(event) == 8, "server exited before native read barrier"
        received += struct.unpack("=Q", event)[0]
    assert received == expected


def completed_bodies(address, barrier):
    for size in (0, 11, 4097, 8388608):
        with socket.create_connection((address.hostname, address.port)) as peer:
            header = (b"GET /v1/health HTTP/1.1\r\nHost: localhost\r\n"
                      + f"Content-Length: {size}\r\n\r\n".encode())
            peer.sendall(header)
            read_count(barrier, len(header))
            for offset in range(0, size, 4096):
                body = b"b" * min(4096, size - offset)
                peer.sendall(body)
                read_count(barrier, len(body))
            response(peer)


def main():
    binary, interposer = map(lambda arg: str(Path(arg).resolve()), sys.argv[1:])
    with tempfile.TemporaryDirectory(prefix="nanosync-ingress-") as scratch:
        root = Path(scratch) / "server"
        subprocess.run([binary, "--disposable-init", str(root)], check=True,
                       stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        read_fd, write_fd = os.pipe()
        child = None
        peers = []
        try:
            child = subprocess.Popen(
                [binary, "--disposable-existing", str(root), "--port", "0"],
                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                pass_fds=(write_fd,), env={**os.environ, "LD_PRELOAD": interposer,
                                          "NS_TEST_RECV_FD": str(write_fd)})
            os.close(write_fd)
            write_fd = -1
            url = child.stdout.readline().decode().strip()
            address = urlsplit(url)
            assert address.scheme == "http" and address.hostname == "127.0.0.1"

            first = socket.create_connection((address.hostname, address.port))
            peers.append(first)
            fragment = b"GET /v1/health HTTP/1.1\r\nHost: localhost\r\n"
            first.sendall(fragment)
            with os.fdopen(os.dup(read_fd), "rb") as barrier:
                read_count(barrier, len(fragment))
            # Only now create the second peer: first is accepted/read and cannot yet complete.
            second = socket.create_connection((address.hostname, address.port))
            peers.append(second)
            second.sendall(fragment + b"\r\n")
            response(second)
            second.close()
            first.sendall(b"\r\n")
            response(first)
            first.close()
            with os.fdopen(os.dup(read_fd), "rb") as barrier:
                # Drain the two completed health reads before checking body-bearing requests.
                read_count(barrier, len(fragment) + 4)
                completed_bodies(address, barrier)
            child.send_signal(signal.SIGTERM)
            stdout, stderr = child.communicate()
            assert child.returncode == 0 and stdout == b"" and stderr == b""
            assert not (root / ".sync-owner").exists()
            with socket.socket() as probe:
                assert probe.connect_ex((address.hostname, address.port)) == 111
            print("native partial-read barrier -> second health 200 -> first health 200; "
                  "empty/11/4097/8388608-byte bodies decoded; "
                  "SIGTERM 0, listener/lease released; RECEIVE ONLY")
        finally:
            for peer in peers:
                peer.close()
            if child is not None and child.poll() is None:
                child.kill()
                child.communicate()
            os.close(read_fd)
            if write_fd >= 0:
                os.close(write_fd)
    assert not Path(scratch).exists()


if __name__ == "__main__":
    main()

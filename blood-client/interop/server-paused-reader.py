"""Owned ordinary loopback reader: stop socket reads after a normal response prefix."""
import json
import socket
import sys

config = json.loads(sys.stdin.buffer.readline())
assert config["host"] == "127.0.0.1"
with socket.create_connection((config["host"], config["port"])) as peer:
    peer.sendall(config["request"].encode("ascii"))
    prefix = bytearray()
    while True:
        chunk = peer.recv(16384)
        assert chunk, "EOF before response prefix"
        prefix.extend(chunk)
        split = prefix.find(b"\r\n\r\n")
        if split >= 0 and len(prefix) > split + 4:
            break
        assert len(prefix) <= 65536, "oversized response headers"
    sys.stdout.buffer.write(prefix)
    sys.stdout.buffer.flush()
    # No socket recv occurs between this prefix and the parent's explicit resume.
    assert sys.stdin.buffer.readline() == b"R\n"
    while chunk := peer.recv(65536):
        sys.stdout.buffer.write(chunk)
    sys.stdout.buffer.flush()

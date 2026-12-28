"""Check pins and the compiled host ABI; this never launches a mobile runtime."""

import ctypes
import json
from pathlib import Path
import re
import sys


REVISION = "3a38d458aedd8ffe67a973c8a4335eb111914897"
ROOT = Path(__file__).resolve().parent


def check_pins():
    manifest = (ROOT / "package.blood").read_text()
    assert 'url: "https://github.com/FireSquid6/blood-mobile.git"' in manifest
    assert f'rev: "{REVISION}"' in manifest
    assert 'path: "framework"' in manifest
    assert 'toolchain: "0.0.23"' in (ROOT.parent / "workspace.blood").read_text()
    lock = (ROOT.parent / "package.lock").read_text()
    dependency = re.search(r'LockedDep \{\s+name: "mobile"\s+([^}]+)\}', lock)
    assert dependency is not None
    assert f'commit: "{REVISION}"' in dependency[1]
    assert 'url: "https://github.com/FireSquid6/blood-mobile.git"' in dependency[1]
    assert 'path: "framework"' in dependency[1] and 'hash: "blake3:' in dependency[1]
    runtime = json.loads((ROOT / "flake.lock").read_text())["nodes"]["runtime"]
    assert runtime["flake"] is False
    for source in (runtime["original"], runtime["locked"]):
        assert source["type"] == "github" and source["owner"] == "FireSquid6"
        assert source["repo"] == "blood-mobile" and source["rev"] == REVISION
    assert runtime["locked"]["narHash"].startswith("sha256-")
    assert f'github:FireSquid6/blood-mobile/{REVISION}' in (ROOT / "flake.nix").read_text()


def check_abi(library):
    pointer = ctypes.POINTER(ctypes.c_ubyte)
    pair = [pointer, ctypes.c_size_t]
    library.mobile_step.argtypes = pair * 2
    library.mobile_dispatch.argtypes = pair * 3
    library.mobile_step.restype = library.mobile_dispatch.restype = ctypes.c_uint64
    library.blood_last_trap_code.restype = ctypes.c_int32

    def call(event, state=None, capacity=4096):
        incoming = (ctypes.c_ubyte * len(event)).from_buffer_copy(event)
        output = (ctypes.c_ubyte * capacity)(*([42] * capacity))
        if state is None:
            size = library.mobile_step(incoming, len(event), output, capacity)
        else:
            previous = (ctypes.c_ubyte * len(state)).from_buffer_copy(state)
            size = library.mobile_dispatch(incoming, len(event), previous, len(state), output, capacity)
        assert library.blood_last_trap_code() == 0
        return size, bytes(output)

    event = b'{"app":"nanosync","action":"ios","value":"synthetic-secret"}'
    size, short = call(event, b"", 3)
    assert size > 3 and short == b"***"
    exact, packet = call(event, b"", size)
    assert exact == size and call(event, b"", size) == (size, packet)
    state_size = int.from_bytes(packet[:4], "little")
    assert packet[4:4 + state_size] == b"ios"
    frame = json.loads(packet[4 + state_size:])
    assert frame["state"] == "" and frame["root"]["key"] == "ios"
    assert not frame["persist"] and frame["effects"] == []
    assert b"synthetic-secret" not in packet
    json_size, encoded = call(event)
    legacy = json.loads(encoded[:json_size])
    assert legacy == {**frame, "state": "ios"}
    for invalid in (b"{", b"{}", b'{"app":"sync"}', b'\xff', b" " * 16385):
        rejected, untouched = call(invalid, b"")
        assert rejected == 0 and untouched == b"*" * 4096
    for state in (b"synthetic-secret", b'\xff', b" " * 33):
        rejected, untouched = call(b'{"app":"nanosync"}', state)
        assert rejected == 0 and untouched == b"*" * 4096


if __name__ == "__main__":
    check_pins()
    library = ctypes.CDLL(str(Path(sys.argv[1]).resolve()))
    try:
        check_abi(library)
    finally:
        library.blood_thread_leave()
    print("Pinned sources and host C ABI checks passed (not Android/iOS verification).")

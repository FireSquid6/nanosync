#!/usr/bin/env python3
"""Local GUI test double; never accesses nanosync state or starts a daemon."""
import json
import os
from pathlib import Path
import sys


def main():
    directory = Path(os.environ["NANOSYNC_DESKTOP_FIXTURE_DIRECTORY"])
    args = sys.argv[1:]
    with (directory / "calls.jsonl").open("a") as log:
        log.write(json.dumps(args) + "\n")
    state_path = directory / "state.json"
    state = json.loads(state_path.read_text())
    # File-backed explicit modes let runtime tests switch state without clocks.
    if state.get("mode") == "malformed":
        print("not JSON")
        return 0
    if state.get("mode") == "offline":
        failure = {"ok": False, "code": "DAEMON_UNAVAILABLE", "message": "fixture"}
        print(json.dumps(failure), file=sys.stderr)
        return 2

    assert args[-4:] == ["--json", "--non-interactive", "--client-dir", str(directory)]
    command = args[:-4]
    point = {
        "connectionId": "point-1",
        "paused": state.get("paused", False),
        "running": False,
        "error": None,
        "lastSuccess": state.get("lastSuccess"),
    }
    root = "/home/demo/Documents"
    toggles = (["client", "vaults", verb, "--path", root] for verb in ("pause", "resume"))
    if command == ["client", "connections", "view"]:
        data = {
            "connections": [{
                "serverId": "server-1",
                "alias": "Home server",
                "url": "https://sync.example.test",
                "deviceId": "device-1",
                "status": "approved",
            }],
            "pending": [{
                "alias": "Work",
                "url": "https://work.example.test",
                "deviceId": "device-2",
                "deviceName": "Linux desktop",
                "status": "pending",
                "verificationCode": "481 029",
            }],
        }
    elif command == ["client", "vaults", "view"]:
        binding = {
            "connectionId": "point-1",
            "serverId": "server-1",
            "serverAlias": "Home server",
            "vaultId": "vault-documents",
            "root": root,
        }
        data = {"bindings": [] if state.get("mode") == "empty" else [binding]}
    elif command == ["client", "status"]:
        data = {"points": [] if state.get("mode") == "empty" else [point]}
    elif command == ["client", "sync", "--path", root]:
        state["lastSuccess"] = 1700000000000
        state_path.write_text(json.dumps(state))
        data = {"synced": True}
    elif command in toggles:
        state["paused"] = command[2] == "pause"
        state_path.write_text(json.dumps(state))
        data = {"paused": state["paused"]}
    else:
        raise AssertionError(f"Unexpected GUI command: {command!r}")
    print(json.dumps({"ok": True, "code": "OK", "data": data}))
    return 0


if __name__ == "__main__":
    sys.exit(main())

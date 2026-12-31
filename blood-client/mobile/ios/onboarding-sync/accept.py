#!/usr/bin/env python3
import argparse
import base64
import json
import os
from pathlib import Path
import re
import signal
import subprocess
import sys
import tempfile
import uuid

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent / "live-sync"))
import accept as live

BUNDLE = "org.nanosync.blood.onboardingsync"
UUID4 = r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"
PHASES = ("pending", "approved-wrong-key-refused", "recovered", "published",
          "evicted", "cold-download", "reopened")


def private_input(container, name, payload):
    path = container / name
    descriptor = os.open(path, os.O_WRONLY | os.O_NOFOLLOW | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "wb") as secret:
        secret.write(payload)


def launch(sim, udid, phase, port, vault, forbidden):
    command = sim + ["launch", "--console-pty", "--terminate-running-process"]
    command += [udid, BUNDLE, str(phase), str(port), vault]

    result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120)
    live.require(all(secret not in result.stdout and base64.b64encode(secret) not in result.stdout
                     for secret in forbidden), "private input leaked into simulator output")
    lines = result.stdout.decode(errors="replace").splitlines()
    pattern = rf"PASS phase={phase} pid=([1-9][0-9]*) device=({UUID4})"
    matches = [match for line in lines if (match := re.fullmatch(pattern, line))]
    if len(matches) != 1 or result.returncode:
        # Only fixed native errors and numeric OS/ABI status can cross this boundary.
        failure = (r"FAIL (?:input|namespace|locked|bytes|recovery|transport|native|"
                   r"(?:io|anchor|blood)\([-0-9, ]+\)|"
                   r"enrollment (?:origin|input|busy|alreadyRecorded|noRecord|keychain|random|"
                   r"network|redirect|bodySize|invalidReply|http\([0-9]+\))|"
                   r"vault (?:rejected|trapped|invalidKey|keyMismatch))")
        safe = next((line for line in lines if re.fullmatch(failure, line)), "missing native marker")
        raise RuntimeError(f"phase={phase} {safe} (simctl {result.returncode})")
    print(f"{matches[0][0]} {PHASES[phase]}", flush=True)
    return matches[0].groups()


def verify_server(root, device, vault):
    # Read only non-secret identity and head results, never token/digest values.
    program = """import json, pathlib, sqlite3, sys
root, vault = sys.argv[1:]
with sqlite3.connect((pathlib.Path(root) / 'state/metadata.sqlite').as_uri() + '?mode=ro', uri=True) as db:
    session = db.execute('SELECT device_id FROM password_sessions').fetchall()
    enrollment = db.execute('SELECT device_id, state, platform FROM enrollment_requests').fetchall()
    accepted = db.execute('SELECT current_head_revision_id, current_sequence FROM server_state WHERE vault_id=?', (vault,)).fetchone()
    author = db.execute('SELECT creating_device_id FROM revisions WHERE vault_id=? AND accepted_sequence=2', (vault,)).fetchall()
print(json.dumps([session, enrollment, accepted, author]))
"""
    command = live.REMOTE_IN + ["python3", "-", root, vault]
    rows = json.loads(live.output(command, data=program.encode()))
    live.require(rows == [[[device]], [[device, "approved", "ios"]], [live.REVISION, 2], [[device]]],
                 "server did not retain exactly one approved session and its publication")


def replica_slot(library, vault, port, device):
    binding = json.loads((library / "onboarding").read_bytes())
    keys = {"device", "uploader", "port", "vault", "handle", "slot", "root", "journal"}
    live.require(set(binding) == keys and binding["device"].lower() == binding["uploader"].lower() == device
                 and binding["vault"].lower() == vault and binding["port"] == port,
                 "nonsecret binding scope mismatch")
    slot = library / str(uuid.UUID(binding["handle"])).upper()
    live.require(slot.is_dir() and not slot.is_symlink(), "native slot missing")
    return slot


def transfer(sim, udid, guest, root, vault, password, port, control):
    live.require(re.fullmatch(UUID4, vault), "invalid fixture vault")
    location = live.output(sim + ["get_app_container", udid, BUNDLE, "data"]).decode().strip()
    container = Path(location).resolve(strict=True)
    live.require(container.is_dir() and container.is_relative_to(guest),
                 "app container outside owned simulator")
    library = container / "Library"
    forbidden = [password.encode()]
    pids = set()
    devices = set()
    inputs = (".onboarding-password", ".onboarding-recovery", ".live-sync-bootstrap")

    def phase(number):
        pid, device = launch(sim, udid, number, port, vault, forbidden)
        live.require(pid not in pids, "expected a fresh native process")
        pids.add(pid)
        devices.add(device)
        live.require(len(devices) == 1, "native identity changed across launches")
        live.require(not any(os.path.lexists(container / name) for name in inputs),
                     "private input left behind")
        return device

    private_input(container, inputs[0], forbidden[0])
    device = phase(0)
    records = live.owner(root, "pending", {})
    live.require(len(records) == 1 and records[0]["deviceId"] == device and records[0]["platform"] == "ios",
                 "native pending UUID differs from owner's only pending record")
    decision = {"protocolVersion": 1, "deviceId": device, "decision": "approve"}
    live.owner(root, "decide", decision)
    phase(1)
    live.require(not (library / "onboarding").exists(), "replica created before recovery")

    display = live.recovery(control, f"{root}/recovery.key")
    forbidden.append(display)
    private_input(container, inputs[1], display)
    phase(2)
    phase(3)
    slot = replica_slot(library, vault, port, device)
    payload = bytes((index * 31 + index // 251) % 256 for index in range(4_206_649))
    expected = {live.FILENAME: payload}
    live.require(live.files(slot) == expected, "published fixture bytes mismatch")
    phase(4)
    live.require(live.files(slot) == {}, "evicted fixture still present")
    phase(5)
    live.require(live.files(slot) == expected, "downloaded fixture bytes mismatch")
    phase(6)
    head = (live.REVISION, 2)
    live.verify_clean(slot, head, head, expected)
    verify_server(root, device, vault)
    print(f"PASS one approved session; live head=2/{live.REVISION}; cold hydration two chunks; "
          f"exact bytes={len(payload)} sha256={live.sha(payload)}; clean journal", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("tools", help="private minibox-one directory containing pinned server and CLI")
    args = parser.parse_args()
    live.require(re.fullmatch(r"/tmp/nanosync-ios-live-tools\.[A-Za-z0-9]{8}", args.tools),
                 "unexpected tools path")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="ios-onboarding-sync-", dir="/private/tmp") as directory:
        work = Path(directory)
        archive = args.archive.resolve(strict=True)
        build = ["bash", live.SOURCE / "build.sh", work, archive, "--onboarding"]
        subprocess.run(build, check=True, timeout=600)
        with live.simulator(work) as (sim, udid, guest), live.server(args.tools) as fixture:
            root, vault, password, remote_port = fixture
            with live.forward(work, remote_port) as (port, control):
                transfer(sim, udid, guest, root, vault, password, port, control)
    print("CLEANUP removed local scratch, native app and journal state", flush=True)


if __name__ == "__main__":
    def interrupted(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)
    try:
        main()
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError,
            OSError, ValueError, KeyError) as error:
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        raise SystemExit(f"Onboarding sync stopped: {detail}") from None

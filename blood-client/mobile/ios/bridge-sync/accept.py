#!/usr/bin/env python3
import argparse
import base64
from contextlib import contextmanager
import importlib.util
import os
from pathlib import Path
import re
import selectors
import shutil
import signal
import subprocess
import tempfile
import time

source = Path(__file__).resolve().parent.parent / "onboarding-sync/accept.py"
spec = importlib.util.spec_from_file_location("onboarding_accept", source)
onboarding = importlib.util.module_from_spec(spec)
spec.loader.exec_module(onboarding)

live = onboarding.live
BUNDLE = "org.nanosync.blood.bridgesync"


def completion(stream, captured):
    marker = re.compile(rb"^BRIDGE ([^\r\n]+)\r?\n", re.M)
    deadline = time.monotonic() + 90
    with selectors.DefaultSelector() as ready:
        ready.register(stream, selectors.EVENT_READ)
        while len(captured) < 65536 and ready.select(max(0, deadline - time.monotonic())):
            chunk = os.read(stream.fileno(), 4096)
            live.require(chunk, "app exited without a bridge completion")
            captured.extend(chunk)
            if matches := marker.findall(captured):
                return matches
    raise RuntimeError("no bridge completion")


@contextmanager
def launch(sim, udid, number, expected, port, vault, forbidden):
    command = sim + ["launch", "--console-pty", "--terminate-running-process", udid, BUNDLE]
    command += [str(number), str(port), vault, "--fixture-event"]
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as process:
        captured = bytearray()
        try:
            markers = completion(process.stdout, captured)
            live.require(markers == [b"committed " + expected.encode()],
                         f"unexpected bridge result for phase {number}")
            print(f"PASS harness phase={number}, mobile_dispatch committed {expected}", flush=True)
            yield
        finally:
            try:
                subprocess.run(sim + ["terminate", udid, BUNDLE], capture_output=True, timeout=30)
                tail, _ = process.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                tail, _ = process.communicate()
            captured.extend(tail)
            live.require(all(secret not in captured and base64.b64encode(secret) not in captured
                             for secret in forbidden), "private input appeared in app output")


def exercise(sim, udid, guest, root, vault, password, port, control, screenshot):
    path = live.output(sim + ["get_app_container", udid, BUNDLE, "data"]).decode().strip()
    container = Path(path).resolve(strict=True)
    live.require(container.is_dir() and container.is_relative_to(guest),
                 "app container outside owned simulator")
    library = container / "Library"
    forbidden = [password.encode()]
    password_file, recovery_file = ".onboarding-password", ".onboarding-recovery"
    onboarding.private_input(container, password_file, forbidden[0])
    with launch(sim, udid, 0, "pending", port, vault, forbidden):
        live.require(not os.path.lexists(container / password_file), "password input remains")
        records = live.owner(root, "pending", {})
        live.require(len(records) == 1 and records[0]["platform"] == "ios",
                     "expected one native pending record")
        device = records[0]["deviceId"]
        live.require(re.fullmatch(onboarding.UUID4, device), "invalid pending device")
        live.owner(root, "decide", {"protocolVersion": 1, "deviceId": device, "decision": "approve"})

    with launch(sim, udid, 1, "approved", port, vault, forbidden):
        live.require(not (library / "onboarding").exists(), "replica created before recovery")

    forbidden.append(live.recovery(control, f"{root}/recovery.key"))
    onboarding.private_input(container, recovery_file, forbidden[-1])
    with launch(sim, udid, 2, "recovered", port, vault, forbidden):
        live.require(not os.path.lexists(container / recovery_file), "recovery input remains")

    with launch(sim, udid, 3, "published", port, vault, forbidden):
        slot = onboarding.replica_slot(library, vault, port, device)
        payload = bytes((index * 31 + index // 251) % 256 for index in range(4_206_649))
        head = (live.REVISION, 2)
        with live.journal(slot) as database:
            observed = database.execute(
                "SELECT revision, sequence FROM heads WHERE kind='observed'"
            ).fetchone()
        live.require(observed and observed[1] == 1, "published journal did not observe the starting head")
        live.verify_clean(slot, head, observed, {live.FILENAME: payload})
        onboarding.verify_server(root, device, vault)
        print(f"PASS one approved session; live head=2/{live.REVISION}; two chunks; "
              f"exact bytes={len(payload)} sha256={live.sha(payload)}; clean journal", flush=True)
        live.output(sim + ["io", udid, "screenshot", screenshot])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("tools")
    parser.add_argument("screenshot", type=Path, help="new PNG file for the rendered publish result")
    args = parser.parse_args()
    live.require(re.fullmatch(r"/tmp/nanosync-ios-live-tools\.[A-Za-z0-9]{8}", args.tools),
                 "unexpected tools path")
    live.require(not os.path.lexists(args.screenshot), "screenshot destination already exists")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="ios-bridge-sync-", dir="/private/tmp") as directory:
        work = Path(directory)
        shot = work / "published.png"
        archive = args.archive.resolve(strict=True)
        build = ["bash", live.SOURCE / "build.sh", work, archive, "--bridge-sync"]
        subprocess.run(build, check=True, timeout=600)
        app = work / "NanosyncLiveSync.app"
        subprocess.run(["codesign", "--verify", "--strict", app], check=True)

        with live.simulator(work) as (sim, udid, guest), live.server(args.tools) as fixture:
            root, vault, password, remote_port = fixture
            with live.forward(work, remote_port) as (port, control):
                exercise(sim, udid, guest, root, vault, password, port, control, shot)
        with args.screenshot.open("xb") as target, shot.open("rb") as source:
            shutil.copyfileobj(source, target)
    print("CLEANUP removed local build, simulator app, Keychain and journal", flush=True)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, signal.default_int_handler)
    try:
        main()
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError,
            OSError, ValueError, KeyError) as error:
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        raise SystemExit(f"Bridge sync stopped: {detail}") from None

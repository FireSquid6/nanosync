import argparse
import json
import re
import shutil
import signal
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


CAPABILITY_PATH = "/v1/capabilities"
CAPABILITIES = json.dumps({
    "protocolVersions": [1],
    "revisionFormatVersions": [1],
    "objectFormatVersions": [1],
    "objectTypes": ["chunk", "manifest"],
    "webAdministration": {"enabled": False},
    "limits": {
        "maximumObjectCiphertextBytes": 4194412,
        "maximumReferencesPerRevision": 20000,
        "maximumParents": 2,
        "maximumPresenceQuery": 1000,
        "maximumPageSize": 1000,
        "maximumJsonMetadataBytes": 8388608,
        "maximumIdempotencyKeyLength": 32,
        "chunkSizeBytes": 4194304,
    },
}).encode()
RESPONSES = [
    (200, CAPABILITIES),
    (201, CAPABILITIES),
    (302, CAPABILITIES),
    (200, CAPABILITIES.replace(b'"protocolVersions": [1]', b'"protocolVersions": [2]')),
    (200, b"{broken"),
    (200, b"\xff"),
    (200, b""),
    (200, CAPABILITIES.ljust(16 * 1024 + 1)),
]


class Fixture(HTTPServer):
    def __init__(self):
        super().__init__(("127.0.0.1", 0), Handler)
        self.hits = 0
        self.rejected = False


class Handler(BaseHTTPRequestHandler):
    timeout = 30  # An incomplete request must not wedge fixture shutdown.

    def log_message(self, *_args):
        # Never echo unsanitized paths, headers, or response data.
        return

    def send_error(self, code, message=None, explain=None):
        self.server.rejected = True
        self.send_response(code)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        fixture = self.server
        expected_host = f"127.0.0.1:{fixture.server_port}"
        forbidden = {"cookie", "authorization", "proxy-authorization", "transfer-encoding"}
        if (self.path != CAPABILITY_PATH or self.headers.get_all("Host") != [expected_host]
                or self.headers.get("Accept") != "application/json"
                or forbidden.intersection(name.lower() for name in self.headers.keys())
                or self.headers.get("Content-Length", "0") != "0"
                or fixture.hits >= len(RESPONSES)):
            self.send_error(400)
            return

        status, body = RESPONSES[fixture.hits]
        fixture.hits += 1
        self.send_response(status)
        if status == 302:
            self.send_header("Location", "/redirect-must-not-be-requested")
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def probe(sim, udid, build):
    with Fixture() as fixture:
        thread = threading.Thread(target=fixture.serve_forever)
        thread.start()
        try:
            port = str(fixture.server_port)
            print(f"READY: owned fixture listening on 127.0.0.1:{port}", flush=True)
            subprocess.run(sim + ["spawn", udid, str(build / "discovery-release"), port],
                           check=True, timeout=120)
            if fixture.hits or fixture.rejected:
                raise SystemExit("FAIL: release touched the fixture")
            subprocess.run(sim + ["spawn", udid, str(build / "discovery-debug"), port],
                           check=True, timeout=120)
        finally:
            fixture.shutdown()
            thread.join()
        if fixture.rejected or fixture.hits != len(RESPONSES):
            raise SystemExit("FAIL: unexpected fixture traffic")
        print(f"PASS: {fixture.hits} exact GETs; no redirect follow, cookie, credential or request body")
    print("CLEANUP: fixture listener closed")


def live_probe(sim, udid, build, port):
    listener = subprocess.run(
        ["lsof", "-nP", f"-iTCP@127.0.0.1:{port}", "-sTCP:LISTEN"],
        stdout=subprocess.DEVNULL, timeout=10,
    )
    if listener.returncode != 0:
        raise SystemExit("FAIL: live loopback forward is not listening")
    print(f"READY: live loopback listener on 127.0.0.1:{port}", flush=True)
    subprocess.run(sim + ["spawn", udid, str(build / "discovery-debug"),
                          "--live-loopback-port", port], check=True, timeout=120)


def loopback_port(value):
    if not re.fullmatch(r"[1-9][0-9]{0,4}", value) or int(value) > 65535:
        raise argparse.ArgumentTypeError("live loopback port must be in 1..65535")
    return value


def accept(build, live_port):
    device_set = tempfile.mkdtemp(prefix="discovery-sim-", dir=build)
    sim = ["xcrun", "simctl", "--set", device_set]
    print(f"PRIVATE: simulator device set {device_set}", flush=True)
    udid = subprocess.check_output(sim + [
        "create", "Nanosync Discovery", "com.apple.CoreSimulator.SimDeviceType.iPhone-17",
        "com.apple.CoreSimulator.SimRuntime.iOS-27-2",
    ], text=True).strip()
    try:
        print(f"OWNED: simulator {udid}", flush=True)
        subprocess.run(sim + ["boot", udid], check=True, timeout=120)
        subprocess.run(sim + ["bootstatus", udid], check=True, timeout=240)
        probe(sim, udid, build)
        if live_port is not None:
            live_probe(sim, udid, build, live_port)
    finally:
        subprocess.run(sim + ["delete", udid], check=True, timeout=120)
        devices = subprocess.check_output(sim + ["list", "devices", "-j"], text=True)
        if any(json.loads(devices)["devices"].values()):
            raise SystemExit("FAIL: private device set is not empty")
        shutil.rmtree(device_set)
        print(f"CLEANUP: deleted {udid}; private device set verified empty and removed", flush=True)


def interrupted(signum, _frame):
    raise SystemExit(128 + signum)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("build", type=Path)
    parser.add_argument("--live-loopback-port", type=loopback_port)
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, interrupted)
    accept(args.build.resolve(strict=True), args.live_loopback_port)

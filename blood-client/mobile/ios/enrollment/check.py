#!/usr/bin/env python3
import base64
import json
import plistlib
import re
import signal
import subprocess
import tempfile
import threading
import uuid
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
PASSWORD = "fixture-\u00a3"
TOKEN = base64.urlsafe_b64encode(bytes(range(32))).rstrip(b"=").decode()
PASSWORD_PATH = "/v1/auth/password"
ENROLLMENT_PATH = "/v1/auth/enrollments"


class Fixture(HTTPServer):
    def __init__(self, stop_app):
        super().__init__(("127.0.0.1", 0), Handler)
        self.stop_app = stop_app
        self.interrupted = threading.Event()
        self.password_hits = 0
        self.enrollment_hits = 0
        self.failure = False
        self.frozen = None

    def handle_error(self, *_args):
        self.failure = True


class Handler(BaseHTTPRequestHandler):
    timeout = 15

    def log_message(self, *_args):
        return

    def send_error(self, *_args, **_kwargs):
        self.server.failure = True
        self.reply(400, b"")

    def do_POST(self):
        host = f"127.0.0.1:{self.server.server_port}"
        forbidden = ("Cookie", "Proxy-Authorization", "Transfer-Encoding")
        if (self.path not in {PASSWORD_PATH, ENROLLMENT_PATH} or self.headers.get_all("Host") != [host]
                or self.headers.get("Accept") != "application/json"
                or self.headers.get("Content-Type") != "application/json"
                or any(name in self.headers for name in forbidden)):
            self.send_error(400)
            return
        lengths = self.headers.get_all("Content-Length", [])
        length = int(lengths[0]) if len(lengths) == 1 and re.fullmatch(r"[0-9]{1,4}", lengths[0]) else 0
        if not 1 <= length <= 2048:
            self.send_error(400)
            return
        wire = self.rfile.read(length)
        body = json.loads(wire)
        if self.path == PASSWORD_PATH:
            self.password(body)
        else:
            self.enrollment(wire, body)

    def password(self, body):
        fixture = self.server
        expected = {"protocolVersion": 1, "password": PASSWORD}
        if ("Authorization" in self.headers or body != expected
                or fixture.password_hits >= 6 or fixture.enrollment_hits):
            self.send_error(400)
            return
        index = fixture.password_hits
        fixture.password_hits += 1
        auth = dict(protocolVersion=1, status="authenticated", sessionToken=TOKEN,
                    expiresAtMs=2_000_000_000_000)
        mutations = {1: {"protocolVersion": 2}, 2: {"status": "pending"},
                     3: {"sessionToken": TOKEN[:-1] + "B"}}  # Nonzero unused bits.
        auth.update(mutations.get(index, {}))
        if index == 4:
            self.reply(307, b"", Location="/must-not-redirect")
            return
        self.reply(202 if index == 0 else 200, json.dumps(auth).encode(),
                   **{"Set-Cookie": "fixture=ignore; Path=/"})

    def enrollment(self, wire, body):
        fixture = self.server
        if (self.headers.get_all("Authorization") != [f"Bearer {TOKEN}"] or fixture.password_hits != 6
                or fixture.enrollment_hits >= 12 or not valid_submission(body)
                or (fixture.frozen is not None and wire != fixture.frozen)):
            self.send_error(400)
            return
        fixture.frozen = wire
        index = fixture.enrollment_hits - 1
        if index == -1:
            # End the first process with the POST received and no response sent.
            fixture.stop_app()
            fixture.enrollment_hits += 1
            fixture.interrupted.set()
            return
        fixture.enrollment_hits += 1
        reply = dict(protocolVersion=1, status="pending", deviceId=body["deviceId"])
        if index == 0:
            self.reply(202, b"{", length=100)
            return
        mutations = {1: {"deviceId": str(uuid.UUID(int=0))}, 2: {"protocolVersion": 2},
                     3: {"status": "authenticated"}, 4: {"status": "approved"}}
        reply.update(mutations.get(index, {}))
        if index == 5:
            self.reply(307, b"", Location="/must-not-redirect")
            return
        if index in (6, 7):
            self.reply(202, b" " * 4097, omit_length=index == 7)
            return
        mime = "text/plain" if index == 8 else "application/json"
        self.reply(401 if index == 9 else 202, json.dumps(reply).encode(), mime=mime)

    def reply(self, status, body, *, length=None, omit_length=False, mime="application/json", **headers):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        if not omit_length:
            self.send_header("Content-Length", str(len(body) if length is None else length))
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)


def valid_submission(body):
    if not isinstance(body, dict) or set(body) != {
            "protocolVersion", "deviceId", "displayName", "platform", "clientVersion", "fingerprint"}:
        return False
    device_id = uuid.UUID(body["deviceId"])
    fingerprint = body["fingerprint"].encode()
    decoded = base64.urlsafe_b64decode(fingerprint + b"=")
    return (body["protocolVersion"] == 1 and body["displayName"] == "iOS fixture"
            and body["platform"] == "ios" and body["clientVersion"] == "1"
            and device_id.version == 4 and str(device_id) == body["deviceId"]
            and len(decoded) == 32 and base64.urlsafe_b64encode(decoded).rstrip(b"=") == fingerprint)


def swiftc(sdk, target, *args):
    sdk_path = subprocess.check_output(["xcrun", "--sdk", sdk, "--show-sdk-path"], text=True).strip()
    command = ["xcrun", "--sdk", sdk, "swiftc", "-sdk", sdk_path, "-target", target,
               "-swift-version", "6", "-warnings-as-errors"]
    subprocess.run([*command, SOURCE / "EnrollmentWorker.swift", *args], check=True, timeout=120)


def build(work, mode, bundle):
    app = work / mode / "EnrollmentCheck.app"
    app.mkdir(parents=True)
    (app / "Info.plist").write_bytes(plistlib.dumps({
        "CFBundleIdentifier": bundle, "CFBundleExecutable": "EnrollmentCheck",
        "CFBundlePackageType": "APPL", "CFBundleName": "EnrollmentCheck",
        "CFBundleVersion": "1", "CFBundleShortVersionString": "1.0",
        "MinimumOSVersion": "18.0", "UIDeviceFamily": [1, 2], "UILaunchScreen": {},
        "UIApplicationSceneManifest": {"UIApplicationSupportsMultipleScenes": False},
    }))
    entitlement = work / "Simulator.entitlements"
    entitlement.write_bytes(plistlib.dumps({"application-identifier": bundle}))
    flags = ["-D", "DEBUG"] if mode == "debug" else ["-O"]
    swiftc("iphonesimulator", "arm64-apple-ios18.0-simulator", *flags,
           "-Xlinker", "-sectcreate", "-Xlinker", "__TEXT", "-Xlinker", "__entitlements",
           "-Xlinker", entitlement, SOURCE / "Check.swift", "-o", app / "EnrollmentCheck")
    subprocess.run(["codesign", "-s", "-", "-f", app], check=True, timeout=30)
    return app


def launch(sim, udid, bundle, phase, port, marker):
    result = subprocess.run(sim + ["launch", "--console-pty", udid, bundle, phase, str(port)],
                            check=True, timeout=90, stdout=subprocess.PIPE, text=True)
    lines = result.stdout.splitlines()
    for line in lines:
        if line.startswith(("PASS:", "FAIL:")):
            print(line, flush=True)
    if any(line.startswith("FAIL:") for line in lines):
        raise SystemExit(f"Probe failed in {phase}")
    if marker and not any(line.startswith(marker) for line in lines):
        raise SystemExit(f"Missing pass marker for {phase}")


def probe(sim, udid, bundle, release, debug):
    def stop_app():
        subprocess.run(sim + ["terminate", udid, bundle], check=True, timeout=30)

    with Fixture(stop_app) as fixture:
        thread = threading.Thread(target=fixture.serve_forever)
        thread.start()
        try:
            port = fixture.server_port
            subprocess.run(sim + ["install", udid, release], check=True, timeout=60)
            launch(sim, udid, bundle, "release", port, "PASS: release")
            if fixture.failure or fixture.password_hits or fixture.enrollment_hits:
                raise SystemExit("Release reached loopback fixture")
            subprocess.run(sim + ["install", udid, debug], check=True, timeout=60)
            launch(sim, udid, bundle, "start", port, None)
            if not fixture.interrupted.wait(timeout=30) or fixture.failure:
                raise SystemExit("First process did not stop at the POST barrier")
            if (fixture.password_hits, fixture.enrollment_hits) != (6, 1):
                raise SystemExit("Wrong first-process traffic")
            print("PASS: terminated first process after reading POST, before sending any reply", flush=True)
            launch(sim, udid, bundle, "resume", port, "PASS: fresh process")
        finally:
            fixture.shutdown()
            thread.join()
        if fixture.failure or (fixture.password_hits, fixture.enrollment_hits) != (6, 12):
            raise SystemExit("Wrong fixture traffic after restart")
        print("PASS: six scoped password POSTs; twelve byte-identical enrollment POSTs;"
              " no redirect or cookies")
    print("CLEANUP: closed IPv4 loopback listener")


def check(work):
    swiftc("iphoneos", "arm64-apple-ios18.0", "-D", "DEBUG", "-typecheck")
    print("PASS: iOS device DEBUG typecheck (not a device run)", flush=True)
    bundle = "org.nanosync.enrollment.check." + uuid.uuid4().hex
    release = build(work, "release", bundle)
    debug = build(work, "debug", bundle)
    device_set = work / "devices"
    device_set.mkdir()
    sim = ["xcrun", "simctl", "--set", str(device_set)]
    udid = subprocess.check_output(sim + [
        "create", "Nanosync Enrollment Check", "com.apple.CoreSimulator.SimDeviceType.iPhone-17",
        "com.apple.CoreSimulator.SimRuntime.iOS-27-2",
    ], text=True, timeout=60).strip()
    try:
        print(f"OWNED: simulator {udid}", flush=True)
        subprocess.run(sim + ["boot", udid], check=True, timeout=120)
        subprocess.run(sim + ["bootstatus", udid], check=True, timeout=240)
        probe(sim, udid, bundle, release, debug)
    finally:
        subprocess.run(sim + ["delete", udid], check=True, timeout=120)
        listing = subprocess.check_output(sim + ["list", "devices", "-j"], text=True, timeout=30)
        if any(json.loads(listing)["devices"].values()):
            raise SystemExit("Private simulator set is not empty")
        print(f"CLEANUP: deleted {udid}; verified empty private device set", flush=True)


def interrupted(signum, _frame):
    raise SystemExit(128 + signum)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, interrupted)
    with tempfile.TemporaryDirectory(prefix="nanosync-enrollment-") as scratch:
        check(Path(scratch))

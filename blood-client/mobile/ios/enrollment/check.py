#!/usr/bin/env python3
import base64
import json
import os
import plistlib
import re
import select
import signal
import stat
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
PASSWORD = "fixture-\u00a3"
TOKEN = base64.urlsafe_b64encode(bytes(range(32))).rstrip(b"=").decode()
PASSWORD_PATH = "/v1/auth/password"
ENROLLMENT_PATH = "/v1/auth/enrollments"
LIVE_INPUT = ".enrollment-check-password"
RECOVERY_INPUT = ".enrollment-check-recovery"
PASSWORD_LIMIT = 1024
RECOVERY_LIMIT = 70
UUID_PATTERN = r"[0-9a-f]{8}-[0-9a-f]{4}-%s[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"
UUID4 = UUID_PATTERN % "4"
VAULT_UUID = UUID_PATTERN % "[1-8]"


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


def recovery_flags(work):
    recovery = SOURCE.parent / "recovery"
    subprocess.run(["bash", recovery / "build.sh", work, "--simulator-only"], check=True, timeout=240)
    artifact = work / "ios-sim-arm64"
    return ["-D", "NANOSYNC_VAULT_RECOVERY", "-Xcc", "-D__STDC_WANT_LIB_EXT1__=1",
            "-import-objc-header", artifact / "recovery.h", recovery / "VaultRecovery.swift",
            artifact / "libnanosync_ios_recovery.a"]


def build(work, mode, bundle, *, vault=None):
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
    if vault is not None:
        flags += recovery_flags(work)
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


def live_options(args):
    if not args:
        return None, None
    if (len(args) not in (2, 4) or args[0] != "--live-port"
            or not re.fullmatch(r"[1-9][0-9]{0,4}", args[1])):
        raise SystemExit("Usage: check.py [--live-port PORT [--vault-id UUID]]")
    vault = None
    if len(args) == 4:
        if args[2] != "--vault-id" or not re.fullmatch(VAULT_UUID, args[3]):
            raise SystemExit("Vault mode requires an exact lowercase vault UUID")
        vault = args[3]
    port = int(args[1])
    if port > 65535:
        raise SystemExit("Live port must be in 1..65535")
    if not stat.S_ISFIFO(os.fstat(sys.stdin.fileno()).st_mode):
        raise SystemExit("Live mode requires a non-tty stdin pipe")
    return port, vault


def pipe_line(fd, limit, timeout, label):
    deadline = time.monotonic() + timeout
    line = bytearray()
    complete = False
    try:
        # Do not buffer past LF: select() cannot see bytes held by a buffered reader.
        while len(line) <= limit:
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not select.select([fd], [], [], remaining)[0]:
                raise SystemExit(f"Timed out waiting for {label}")
            byte = os.read(fd, 1)
            if not byte:
                raise SystemExit(f"Unterminated {label}")
            if byte == b"\n":
                complete = True
                return line
            line.extend(byte)
        raise SystemExit(f"Oversized {label}")
    finally:
        if not complete:
            line[:] = bytearray(len(line))


def write_password(path, input_fd):
    print("READY: send disposable password", flush=True)
    password = pipe_line(input_fd, PASSWORD_LIMIT, 60, "password")
    try:
        if not password or b"\r" in password or b"\0" in password:
            raise SystemExit("Invalid password input")
        try:
            password.decode("utf-8")
        except UnicodeDecodeError:
            raise SystemExit("Invalid password encoding") from None
        write_private_input(path, password)
    finally:
        password[:] = bytearray(len(password))


def write_private_input(path, data):
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW
    fd = os.open(path, flags, 0o600)
    with os.fdopen(fd, "wb", buffering=0) as secret:
        os.fchmod(fd, 0o600)
        if secret.write(data) != len(data):
            raise SystemExit("Could not write complete private input")


def write_recovery(path, input_fd):
    print("READY: send recovery key", flush=True)
    recovery = pipe_line(input_fd, RECOVERY_LIMIT, 60, "recovery key")
    try:
        if not re.fullmatch(rb"(?:[a-z2-7]{5}-){11}[a-z2-7]{4}", recovery):
            raise SystemExit("Invalid recovery input")
        write_private_input(path, recovery)
    finally:
        recovery[:] = bytearray(len(recovery))


def live_launch(sim, udid, bundle, port, phase, marker, identifier=None):
    command = sim + [
        "launch", "--console-pty", "--terminate-running-process", udid, bundle, phase, str(port),
    ]
    if identifier is not None:
        command.append(identifier)
    try:
        result = subprocess.run(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=90)
    except subprocess.TimeoutExpired:
        raise SystemExit(f"Timed out waiting for {phase}") from None

    lines = result.stdout.splitlines()
    pattern = marker.encode("ascii") + b" (" + VAULT_UUID.encode("ascii") + b")"
    matches = [match[1].decode("ascii") for line in lines if (match := re.fullmatch(pattern, line))]
    failed = any(line.startswith(b"FAIL:") for line in lines)
    if result.returncode or failed or len(matches) != 1:
        raise SystemExit(f"{phase} did not return its expected marker")
    if marker == "PENDING":
        if not re.fullmatch(UUID4, matches[0]):
            raise SystemExit("Pending UUID is not canonical UUIDv4")
    elif matches[0] != identifier:
        raise SystemExit(f"{phase} returned the wrong UUID")
    return matches[0]


@contextmanager
def one_shot_input(path):
    try:
        yield
        if os.path.lexists(path):
            raise SystemExit("App did not consume its one-shot input")
    finally:
        path.unlink(missing_ok=True)


def live_probe(sim, udid, bundle, debug, device_set, live):
    port, input_fd, vault = live
    subprocess.run(sim + ["install", udid, debug], check=True, timeout=60)
    container = subprocess.check_output(sim + ["get_app_container", udid, bundle, "data"],
                                        text=True, timeout=30).strip()
    sandbox = Path(container).resolve(strict=True)
    if not sandbox.is_dir() or not sandbox.is_relative_to((device_set / udid).resolve(strict=True)):
        raise SystemExit("App data container is outside the owned simulator")
    secret = sandbox / LIVE_INPUT
    with one_shot_input(secret):
        write_password(secret, input_fd)
        pending = live_launch(sim, udid, bundle, port, "live-start", "PENDING", vault)

    print(f"PENDING {pending}", flush=True)
    confirmation = f"APPROVED {pending}".encode("ascii")
    if pipe_line(input_fd, len(confirmation), 300, "owner approval confirmation") != confirmation:
        raise SystemExit("Owner approval confirmation must name the exact pending UUID")
    approved = live_launch(sim, udid, bundle, port, "live-resume", "APPROVED", pending)
    print(f"APPROVED {approved}", flush=True)
    if vault is not None:
        live_vault_probe(sim, udid, bundle, port, vault, sandbox / RECOVERY_INPUT, input_fd)


def live_vault_probe(sim, udid, bundle, port, vault, secret, input_fd):
    live_launch(sim, udid, bundle, port, "vault-reject", "REJECTED", vault)
    with one_shot_input(secret):
        write_recovery(secret, input_fd)
        live_launch(sim, udid, bundle, port, "vault-recover", "STORED", vault)
    recovered = live_launch(sim, udid, bundle, port, "vault-reload", "RECOVERED", vault)
    print(f"RECOVERED {recovered}", flush=True)


def check(work, live=None):
    bundle = "org.nanosync.enrollment.check." + uuid.uuid4().hex
    if live is None:
        swiftc("iphoneos", "arm64-apple-ios18.0", "-D", "DEBUG", "-typecheck")
        print("PASS: iOS device DEBUG typecheck (not a device run)", flush=True)
        release = build(work, "release", bundle)
    debug = build(work, "debug", bundle, vault=live[2] if live else None)
    device_set = work / "devices"
    device_set.mkdir()
    sim = ["xcrun", "simctl", "--set", str(device_set)]
    udid = subprocess.check_output(sim + [
        "create", "Nanosync Enrollment Check", "com.apple.CoreSimulator.SimDeviceType.iPhone-17",
        "com.apple.CoreSimulator.SimRuntime.iOS-27-2",
    ], text=True, timeout=60).strip()
    if live is not None and not re.fullmatch(UUID4, udid.lower()):
        raise SystemExit("simctl did not return a simulator UUID")
    try:
        print(f"OWNED: simulator {udid}", flush=True)
        subprocess.run(sim + ["boot", udid], check=True, timeout=120)
        subprocess.run(sim + ["bootstatus", udid], check=True, timeout=240)
        if live is None:
            probe(sim, udid, bundle, release, debug)
        else:
            live_probe(sim, udid, bundle, debug, device_set, live)
    finally:
        subprocess.run(sim + ["delete", udid], check=True, timeout=120)
        listing = subprocess.check_output(sim + ["list", "devices", "-j"], text=True, timeout=30)
        if any(json.loads(listing)["devices"].values()):
            raise SystemExit("Private simulator set is not empty")
        print(f"CLEANUP: deleted {udid}; verified empty private device set", flush=True)


def interrupted(signum, _frame):
    raise SystemExit(128 + signum)


if __name__ == "__main__":
    port, vault = live_options(sys.argv[1:])
    signal.signal(signal.SIGTERM, interrupted)
    with tempfile.TemporaryDirectory(prefix="nanosync-enrollment-") as scratch:
        if port is None:
            check(Path(scratch))
        else:
            # Keep the driver pipe out of xcrun and other subprocesses' stdin.
            with os.fdopen(os.dup(sys.stdin.fileno()), "rb") as driver, open(os.devnull, "rb") as null:
                os.dup2(null.fileno(), sys.stdin.fileno())
                check(Path(scratch), (port, driver.fileno(), vault))

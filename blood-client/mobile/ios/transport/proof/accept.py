import argparse
import hashlib
import json
import os
import shutil
import signal
import struct
import subprocess
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


VAULT = '123e4567-e89b-42d3-a456-426614174000'
OBJECT_ID = '11' * 32
HEAD = json.dumps({'protocolVersion': 1, 'status': 'head', 'revisionId': VAULT, 'sequence': 17}).encode()
DENIAL = b'{"protocolVersion":1,"code":"UNAUTHORIZED","message":"Synthetic denial","retryAfterSeconds":2}'
FRAME_HEADER = struct.pack('>8sHHBBH16s32sQQ', b'NSOBJ001', 1, 1, 1, 0, 0,
                           bytes.fromhex(VAULT.replace('-', '')), bytes.fromhex(OBJECT_ID), 1, 1)
FRAME = FRAME_HEADER + bytes(range(17))
SHA256 = hashlib.sha256(FRAME).hexdigest()
DIGEST = 'X-Nanosync-Ciphertext-Sha256'
VERSION = 'X-Nanosync-Protocol-Version'
FORMAT = 'X-Nanosync-Object-Format-Version'
KIND = 'X-Nanosync-Object-Type'
HEAD_PATH = '/sync/v1/head'
POST_PATH = '/sync/v1/probe'
OBJECT_PATH = f'/sync/v1/objects/chunk/{OBJECT_ID}'
OBJECT_HEADERS = {
    'Content-Type': 'application/octet-stream', VERSION: '1', FORMAT: '1', KIND: 'chunk', DIGEST: SHA256,
}
STEPS = [
    ('GET', HEAD_PATH, 200, HEAD, {
        'Content-Type': 'Application/JSON; charset=utf-8', 'Set-Cookie': 'fixture=reject; Path=/',
    }),
    ('GET', HEAD_PATH, 401, DENIAL, {}),
    ('GET', HEAD_PATH, 302, b'no redirect', {'Location': '/sync/v1/must-not-follow'}),
    ('GET', HEAD_PATH, 200, HEAD, {'Content-Type': 'application/json-extra'}),
    ('GET', HEAD_PATH, 200, b'x' * 2049, {}),
    ('GET', HEAD_PATH, 200, b'x' * 2049, {'Transfer-Encoding': 'chunked'}),
    ('GET', HEAD_PATH, 401, DENIAL, {'WWW-Authenticate': 'Basic realm="synthetic"'}),
    ('POST', POST_PATH, 200, b'{}', {}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {'Transfer-Encoding': 'chunked'}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {
        'Content-Type': 'application/octet-stream; charset=utf-8',
    }),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {VERSION: '2'}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {FORMAT: '2'}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {KIND: 'manifest'}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {DIGEST: OBJECT_ID}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {DIGEST: (SHA256, SHA256)}),
    ('GET', OBJECT_PATH, 200, FRAME, OBJECT_HEADERS | {'Content-Length': str(len(FRAME))}),
    ('GET', OBJECT_PATH, 200, FRAME[:-1], OBJECT_HEADERS),
    ('GET', OBJECT_PATH, 200, FRAME[:-1], OBJECT_HEADERS | {'Transfer-Encoding': 'chunked'}),
    ('PUT', OBJECT_PATH, 201, b'{"protocolVersion":1,"status":"stored"}', {}),
    ('GET', HEAD_PATH, 200, HEAD, {}),  # waits for cancellation after signaling
]


class Fixture(HTTPServer):
    def __init__(self, fifo):
        super().__init__(('127.0.0.1', 0), Handler)
        self.fifo = fifo
        self.hits = 0
        self.rejected = False
        self.disconnected = False

    def handle_error(self, _request, _address):
        self.rejected = True


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    timeout = 30  # Watchdog, not a test assertion on timing.

    def log_message(self, *_args):
        return

    def send_error(self, code, message=None, explain=None):
        self.server.rejected = True
        self.close_connection = True
        self.send_response(code)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def valid_request(self, method, path):
        bodies = {'POST': (b'{"probe":true}', 'application/json'),
                  'PUT': (FRAME, 'application/octet-stream')}
        body, mime = bodies.get(method, (b'', ''))
        expected = {'Host': f'127.0.0.1:{self.server.server_port}', 'Authorization': 'Bearer ' + 'A' * 43,
                    'X-Nanosync-Vault-Id': VAULT, 'Accept-Encoding': 'identity'}
        forbidden = {'Cookie', 'Proxy-Authorization', 'Transfer-Encoding', 'Expect', KIND}
        object_headers = {'Idempotency-Key': 'sample-key', VERSION: '1', FORMAT: '1', DIGEST: SHA256}
        if method == 'PUT':
            expected.update(object_headers)
        else:
            forbidden.update(object_headers)
        if body:
            expected['Content-Type'] = mime
            expected['Content-Length'] = str(len(body))
        else:
            forbidden.update({'Content-Type', 'Content-Length'})
        return (self.command == method and self.path == path and
                all(self.headers.get_all(name) == [value] for name, value in expected.items()) and
                not any(name in self.headers for name in forbidden) and self.rfile.read(len(body)) == body)

    def respond(self):
        index = self.server.hits
        if index >= len(STEPS):
            self.send_error(400)
            return
        method, path, status, body, headers = STEPS[index]
        if not self.valid_request(method, path):
            self.send_error(400)
            return
        self.server.hits += 1
        if index == len(STEPS) - 1:
            self.await_cancel()
            return
        chunked = 'Transfer-Encoding' in headers
        self.close_connection = True
        self.send_response(status)
        self.send_header('Connection', 'close')
        if not chunked:
            self.send_header('Content-Length', str(len(body)))
        for name, value in ({'Content-Type': 'application/json'} | headers).items():
            for entry in value if isinstance(value, tuple) else (value,):
                self.send_header(name, entry)
        try:
            self.end_headers()
            data = f'{len(body):X}\r\n'.encode() + body + b'\r\n0\r\n\r\n' if chunked else body
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            # Header or body rejection may close the socket before the final write.
            if method != 'GET' or status != 200 or (body == FRAME and headers == OBJECT_HEADERS):
                raise

    def await_cancel(self):
        os.write(self.server.fifo, b'\x01')
        self.close_connection = True
        try:
            self.server.disconnected = self.rfile.read(1) == b''
        except ConnectionResetError:
            self.server.disconnected = True

    do_GET = respond
    do_POST = respond
    do_PUT = respond


def probe(sim, udid, build, signal_fd):
    with Fixture(signal_fd) as fixture:
        thread = threading.Thread(target=fixture.serve_forever)
        thread.start()
        try:
            print(f'READY: private fixture port {fixture.server_port}', flush=True)
            args = [str(fixture.server_port), str(build / 'cancel-event')]
            for variant in ('release', 'debug'):
                spawn = sim + ['spawn', udid, str(build / f'http-{variant}'), *args]
                subprocess.run(spawn, check=True, timeout=120)
                if variant == 'release' and (fixture.rejected or fixture.hits):
                    raise SystemExit('FAIL: release reached the fixture')
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            raise SystemExit(f'FAIL: simulator probe at fixture request {fixture.hits}') from None
        finally:
            fixture.shutdown()
            thread.join()
            print('CLEANUP: fixture worker joined', flush=True)
        if fixture.rejected or fixture.hits != len(STEPS) or not fixture.disconnected:
            raise SystemExit(f'FAIL: fixture sequence/cleanup at request {fixture.hits}')
        print(f'PASS: exactly {fixture.hits} requests; cancelled socket closed by worker')
    print('CLEANUP: fixture listening socket closed')


def accept(build):
    device_set = Path(tempfile.mkdtemp(prefix='transport-sim-', dir=build))
    sim = ['xcrun', 'simctl', '--set', str(device_set)]
    print(f'PRIVATE: simulator device set {device_set}', flush=True)
    udid = None
    fifo = build / 'cancel-event'
    os.mkfifo(fifo, 0o600)
    signal_fd = os.open(fifo, os.O_RDWR | os.O_NONBLOCK)
    try:
        udid = subprocess.check_output(sim + [
            'create', 'Nanosync HTTP', 'com.apple.CoreSimulator.SimDeviceType.iPhone-17',
            'com.apple.CoreSimulator.SimRuntime.iOS-27-2',
        ], text=True).strip()
        print(f'OWNED: simulator {udid}', flush=True)
        subprocess.run(sim + ['boot', udid], check=True, timeout=120)
        subprocess.run(sim + ['bootstatus', udid], check=True, timeout=240)
        probe(sim, udid, build, signal_fd)
    finally:
        os.close(signal_fd)
        fifo.unlink()
        if udid:
            subprocess.run(sim + ['delete', udid], check=True, timeout=120)
        devices = subprocess.check_output(sim + ['list', 'devices', '-j'], text=True)
        if any(json.loads(devices)['devices'].values()):
            raise SystemExit('FAIL: private device set is not empty')
        shutil.rmtree(device_set)
        print(f'CLEANUP: removed FIFO and simulator {udid}; private set verified empty and removed',
              flush=True)


def interrupted(signum, _frame):
    raise SystemExit(128 + signum)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument('build', type=Path)
    args = parser.parse_args()
    signal.signal(signal.SIGTERM, interrupted)
    accept(args.build.resolve(strict=True))

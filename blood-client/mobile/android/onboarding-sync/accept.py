#!/usr/bin/env python3
import argparse
import base64
from contextlib import ExitStack, contextmanager
import importlib.util
import json
import os
from pathlib import Path
import re
import select
import shutil
import signal
import sqlite3
import subprocess
import tarfile
import tempfile
import time

SOURCE = Path(__file__).resolve().parent
LIVE = SOURCE.parent / "live-sync"
SPEC = importlib.util.spec_from_file_location("android_live_fixture", LIVE / "accept.py")
android = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(android)
from accept import DIGEST, FILENAME, REVISION, files, journal, require, sha, verify_clean

UUID4 = r"[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"
PHASES = ("persisted-before-post/pending/401/no-key", "passwordless-approved/wrong-key/no-key",
          "live-wrap/recovered", "stored-session-and-master/published", "evicted",
          "cold-download/cache-0-to-2", "unchanged/live-head/journal-guards")
RENAME_PHASES = {7: "before-rename", 8: "after-rename", 9: "resumed-durable-download"}
DOWNLOAD = "b79273ca-9ae9-4b6d-9efc-1366d1d31274"
STAGE = f".nanosync-hydrate-{DOWNLOAD}"
SIZE = 4_206_649
MAX_SNAPSHOT = 16 * 1024**2
SERVER_QUERY = """import json, pathlib, sqlite3, sys
root, vault, revision = sys.argv[1:]
path = pathlib.Path(root) / 'state/metadata.sqlite'
with sqlite3.connect(path.as_uri() + '?mode=ro', uri=True) as db:
    print(json.dumps({
        'sessions': db.execute('SELECT device_id FROM password_sessions').fetchall(),
        'enrollments': db.execute('SELECT device_id,state,platform FROM enrollment_requests').fetchall(),
        'devices': db.execute('SELECT device_id,state,platform FROM devices WHERE is_initial=0').fetchall(),
        'head': db.execute('SELECT current_head_revision_id,current_sequence FROM server_state WHERE vault_id=?', (vault,)).fetchone(),
        'revisions': db.execute('SELECT revision_id,accepted_sequence,creating_device_id FROM revisions WHERE vault_id=? ORDER BY accepted_sequence', (vault,)).fetchall(),
        'parents': db.execute('SELECT parent_revision_id,position FROM revision_parents WHERE vault_id=? AND revision_id=?', (vault, revision)).fetchall(),
        'objects': db.execute('SELECT object_id,object_type,ciphertext_checksum,ciphertext_length FROM revision_objects WHERE vault_id=? AND revision_id=? ORDER BY object_id', (vault, revision)).fetchall(),
    }))
"""


def server_rows(root, vault):
    return json.loads(android.remote("python3", "-", root, vault, REVISION, data=SERVER_QUERY.encode()))


def verify_server(root, vault, device, chunk_ids, cached):
    rows = server_rows(root, vault)
    require(rows["sessions"] == [[device]] and rows["enrollments"] == [[device, "approved", "android"]]
            and rows["devices"] == [[device, "active", "android"]], "not one approved Android session")
    revisions = rows["revisions"]
    require(rows["head"] == [REVISION, 2], "server head differs from live head")
    require(len(revisions) == 2 and revisions[0][1] == 1 and revisions[1] == [REVISION, 2, device],
            "server did not accept exactly one native publication")
    require(rows["parents"] == [[revisions[0][0], 0]], "server publication parent mismatch")
    objects = rows["objects"]
    chunks = [tuple(ref) for ref in objects if ref[1] == "chunk"]
    require(sorted(ref[1] for ref in objects) == ["chunk", "chunk", "manifest"]
            and [ref[0] for ref in chunks] == sorted(chunk_ids.split(",")),
            "server references differ from the authenticated manifest chunks")
    if cached is not None:
        require(chunks == cached, "server references differ from the two verified cached chunks")
    print(f"PASS one Android session and author; live/journal/SQLite head=2/{REVISION}; "
          f"genesis={revisions[0][0]}; exact revision references", flush=True)
    return revisions[0][0]


def read_binding(tar):
    binding = tar.getmember("onboarding")
    require(binding.isfile() and binding.mode == 0o600 and binding.size < 512, "invalid snapshot binding")
    handle = tar.extractfile(binding).read(33)
    require(re.fullmatch(rb"[0-9a-f]{32}\0", handle), "invalid slot handle")
    return handle[:-1].decode()


def read_snapshot(work, phase, previous, *, stage=False, cache=False):
    archive = work / f"{phase}.tar"
    require(archive.stat().st_size <= MAX_SNAPSHOT, "snapshot size limit")
    with tarfile.open(archive, "r:") as tar:
        handle = read_binding(tar)
        require(previous in (None, handle), "private slot handle changed")
        slot = work / f"phase-{phase}"
        for directory in ("files", "journal"):
            (slot / directory).mkdir(parents=True)
        targets = {"journal/local.sqlite", "journal/local.sqlite-wal", f"files/{FILENAME}"}
        if stage:
            targets.add(f"files/{STAGE}")
        if cache:
            (slot / "journal/chunks").mkdir()
        seen = set()
        for entry in tar:
            require(entry.name not in seen, "duplicate snapshot entry")
            seen.add(entry.name)
            if entry.name == "onboarding" or (entry.name == f"{handle}/files" and entry.isdir()):
                continue
            relative = entry.name.removeprefix(handle + "/")
            require(relative != entry.name, "foreign snapshot entry")
            if cache and relative == "journal/chunks" and entry.isdir():
                continue
            chunk = cache and re.fullmatch(r"journal/chunks/[0-9a-f]{64}", relative)
            require((relative in targets or chunk) and entry.isfile()
                    and not entry.mode & 0o111 and 0 < entry.size <= MAX_SNAPSHOT, "invalid snapshot entry")
            with tar.extractfile(entry) as source, (slot / relative).open("xb") as destination:
                shutil.copyfileobj(source, destination)
    if cache:
        require(f"{handle}/journal/chunks" in seen, "cache directory missing from snapshot")
    archive.unlink()
    return handle, slot


def verify_snapshot(slot, phase, vault, device, expected, hydrate):
    visible = {} if phase == 4 else expected
    require(files(slot) == visible, "guest fixture bytes or eviction differ")
    with journal(slot) as database:
        require(database.execute("SELECT vault,device FROM identity").fetchall() == [(vault, device)],
                "journal identity differs from native scope")
        inventory = database.execute("SELECT path,hydration FROM entries WHERE kind='file'").fetchall()
        mode = "evicted" if phase == 4 else "downloaded"
        require(inventory == [(FILENAME, mode)], "journal hydration choice differs from disk")
        chunks = database.execute("SELECT object_id,'chunk',checksum,ciphertext_length,plaintext_length "
                                  "FROM chunks ORDER BY object_id").fetchall()
        work = [database.execute(f"SELECT * FROM {table} ORDER BY id").fetchall()
                for table in ("operations", "transfers")]
        if hydrate and phase >= 5:
            sql = ("SELECT o.state,o.detail,i.device,i.inode FROM operations o "
                   "JOIN file_identity i ON i.entry_id=o.entry_id WHERE o.kind='download'")
            rows = database.execute(sql).fetchall()
            require(len(rows) == 1, "expected one rename operation")
            (state, detail, device_number, inode), = rows
            require(state == "done", "rename operation did not finish")
            stage = json.loads(detail)
            require(str(stage["device"]) == device_number and str(stage["inode"]) == inode
                    and stage["birth_ns"] > 0, "installed identity differs from the journaled rename stage")
    if phase == 4:
        require(not chunks, "eviction did not leave a cold chunk cache")
    if hydrate and phase >= 5:
        require(sorted(item[-1] for item in chunks) == [12_345, 4_194_304], "cache chunk lengths")
    if phase == 6:
        head = (REVISION, 2)
        verify_clean(slot, head, head, expected)
    return work, [item[:-1] for item in chunks]


def rename_stat(work, name):
    raw = (work / f"{name}.stat").read_text()
    match = re.fullmatch(r"(\d+)\n(\d+) (\d+)\n(\d+) (\d+) (\d+) 1 600 4206649\n", raw)
    require(match is not None, "not a private, single-link fixture stat")
    uid, root_dev, root_ino, dev, ino, owner = map(int, match.groups())
    require(uid == owner and uid > 0 and root_dev == dev and root_ino != ino,
            "fixture owner or device differs from anchored worktree")
    return root_dev, root_ino, ino


def verify_rename_boundary(slot, vault, device, payload, leaf, identity, birth, genesis):
    require(files(slot) == {leaf: payload}, "unexpected names or bytes at rename boundary")
    root_dev, root_ino, inode = identity
    with journal(slot) as db:
        require(db.execute("SELECT vault,device FROM identity").fetchall() == [(vault, device)],
                "interrupted journal identity changed")
        heads = db.execute("SELECT kind,revision,sequence FROM heads ORDER BY kind").fetchall()
        require(heads == [("accepted", REVISION, 2), ("applied", REVISION, 2), ("observed", genesis, 1)],
                "local heads changed before hydration completion")
        entries = db.execute("SELECT id,path,revision,hydration,fingerprint,executable "
                             "FROM entries WHERE kind='file'").fetchall()
        require(len(entries) == 1, "expected one fixture inventory row")
        entry, *fields = entries[0]
        require(fields == [FILENAME, REVISION, "evicted", DIGEST, 0],
                "inventory changed before completion")
        intent = (DOWNLOAD, entry, REVISION, 2, "download", f"rename-v1:{root_dev}",
                  str(root_ino), None, None)
        require(db.execute("SELECT * FROM hydration").fetchall() == [intent],
                "durable hydration intent mismatch")
        operations, transfers = [db.execute(f"SELECT * FROM {table} ORDER BY id").fetchall()
                                 for table in ("operations", "transfers")]
        download = [row for row in operations if row[1] == "download"]
        require(len(download) == 1 and download[0][:4] == (DOWNLOAD, "download", entry, "running"),
                "expected exact pending download operation")
        require(json.loads(download[0][4]) == {"device": root_dev, "inode": inode, "birth_ns": birth},
                "durable stage does not match the guest stat and native birth time")
        for table in ("proposals", "restores", "conflicts", "file_identity"):
            require(not db.execute(f"SELECT 1 FROM {table}").fetchone(), f"unexpected {table} at boundary")
        chunks = db.execute("SELECT object_id,'chunk',checksum,ciphertext_length,plaintext_length "
                            "FROM chunks ORDER BY object_id").fetchall()
    require(sorted(row[-1] for row in chunks) == [12_345, 4_194_304], "interrupted cache chunk lengths")
    return operations, transfers, chunks


def verify_cache(slot, payload, published):
    large, tail = published.split(",")
    directory = slot / "journal/chunks"
    require({item.name: item.read_bytes() for item in directory.iterdir()} ==
            {large: payload[:4_194_304], tail: payload[4_194_304:]}, "cached chunk names or bytes differ")


def interrupted_download(guest, work, phase, handle, vault, device, payload, published,
                         forbidden, root, server):
    held = guest_marker(guest, rf"HELD rename phase={phase} pid=([1-9][0-9]*) birth_ns=([1-9][0-9]*)",
                        "native rename hold", forbidden)
    pid, birth = held[1], int(held[2])
    print(held[0], flush=True)
    leaf = STAGE if phase == 7 else FILENAME

    def snapshot(name):
        _, slot = read_snapshot(work, name, handle, stage=True, cache=True)
        verify_cache(slot, payload, published)
        identity = rename_stat(work, name)
        state = verify_rename_boundary(slot, vault, device, payload, leaf, identity,
                                       birth, server["revisions"][0][0])
        require(server_rows(root, vault) == server, "server changed at rename boundary")
        return identity, state
    held_identity, held_state = snapshot(f"{phase}-held")
    dev, root_ino, inode = held_identity
    print(f"PASS held {RENAME_PHASES[phase]}: only {leaf}; root={dev}/{root_ino} "
          f"file={dev}/{inode}/{birth}; exact pending intent and heads", flush=True)
    wire = f"KILL {pid}\n".encode()
    require(guest.stdin.write(wire) == len(wire), "short stop release")
    stopped = guest_marker(guest, rf"STOPPED rename phase={phase} pid={pid} Activity Manager code=0",
                           "forced stop", forbidden)
    print(stopped[0], flush=True)
    require(snapshot(f"{phase}-stopped") == (held_identity, held_state),
            "stopped snapshot differs from hold")
    print("PASS stopped names/bytes, native identity, journal and server match held snapshot", flush=True)
    return pid, held_identity, held_state


def verify_resumed(work, phase, slot, expected, published, recorded, cached, boundary):
    identity, (operations, transfers, chunks) = boundary
    verify_cache(slot, expected[FILENAME], published)
    require(rename_stat(work, phase) == identity, "stage inode not preserved on recovery")
    finished = [row[:3] + ("done", row[4]) if row[0] == DOWNLOAD else row for row in operations]
    require(recorded == [finished, transfers] and cached == [row[:-1] for row in chunks],
            "recovery did not finish only the original download")


def safe_line(raw, forbidden):
    require(all(secret not in raw and base64.b64encode(secret) not in raw for secret in forbidden),
            "private input in guest output")
    return raw.decode(errors="replace").strip()


def phase_result(guest, phase, forbidden):
    pattern = rf"PASS phase={phase} pid=([1-9][0-9]*) device=({UUID4})"
    if phase in (3, 6):
        pattern += r" chunks=([0-9a-f]{64},[0-9a-f]{64})"
    match = guest_marker(guest, pattern, f"phase {phase}", forbidden)
    label = PHASES[phase] if phase < len(PHASES) else RENAME_PHASES[phase]
    print(f"{match[0]} {label}", flush=True)
    return match[1], match[2], match[3] if phase in (3, 6) else None


def guest_marker(guest, pattern, barrier, forbidden):
    deadline = time.monotonic() + 300
    while (remaining := deadline - time.monotonic()) > 0:
        if not select.select([guest.stdout], [], [], remaining)[0]:
            break
        raw = guest.stdout.readline(8192)
        require(raw.endswith(b"\n"), f"guest exited or sent an invalid line at {barrier}")
        line = safe_line(raw, forbidden)
        match = re.fullmatch(pattern, line)
        if match:
            return match
        print(line, flush=True)
    raise RuntimeError(f"guest barrier timeout at {barrier}")


@contextmanager
def run_guest(args, port, vault, snapshots, forbidden):
    command = ["bash", LIVE / "accept.sh", args.apks, str(port), args.console, args.adb, snapshots, vault]
    if args.hydrate:
        command.append("--hydrate")
    if args.rename_stop:
        command.append(f"--{args.rename_stop}-rename")
    if args.bridge_sync:
        command.append("--bridge-status" if args.bridge_status else "--bridge-sync")
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, bufsize=0) as guest:
        try:
            yield guest
        finally:
            guest.stdin.close()
            guest.stdin = None
            try:
                remaining, _ = guest.communicate(timeout=150)
            except subprocess.TimeoutExpired:
                guest.terminate()
                remaining, _ = guest.communicate(timeout=180)
            print(safe_line(remaining, forbidden), flush=True)
    require(guest.returncode == 0, "owned emulator run or cleanup failed")


def approve_exact(root, device):
    records = android.owner(root, "pending", {})
    require(len(records) == 1 and records[0]["deviceId"] == device and records[0]["platform"] == "android",
            "owner pending Android UUID did not match")
    android.owner(root, "decide", {"protocolVersion": 1, "deviceId": device, "decision": "approve"})
    print(f"PASS owner approved only pending Android UUID {device}", flush=True)


def verify_empty_entry(guest, root, vault, forbidden):
    require(guest.stdin.write(b"EMPTY 0\n") == len(b"EMPTY 0\n"), "short refusal release")
    pattern = r"REFUSED native-empty pid=([1-9][0-9]*)"
    pid = guest_marker(guest, pattern, "native empty submit", forbidden)[1]
    rows = server_rows(root, vault)
    require(not any(rows[key] for key in ("sessions", "enrollments", "devices")),
            "empty submit created a session, enrollment or device")
    require(len(rows["revisions"]) == 1 and rows["head"] == rows["revisions"][0][:2]
            and rows["head"][1] == 1, "empty submit changed the live head")
    print(f"PASS empty touchscreen submit refused pid={pid}; no enrollment, session or device", flush=True)
    return pid


def status_result(guest, route, forbidden, pids):
    pattern = rf"PASS status={route} pid=([1-9][0-9]*) taps=2 uid-network-delta=0"
    match = guest_marker(guest, pattern, f"status {route}", forbidden)
    require(match[1] not in pids, "status route reused an earlier process")
    pids.add(match[1])
    print(match[0], flush=True)


def transfer(args, work, root, vault, password, port, control, fixture):
    require(re.fullmatch(UUID4, vault), "invalid fixture vault")
    expected = {FILENAME: bytes((index * 31 + index // 251) % 256 for index in range(SIZE))}
    require(sha(expected[FILENAME]) == DIGEST, "fixture definition changed")
    forbidden = [password.encode()]
    pids = set()
    device = handle = history = published = None
    phases = range(len(PHASES)) if args.hydrate else (0, 1, 2, 3, 6)
    if args.bridge_sync:
        phases = range(4)
    if args.rename_stop:
        phases = (0, 1, 2, 3, 4, 7 if args.rename_stop == "before" else 8, 9, 6)
    baseline = boundary = None
    finish_phase = 9 if args.rename_stop else (5 if args.hydrate else 3)
    with run_guest(args, port, vault, work, forbidden) as guest:
        if args.bridge_status:
            status_result(guest, "empty", forbidden, pids)
        if args.secure_entry:
            pids.add(verify_empty_entry(guest, root, vault, forbidden))
        for phase in phases:
            wire = f"NEXT {phase}\n".encode()
            if phase == 0:
                wire += forbidden[0] + b"\n"
            if phase == 2:
                forbidden.append(android.recovery(control, f"{root}/recovery.key"))
                wire += forbidden[1] + b"\n"
            require(guest.stdin.write(wire) == len(wire), "short phase input")
            del wire
            if phase in (7, 8):
                pid, identity, state = interrupted_download(
                    guest, work, phase, handle, vault, device, expected[FILENAME], published,
                    forbidden, root, baseline)
                boundary = identity, state
                require(pid not in pids, "interrupted PID was not fresh")
                pids.add(pid)
                continue
            pid, current, chunk_ids = phase_result(guest, phase, forbidden)
            require(pid not in pids and device in (None, current), "fresh PID or native identity mismatch")
            pids.add(pid)
            device = current
            if phase == 0:
                approve_exact(root, device)
            if phase >= 3:
                capture_cache = args.rename_stop and phase in (4, 9, 6)
                handle, slot = read_snapshot(work, phase, handle, cache=capture_cache)
                recorded, cached = verify_snapshot(slot, phase, vault, device, expected, args.hydrate)

                if args.bridge_sync:
                    head = (REVISION, 2)
                    genesis = verify_server(root, vault, device, chunk_ids, None)
                    verify_clean(slot, head, (genesis, 1), expected)
                if phase == 3:
                    published = chunk_ids
                if phase == 3 and args.rename_stop:
                    verify_server(root, vault, device, published, None)
                    baseline = server_rows(root, vault)
                if phase == 4 and args.rename_stop:
                    require(not any((slot / "journal/chunks").iterdir()),
                            "eviction left cached chunk files")
                if phase in (9, 6) and args.rename_stop:
                    verify_resumed(work, phase, slot, expected, published, recorded, cached, boundary)
                    require(server_rows(root, vault) == baseline, "recovery changed server state")
                if phase == 9:
                    verify_clean(slot, (REVISION, 2), (baseline["revisions"][0][0], 1), expected)
                if phase == finish_phase:
                    history = recorded
                if phase == 6:
                    require(recorded == history, "unchanged reopen duplicated work")
                    require(chunk_ids == published, "reopened manifest chunk order changed")
                    verify_server(root, vault, device, chunk_ids, cached if args.hydrate else None)
        if args.bridge_status:
            fixture.close()
            release = b"STATUS published\n"
            require(guest.stdin.write(release) == len(release), "short status release")
            status_result(guest, "published", forbidden, pids)
    outcome = "exact cold hydration" if args.hydrate else "unchanged reopen"
    if args.bridge_sync:
        capture = work / "bridge-published.png"
        require(8 < capture.stat().st_size <= MAX_SNAPSHOT, "capture size limit")
        with capture.open("rb") as source:
            require(source.read(8) == b"\x89PNG\r\n\x1a\n", "invalid guest PNG")
            source.seek(0)
            with args.bridge_sync.open("xb") as destination:
                shutil.copyfileobj(source, destination)
        outcome = "installed Compose published frame"
    print(f"PASS bytes={SIZE} sha256={DIGEST}; {outcome} and clean journal", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("apks", type=Path)
    parser.add_argument("tools")
    parser.add_argument("console")
    parser.add_argument("adb")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--hydrate", action="store_true",
                      help="exercise cold hydration on the disposable AVD")
    mode.add_argument("--bridge-sync", type=Path, metavar="CAPTURE.png",
                      help="tap the opt-in Compose APK and save the verified published frame")
    mode.add_argument("--bridge-status", type=Path, metavar="CAPTURE.png",
                      help="verify fresh status before and offline after the existing bridge publication")
    mode.add_argument("--secure-entry", type=Path, metavar="CAPTURE.png",
                      help="tap the opt-in native password field submit, then save only the published frame")
    parser.add_argument("--rename-stop", choices=("before", "after"),
                        help="stop at the native rename (requires --hydrate and --hydration-stop APKs)")
    args = parser.parse_args()
    if args.rename_stop and not args.hydrate:
        parser.error("--rename-stop requires --hydrate")
    args.bridge_sync = args.bridge_sync or args.secure_entry or args.bridge_status

    tools_pattern = r"/tmp/nanosync-android-live-tools\.[A-Za-z0-9]{8}"
    require(re.fullmatch(tools_pattern, args.tools), "invalid tools directory")
    args.apks = args.apks.resolve(strict=True)
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="android-onboarding-", dir="/private/tmp") as directory:
        work = Path(directory)
        with ExitStack() as fixture:
            root, vault, password, remote_port = fixture.enter_context(android.server(args.tools))
            port, control = fixture.enter_context(android.forward(work, remote_port))
            transfer(args, work, root, vault, password, port, control, fixture)
    print("CLEANUP removed private local snapshots and SSH control scratch", flush=True)


if __name__ == "__main__":
    def interrupted(_signal, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, interrupted)
    try:
        main()
    except (KeyboardInterrupt, subprocess.SubprocessError, RuntimeError, OSError, ValueError, KeyError,
            sqlite3.Error, tarfile.TarError) as error:
        detail = str(error) if type(error) is RuntimeError else type(error).__name__
        raise SystemExit(f"Android onboarding sync stopped: {detail}") from None

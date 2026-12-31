"""Catalog-only storage/diagnostics comparison; no transfer, scan or object reads.

Usage: python3 cli-populated-reports.py INSTALLED_ELF PINNED_BUN
Run inside the offline/read-only-host sandbox described in the report evidence.
"""

import json
import os
from pathlib import Path
import shutil
import sqlite3
import stat
import subprocess
import sys
import tempfile


TABLES = ("accounts", "bootstrap_state", "server_state", "object_catalog", "revisions",
          "revision_objects", "upload_sessions", "gc_candidates", "audit_events")
EMPTY = (1, 0, 0, 0, 0, 0, 0, 0, 0)
POPULATED = (1, 0, 1, 1, 0, 0, 0, 0, 0)
STORAGE = {"total": 1, "unchecked": 1, "verified": 0, "missing": 0, "corrupt": 0,
           "ciphertextBytes": 4096}
DIAGNOSTICS = {
    "storage": STORAGE,
    "retention": {"selected": 0, "protected": 0, "notSelected": 0, "deletableRevisions": 0},
    "gc": {"potential": 0, "eligible": 0, "pending": 0, "graceMs": 86400000},
}
BODIES = {
    "storage": ("Storage report\nTotal: 1\nUnchecked: 1\nVerified: 0\nMissing: 0\n"
                "Corrupt: 0\nCiphertext bytes: 4096\n"),
    "diagnostics": ("Server diagnostics\nStorage:\n  Total: 1\n  Unchecked: 1\n  Verified: 0\n"
                    "  Missing: 0\n  Corrupt: 0\n  Ciphertext bytes: 4096\nRetention:\n"
                    "  Selected: 0\n  Protected: 0\n  Not selected: 0\n  Deletable revisions: 0\n"
                    "GC:\n  Potential: 0\n  Eligible: 0\n  Pending: 0\n  Grace ms: 86400000\n"),
}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def guard(server):
    entries = [server, *server.rglob("*")]
    require(len(entries) <= 32, "owned fixture exceeds entry bound")
    size = 0
    for entry in entries:
        info = entry.lstat()
        require(info.st_uid == os.getuid() and not info.st_mode & 0o077 and
                (stat.S_ISDIR(info.st_mode) or
                 (stat.S_ISREG(info.st_mode) and info.st_nlink == 1)),
                "fixture not private/owned/regular-or-directory; refusing access")
        if stat.S_ISREG(info.st_mode):
            size += info.st_size
    require(size <= 4 * 1024 * 1024, "fixture exceeds byte bound")


def snapshot(server):
    guard(server)
    objects = []
    for entry in sorted([server / "objects", *(server / "objects").rglob("*")]):
        info = entry.lstat()
        require(stat.S_ISDIR(info.st_mode), "object file found; refusing reports")
        objects.append((str(entry.relative_to(server)), info.st_ino, info.st_mode,
                        info.st_uid, info.st_mtime_ns))
    with sqlite3.connect((server / "metadata.sqlite").as_uri() + "?mode=ro", uri=True) as database:
        database.execute("PRAGMA query_only=ON")
        counts = tuple(database.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                       for table in TABLES)
        catalog = database.execute("SELECT count(*), coalesce(sum(ciphertext_length),0), "
                                   "count(CASE WHEN integrity_status='unchecked' THEN 1 END) "
                                   "FROM object_catalog").fetchone()
    return counts, catalog, objects


def exercise(binary, bun, root):
    repository = Path(__file__).resolve().parents[2]
    prefix = root / "installed prefix with spaces" / "bin"
    prefix.mkdir(parents=True)
    cli = prefix / "nanosync"
    shutil.copy2(binary, cli)
    cli.chmod(0o700)
    work = root / "outside checkout"
    work.mkdir(mode=0o700)
    home = root / "home"
    home.mkdir(mode=0o700)
    environment = {"HOME": str(home), "PATH": str(prefix), "TERM": "dumb", "TZ": "UTC",
                   "NO_COLOR": "1", "NANOSYNC_LEGACY_CLI": "/absent/legacy-nanosync"}
    for name in ("CONFIG", "STATE", "CACHE", "DATA", "RUNTIME"):
        environment[f"XDG_{name}_HOME" if name != "RUNTIME" else "XDG_RUNTIME_DIR"] = str(home / name)
    commands = ([str(bun), str(repository / "packages/cli/src/main.ts")], [str(cli)])
    password = b"disposable synthetic catalog-only report password"

    def run(command, arguments):
        result = subprocess.run(command + arguments, cwd=work, env=environment,
                                stdin=subprocess.DEVNULL, capture_output=True, timeout=60)
        require(password not in result.stdout and password not in result.stderr,
                "synthetic input disclosed; streams discarded")
        return result

    source = root / "synthetic-password"
    with source.open("xb") as stream:
        os.fchmod(stream.fileno(), 0o600)
        stream.write(password + b"\n")
    server = root / "server"
    server.mkdir(mode=0o700)
    # Match legacy storage's empty directory layout without running a preliminary report.
    (server / "objects").mkdir(mode=0o700)
    (server / "objects" / ".nanosync-tmp").mkdir(mode=0o700)
    local = ["--server-dir", str(server), "--non-interactive"]
    initialized = run(commands[0], ["server", "init", *local, "--password-file", str(source), "--json"])
    require(initialized.returncode == 0 and initialized.stderr == b"" and
            json.loads(initialized.stdout) == {"ok": True, "code": "OK", "data": {
                "initialized": True, "serverDirectory": str(server)}}, "legacy initialization differs")
    source.unlink()
    baseline = snapshot(server)
    require(baseline[0] == EMPTY and baseline[1] == (0, 0, 0), "not an empty initialized baseline")
    # One supporting public vault identity and one unchecked catalog row; no ciphertext exists.
    with sqlite3.connect((server / "metadata.sqlite").as_uri() + "?mode=rw", uri=True) as database:
        database.execute("PRAGMA foreign_keys=ON")
        database.execute("BEGIN IMMEDIATE")
        require(tuple(database.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
                      for table in TABLES) == EMPTY, "baseline changed before fixture insert")
        vault = "11111111-1111-4111-8111-111111111111"
        database.execute("INSERT INTO server_state(singleton,vault_id,current_head_revision_id,"
                         "current_sequence) VALUES(1,?,NULL,0)", (vault,))
        database.execute("INSERT INTO object_catalog(vault_id,object_id,object_type,ciphertext_checksum,"
                         "ciphertext_length,object_format_version,durable_created_at_ms) "
                         "VALUES(?,?,'chunk',?,4096,1,0)", (vault, "a" * 64, "b" * 64))
        require(database.total_changes == 2, "fixture insert exceeded exact two-row bound")
    before = snapshot(server)
    require(before[0] == POPULATED and before[1] == (1, 4096, 1) and before[2] == baseline[2],
            "catalog-only fixture differs")
    print(json.dumps({"catalogOnly": True, "baselineCounts": dict(zip(TABLES, baseline[0])),
                      "beforeCounts": dict(zip(TABLES, before[0])), "catalog": before[1],
                      "objectDirectories": [entry[0] for entry in before[2]]}), flush=True)
    for implementation, command in zip(("bun", "native"), commands):
        for report, data in (("storage", STORAGE), ("diagnostics", DIAGNOSTICS)):
            for machine in (False, True):
                arguments = ["server", "admin", report, *local, *(["--json"] if machine else [])]
                require(snapshot(server) == before, "pre-report state changed")
                result = run(command, arguments)
                after = snapshot(server)
                expected = ((json.dumps({"ok": True, "code": "OK", "data": data},
                                        separators=(",", ":")) + "\n")
                            if machine else "Preparing server report…\n" + BODIES[report]).encode()
                require(result.returncode == 0 and result.stderr == b"" and result.stdout == expected,
                        f"FIRST RUNTIME DIFFERENCE: {implementation} {report} json={machine}; stopped")
                require(after == before, "FIRST STATE DIFFERENCE; stopped")
                # Emit only verified public output; discard unexpected streams.
                print(json.dumps({"implementation": implementation, "report": report, "json": machine,
                                  "exit": result.returncode, "stdout": result.stdout.decode(),
                                  "stderr": result.stderr.decode(),
                                  "afterCounts": dict(zip(TABLES, after[0])),
                                  "catalog": after[1], "objectDirectoryUnchanged": after[2] == before[2]}),
                      flush=True)
    print("8 ordinary commands passed; exact expected streams/status and selected state unchanged. "
          "Catalog-only: no transfer, scan, GC command, repair, listener or object read.", flush=True)


if __name__ == "__main__":
    os.umask(0o077)
    binary, bun = (Path(argument).resolve(strict=True) for argument in sys.argv[1:])
    try:
        with tempfile.TemporaryDirectory(prefix="ns-cli-populated-") as scratch:
            exercise(binary, bun, Path(scratch))
    finally:
        print("Owned fixture/input/prefix/HOME/XDG removed on exit; subprocesses waited.", flush=True)

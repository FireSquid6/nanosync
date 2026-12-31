"""Offline Linux installer smoke; opt in to a legacy/Blood upgrade and rollback."""
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import platform
import secrets
import uuid
import shutil
import stat
import sqlite3
import subprocess
import sys
import tempfile
import traceback


REPOSITORY = Path(__file__).resolve().parents[2]
BASE_URL = "https://github.com/FireSquid6/nanosync/releases"
ASSET = "nanosync-linux-x64"
FIRST = "v0.0.1"
SECOND = "v0.0.2"
SAFE_REHEARSAL = False
PHASE = "setup"


def retrieve(arguments):
    # No network implementation or delegation exists in this curl substitute.
    options = {}
    while arguments:
        option = arguments.pop(0)
        if option in ["--fail", "--location", "--silent", "--show-error", "--tlsv1.2"]:
            continue
        if option.startswith("https:"):
            options["url"] = option
            continue
        assert option in ["--output", "--write-out", "--proto", "--proto-redir"], option
        options[option] = arguments.pop(0)
    assert options["--proto"] == options["--proto-redir"] == "=https"
    url = options["url"]
    with open(os.environ["FIXTURE_LOG"], "a") as log:
        log.write(url + "\n")
    if url == BASE_URL + "/latest":
        assert options["--output"] == "/dev/null"
        assert options["--write-out"] == "%{url_effective}"
        print(BASE_URL + "/tag/" + os.environ["FIXTURE_LATEST"], end="")
        return
    allowed = {f"{BASE_URL}/download/{tag}/{name}": Path(os.environ["FIXTURE_ASSETS"]) / tag / name
               for tag in [FIRST, SECOND] for name in [ASSET, ASSET + ".sha256"]}
    shutil.copyfile(allowed[url], options["--output"])


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run(command, environment, work):
    global PHASE
    PHASE = "installer-or-smoke"
    result = subprocess.run(command, env=environment, cwd=work, stdin=subprocess.DEVNULL,
                            capture_output=True, timeout=60)
    record = {"argv": list(map(str, command)), "exit": result.returncode}
    if not SAFE_REHEARSAL:
        record.update(stdout=result.stdout.decode(), stderr=result.stderr.decode())
    print(json.dumps(record))
    return result


def smoke(cli, environment, work):
    runtime = {**environment, "PATH": str(cli.parent)}
    help_text = json.loads((REPOSITORY / "blood-client/interop/cli-help.json").read_text())
    for key, arguments in [("", ["--help"]), ("client", ["client", "--help", "--json"])]:
        actual = run([cli, *arguments], runtime, work)
        assert (actual.returncode, actual.stdout, actual.stderr) == (0, help_text[key].encode(), b"")
    for arguments, code, message in [
        (["--t41-invalid"], "INVALID_INPUT", "error: unknown option '--t41-invalid'"),
        (["client", "connections", "add"], "INPUT_REQUIRED",
         "Server URL (--url) is required; supply its flag in scripts"),
    ]:
        for machine in [False, True]:
            flags = ["--non-interactive"] + (["--json"] if machine else [])
            actual = run([cli, *arguments, *flags], runtime, work)
            expected = f"Error [{code}]: {message}\n".encode()
            if code == "INVALID_INPUT":
                expected += b"Run nanosync --help to see available commands and flags.\n"
            if machine:
                expected = (json.dumps({"ok": False, "code": code, "message": message,
                                        "exitCode": 2}, separators=(",", ":")) + "\n").encode()
            streams = (b"", expected) if machine else (expected, b"")
            assert (actual.returncode, actual.stdout, actual.stderr) == (2, *streams)


class InstalledState:
    """Handoff through the one installer-owned path; optional real populated seed."""

    def __init__(self, cli, environment, work, root):
        self.cli, self.environment, self.work = cli, {**environment, "PATH": str(cli.parent)}, work
        self.server = root / "handoff-server"
        self.server.mkdir(mode=0o700)
        self.password = root / "handoff-password"
        with self.password.open("xb") as stream:
            os.fchmod(stream.fileno(), 0o600)
            stream.write(secrets.token_hex(32).encode() + b"\n")
        self.vaults = []
        self.protected = {}
        self.root = root
        self.populated = None

    def invoke(self, arguments, expected=None):
        global PHASE
        PHASE = {"init": "state-init", "vaults": "state-vault-command"}[arguments[0]]
        # Do not use the logging runner: unverified output may contain recovery material.
        result = subprocess.run(
            [self.cli, "server", "--server-dir", str(self.server), "--non-interactive",
             *arguments, "--json"], env=self.environment, cwd=self.work,
            stdin=subprocess.DEVNULL, capture_output=True, timeout=60)
        assert result.returncode == 0 and result.stderr == b"", "state command failed; output discarded"
        envelope = json.loads(result.stdout)
        data = envelope["data"] if expected is None else expected
        encoded = (json.dumps({"ok": True, "code": "OK", "data": data},
                              separators=(",", ":")) + "\n").encode()
        assert result.stdout == encoded, "state command envelope differs; output discarded"
        return data

    def files(self):
        global PHASE
        PHASE = "protected-storage"
        # DB contents legitimately change on create; preserve its identity/mode, not its bytes.
        protected = [self.server / "metadata.sqlite", self.server / "pepper.hex",
                     self.password, *self.server.glob("bootstrap.hex"),
                     *self.root.glob("handoff-*-recovery"),
                     *[path for path in (self.root / "seed-client").rglob("*") if path.is_file()]]
        snapshot = {}

        for path in protected:
            info = path.lstat()
            assert (info.st_uid == os.getuid() and stat.S_ISREG(info.st_mode) and
                    stat.S_IMODE(info.st_mode) == 0o600 and info.st_nlink == 1), "nonprivate state file"
            identity = (info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_nlink)
            snapshot[path] = (identity, None if path.name == "metadata.sqlite" else digest(path))
        unchanged = all(snapshot.get(path) == value for path, value in self.protected.items())
        assert unchanged, "protected file changed"
        self.protected = snapshot
        directory = self.server.stat()
        assert directory.st_uid == os.getuid() and stat.S_IMODE(directory.st_mode) == 0o700

    def initialize(self):
        self.invoke(["init", "--password-file", str(self.password)],
                    {"initialized": True, "serverDirectory": str(self.server)})
        self.files()
        self.view("legacy-empty")

    def create(self, name):
        recovery = self.root / f"handoff-{len(self.vaults)}-recovery"
        assert not recovery.exists(), "recovery path is not fresh"
        data = self.invoke(["vaults", "create", "--name", name, "--recovery-output", str(recovery)])
        identity = data["vaultId"]
        assert str(uuid.UUID(identity)) == identity and data == {"vaultId": identity, "name": name}
        assert identity not in [vault["vaultId"] for vault in self.vaults]
        self.vaults.append({"vaultId": identity, "name": name, "sequence": 1})
        self.files()

    def population_snapshot(self):
        identity = self.vaults[0]["vaultId"]
        global PHASE
        PHASE = "population-snapshot"
        with closing(sqlite3.connect(
                f"{(self.server / 'metadata.sqlite').as_uri()}?mode=ro", uri=True)) as database:
            tables = ["server_state", "revisions", "revision_parents", "revision_objects",
                      "object_catalog", "recovery_wraps", "upload_sessions", "vault_creations"]
            metadata = {table: database.execute(
                f"SELECT * FROM {table} WHERE vault_id=? ORDER BY rowid", (identity,)).fetchall()
                        for table in tables}
            for table in ["metadata_migrations", "accounts", "bootstrap_state", "devices",
                          "password_sessions", "enrollment_requests"]:
                metadata[table] = database.execute(f"SELECT * FROM {table} ORDER BY rowid").fetchall()
            head = database.execute(
                "SELECT current_head_revision_id,current_sequence FROM server_state WHERE vault_id=?",
                (identity,)).fetchone()
            assert head and head[0] and head[1] == 2, "populated head missing"
            assert len(metadata["object_catalog"]) == 3 and len(metadata["revisions"]) == 2
            assert len(metadata["revision_parents"]) == 1 and len(metadata["revision_objects"]) >= 3
        objects = {}
        for path in (self.server / "objects").rglob("*"):
            if path.is_dir():
                continue
            info = path.lstat()
            assert (stat.S_ISREG(info.st_mode) and info.st_nlink == 1 and
                    info.st_uid == os.getuid() and stat.S_IMODE(info.st_mode) == 0o600)
            objects[path] = (info.st_dev, info.st_ino, info.st_mode, info.st_uid,
                             info.st_nlink, info.st_size, digest(path))
        return metadata, objects

    def populate(self, seed):
        global PHASE
        PHASE = "protocol-seed"
        result = subprocess.run(
            [seed, self.server, self.root / "seed-client", self.password,
             self.root / "handoff-0-recovery", self.vaults[0]["vaultId"]],
            env=self.environment, cwd=self.work, stdin=subprocess.DEVNULL,
            capture_output=True, timeout=60)
        assert (result.returncode, result.stdout, result.stderr) == (
            0, b"POPULATED_SEQUENCE_2_READBACK_STOPPED\n", b""), "seed failed; output withheld"
        self.vaults[0]["sequence"] = 2
        self.populated = self.population_snapshot()
        assert len(self.populated[1]) == 3, "expected two manifests and one chunk"
        self.files()

    def view(self, phase):
        expected = {"vaults": sorted(self.vaults, key=lambda vault: vault["name"].lower())}
        self.invoke(["vaults", "view"], expected)
        self.files()
        if self.populated is not None:
            metadata, objects = self.population_snapshot()
            assert metadata == self.populated[0], "original populated metadata changed"
            assert all(objects.get(path) == value for path, value in self.populated[1].items()), (
                "original stored objects changed")
        observation = {}
        if self.populated is not None:
            assert any((self.root / "seed-client") in path.parents for path in self.protected)
            assert self.root / "handoff-0-recovery" in self.protected
            observation = {"credential_recovery_storage_preserved": True,
                           "original_metadata_objects_preserved": True}
        print(json.dumps({"phase": phase, "installed_path": str(self.cli), **expected,
                          "protected_files_unchanged": True, "private_modes": True, **observation}))


def exercise(first, second, *, upgrade_rollback=False, state_handoff=False, populated_seed=None):
    assert not state_handoff or upgrade_rollback, "state handoff requires --upgrade-rollback"
    assert populated_seed is None or state_handoff, "populated seed requires --state-handoff"
    assert platform.system() == "Linux" and platform.machine() == "x86_64"
    for binary in [first, second]:
        header = binary.read_bytes()[:20]
        assert header[:6] == b"\x7fELF\x02\x01" and header[18:20] == b"\x3e\x00", binary
    assert digest(first) != digest(second), "Two genuinely different builds are required"
    print(json.dumps({"first": str(first), "first_sha256": digest(first),
                      "second": str(second), "second_sha256": digest(second)}))
    with tempfile.TemporaryDirectory(prefix="ns-cli-install with spaces-") as scratch:
        root = Path(scratch).resolve()
        work = root / "outside checkout"
        tools = root / "tools"
        home = root / "home"
        for directory in [work, tools, home, root / "tmp"]:
            directory.mkdir(mode=0o700)
        required_tools = ["bash", "uname", "sha256sum", "mkdir", "mktemp", "chmod",
                          "mv", "rm", "cmp", "readlink"]
        for tool in required_tools:
            source = shutil.which(tool)
            assert source, f"Missing required tool: {tool}"
            (tools / tool).symlink_to(source)
        print(json.dumps({"real_tools": {tool: str((tools / tool).resolve())
                                         for tool in required_tools}, "python": sys.executable}))
        shell = str((tools / "bash").resolve())
        curl = tools / "curl"
        curl.write_text(f'#!{shell}\nexec "{sys.executable}" "{Path(__file__).resolve()}" --curl "$@"\n')
        curl.chmod(0o700)
        for tag, binary in [(FIRST, first), (SECOND, second)]:
            assets = root / "assets" / tag
            assets.mkdir(parents=True)
            shutil.copyfile(binary, assets / ASSET)
            (assets / (ASSET + ".sha256")).write_text(f"{digest(binary)}  {ASSET}\n")
        environment = {
            "HOME": str(home), "PATH": str(tools), "TERM": "dumb", "NO_COLOR": "1",
            "TMPDIR": str(root / "tmp"), "XDG_CONFIG_HOME": str(home / "config"),
            "XDG_STATE_HOME": str(home / "state"), "XDG_CACHE_HOME": str(home / "cache"),
            "XDG_RUNTIME_DIR": str(home / "runtime"), "NANOSYNC_LEGACY_CLI": "/absent/legacy",
            "FIXTURE_ASSETS": str(root / "assets"), "FIXTURE_LOG": str(root / "retrieval.log"),
            "FIXTURE_LATEST": FIRST,
        }
        if upgrade_rollback and "LD_LIBRARY_PATH" in os.environ:
            environment["LD_LIBRARY_PATH"] = os.environ["LD_LIBRARY_PATH"]
        cli = home / ".local/bin/nanosync"
        installer = [shell, str(REPOSITORY / "build/install.sh")]

        def install(success=True, contains="", flags=(), overrides=None):
            child_environment = environment.copy()
            if overrides is not None:
                child_environment.update(overrides)
            result = run([*installer, *flags], child_environment, work)
            assert (result.returncode == 0) == success, result
            assert contains.encode() in result.stdout + result.stderr, result
            if upgrade_rollback and not success:
                expected = (f"nanosync installer: Refusing downgrade from {SECOND} to {FIRST}. "
                            "Use --allow-downgrade intentionally.\n").encode()
                assert (result.returncode, result.stdout, result.stderr) == (1, b"", expected)
            assert not list(home.rglob(".nanosync-install*"))
            assert not list(home.rglob(".stage.*"))

        def receipt(tag, binary):
            receipts = list((home / "state/nanosync-installer").glob("*.receipt"))
            assert len(receipts) == 1
            expected = f"{cli}\n{tag}\n{digest(binary)}\n".encode()
            assert receipts[0].read_bytes() == expected
            assert stat.S_IMODE(receipts[0].stat().st_mode) == 0o600
            assert stat.S_IMODE(cli.stat().st_mode) == 0o755
            assert cli.read_bytes() == binary.read_bytes()
            if upgrade_rollback:
                print(json.dumps({"installed_sha256": digest(cli), "receipt": expected.decode(),
                                  "binary_mode": "0755", "receipt_mode": "0600"}))
            return receipts[0]

        if upgrade_rollback:
            smoke(first, environment, work)
        install(contains=f"Installed nanosync {FIRST}")
        owned = receipt(FIRST, first)
        smoke(cli, environment, work)
        state = InstalledState(cli, environment, work, root) if state_handoff else None
        if state is not None:
            state.initialize()
            state.create("handoff-legacy-populated" if populated_seed else "handoff-legacy-genesis")
            if populated_seed is not None:
                state.populate(populated_seed)
            state.view("legacy-created")
        if not upgrade_rollback:
            install(overrides={"PATH": f"{cli.parent}:{tools}"})
            receipt(FIRST, first)
            smoke(cli, environment, work)
        environment["FIXTURE_LATEST"] = SECOND
        install(contains=f"Installed nanosync {SECOND}")
        receipt(SECOND, second)
        smoke(cli, environment, work)
        if state is not None:
            state.view("native-prior-exact")
            state.create("handoff-native-genesis")
            state.view("native-created-both")
        before = cli.read_bytes(), owned.read_bytes()

        def refused(contains, flags=(), overrides=None):
            install(False, contains, flags, overrides)
            assert (cli.read_bytes(), owned.read_bytes()) == before
            if upgrade_rollback:
                print(json.dumps({"refusal_preserved_sha256": digest(cli),
                                  "receipt": owned.read_text()}))

        refused("downgrade", overrides={"NANOSYNC_VERSION": FIRST})
        if upgrade_rollback:
            smoke(cli, environment, work)
            if state is not None:
                state.view("native-after-refusal")
            install(contains=f"Installed nanosync {FIRST}", flags=["--allow-downgrade"],
                    overrides={"NANOSYNC_VERSION": FIRST})
            receipt(FIRST, first)
            smoke(cli, environment, work)
            if state is not None:
                state.view("legacy-explicit-rollback-both")
                if populated_seed is not None:
                    print("PASS: installed populated legacy -> Blood -> legacy handoff; sequence-2 head, "
                          "catalog/references and stored object identities/hashes unchanged; "
                          "Blood-created vault retained; credential/recovery identities/private modes preserved")
                else:
                    print("PASS: installed genesis-only state handoff; two exact IDs/names/sequence-1 heads; "
                          "first vault unchanged; protected non-DB bytes and file identities/modes preserved")
        else:
            checksum = root / "assets" / SECOND / (ASSET + ".sha256")
            checksum.write_text(f"{'0' * 64}  {ASSET}\n")
            refused("SHA-256 mismatch")
            checksum.write_text(f"{digest(second)}  {ASSET}\n")
            cli.write_bytes(before[0] + b"tampered\n")
            install(False, "Modified destination", ["--adopt-existing", "--no-verify"])
            assert cli.read_bytes() == before[0] + b"tampered\n" and owned.read_bytes() == before[1]
            cli.write_bytes(before[0])
            owned.write_bytes(before[1] + b"extra\n")
            install(False, "Malformed ownership receipt", ["--adopt-existing", "--no-verify"])
            assert cli.read_bytes() == before[0] and owned.read_bytes() == before[1] + b"extra\n"
            owned.write_bytes(before[1])
            cli.unlink()
            install(False, "Receipt exists but destination is missing", ["--adopt-existing"])
            assert not cli.exists() and owned.read_bytes() == before[1]
            cli.write_bytes(before[0])
            cli.chmod(0o755)

            for directory, diagnostic in [(home / "unknown-bin", "Unknown nanosync provenance"),
                                          (home / ".nix-profile/bin", "Nix-managed")]:
                directory.mkdir(parents=True)
                shutil.copy2(cli, directory / "nanosync")
                refused(diagnostic, ["--adopt-existing"], {"PATH": f"{directory}:{tools}"})
                assert (directory / "nanosync").read_bytes() == before[0]

            cli.unlink()
            cli.symlink_to(second)
            install(False, "Refusing symlink", ["--adopt-existing"])
            assert cli.is_symlink() and second.read_bytes() == before[0]

            cli.unlink()
            cli.write_bytes(before[0])
            cli.chmod(0o755)
            owned.unlink()
            install(False, "Unknown destination ownership")
            assert cli.read_bytes() == before[0]
            install(contains="previous version is unknown", flags=["--adopt-existing"])
            receipt(SECOND, second)
            smoke(cli, environment, work)
        requests = (root / "retrieval.log").read_text().splitlines()
        assert requests.count(f"{BASE_URL}/download/{FIRST}/{ASSET}") == 2
        assert requests.count(f"{BASE_URL}/download/{SECOND}/{ASSET}") == (1 if upgrade_rollback else 3)
        print(json.dumps({"retrievals": requests}))
        assert not (home / "config").exists() and not (home / ".nanosync").exists()
        if upgrade_rollback:
            print("PASS: legacy install, Blood upgrade, downgrade refusal preserving bytes/receipt, "
                  "explicit legacy rollback; 30 exact help/error checks")
        else:
            print("PASS: first install, owned rerun, distinct-build update, 24 installed help/error checks; "
                  "downgrade/checksum/tamper/receipt/PATH/Nix-path/symlink/manual-adoption guards")
    assert not root.exists()
    print(f"CLEANED: {root}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["--curl"]:
        retrieve(sys.argv[2:])
    else:
        arguments = sys.argv[1:]
        upgrade_rollback = arguments[:1] == ["--upgrade-rollback"]
        if upgrade_rollback:
            arguments = arguments[1:]
        state_handoff = arguments[:1] == ["--state-handoff"]
        if state_handoff:
            arguments = arguments[1:]
        populated_seed = None
        if arguments[:1] == ["--populated-seed"]:
            populated_seed = Path(arguments[1]).resolve(strict=True)
            arguments = arguments[2:]
        assert len(arguments) == 2, (
            "Usage: python3 cli-install.py FIRST_BLOOD_CLI SECOND_BLOOD_CLI\n"
            "   or: python3 cli-install.py --upgrade-rollback [--state-handoff "
            "[--populated-seed EXECUTABLE]] LEGACY_CLI BLOOD_CLI")
        SAFE_REHEARSAL = populated_seed is not None
        try:
            exercise(*[Path(argument).resolve(strict=True) for argument in arguments],
                     upgrade_rollback=upgrade_rollback, state_handoff=state_handoff,
                     populated_seed=populated_seed)
        except Exception as error:
            if not SAFE_REHEARSAL:
                raise
            classification = "SQLITE" if isinstance(error, sqlite3.Error) else "HARNESS_FAILURE"
            frames = traceback.extract_tb(error.__traceback__)
            coordinates = [frame.lineno for frame in frames
                           if frame.filename == __file__ and 0 < frame.lineno < 10000][-8:]
            record = {"failed": True, "phase": PHASE, "classification": classification,
                      "coordinates": coordinates}
            if isinstance(error, sqlite3.Error):
                code = getattr(error, "sqlite_errorcode", None)
                if isinstance(code, int) and 0 < code < 65536:
                    record["sqlite_code"] = code
            print(json.dumps(record), file=sys.stderr)
            sys.exit(1)

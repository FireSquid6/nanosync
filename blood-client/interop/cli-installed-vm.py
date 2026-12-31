"""Guest-only real installed ELF, dependency closure and unchanged installer checks."""
import importlib.util
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tempfile


def verify(payload, ldd):
    assert Path("/etc/nanosync-cli-installed-verification").read_text() == "owned-networkless-guest\n"
    assert os.getuid() == 1000 and Path.home() == Path("/home/verifier")
    print(json.dumps({"guest_cpuinfo": Path("/proc/cpuinfo").read_text()}), flush=True)
    assert sorted(path.name for path in Path("/sys/class/net").iterdir()) == ["lo"]
    assert not Path("/home/firesquid").exists()
    mounts = Path("/proc/self/mountinfo").read_text()
    assert " - 9p " not in mounts and " - virtiofs " not in mounts
    store_mount = next(line for line in mounts.splitlines() if line.split()[4] == "/nix/store")
    assert "ro" in store_mount.split()[5].split(","), store_mount
    print(json.dumps({"isolation": "no NIC, no host shares, read-only guest store image",
                      "store_mount": store_mount, "mountinfo": mounts}))

    specification = importlib.util.spec_from_file_location(
        "installer_fixture", payload / "blood-client/interop/cli-install.py")
    fixture = importlib.util.module_from_spec(specification)
    specification.loader.exec_module(fixture)
    closure = json.loads((payload / "closure.json").read_text())
    assert all(Path(root).is_dir() for root in closure["closure"])
    home = Path.home()
    work = home / "outside source"
    prefix = home / "installed prefix/bin"
    work.mkdir(mode=0o700)
    prefix.mkdir(parents=True, mode=0o700)
    cli = prefix / "nanosync"
    shutil.copyfile(payload / "second", cli)
    cli.chmod(0o755)
    environment = {
        "HOME": str(home), "PATH": str(prefix), "TERM": "dumb", "NO_COLOR": "1",
        "XDG_CONFIG_HOME": str(home / "config"), "XDG_STATE_HOME": str(home / "state"),
        "XDG_CACHE_HOME": str(home / "cache"), "XDG_RUNTIME_DIR": str(home / "runtime"),
        "NANOSYNC_LEGACY_CLI": "/absent/legacy",
    }
    try:
        assert fixture.digest(cli) == fixture.digest(payload / "second")
        version = fixture.run([cli, "--version"], environment, work)
        version_error = (b"Error [INVALID_INPUT]: error: unknown option '--version'\n"
                         b"Run nanosync --help to see available commands and flags.\n")
        assert (version.returncode, version.stdout, version.stderr) == (2, version_error, b"")
        fixture.smoke(cli, environment, work)
        linked = fixture.run([ldd, cli], environment, work)
        assert linked.returncode == 0 and b"not found" not in linked.stdout + linked.stderr
        paths = re.findall(r"/nix/store/[^\s()]+", linked.stdout.decode())
        assert paths, "No linked dependencies reported"
        for path in paths:
            assert Path(path).is_file(), path
            assert "/".join(str(Path(path).resolve()).split("/")[:4]) in closure["closure"], path
        assert closure["interpreter"] in paths
        trace = fixture.run([closure["interpreter"], "--list", cli], environment, work)
        assert trace.returncode == 0 and b"not found" not in trace.stdout + trace.stderr
        traced_paths = re.findall(r"/nix/store/[^\s()]+", trace.stdout.decode())
        assert {Path(path).resolve() for path in paths} == {
            Path(path).resolve() for path in traced_paths
        }
        print(json.dumps({"copied_sha256": fixture.digest(cli), "linked_paths": paths,
                          "closure_roots": closure["roots"], "closure_count": len(closure["closure"])}))
        assert not (home / "config").exists() and not (home / ".nanosync").exists()
        # Immutable payload paths must not turn the ordinary symlink case into a Nix target.
        with tempfile.TemporaryDirectory(prefix="ns-cli-inputs-") as scratch:
            inputs = Path(scratch).resolve()
            assert not inputs.is_relative_to("/nix/store")
            for name in ["first", "second"]:
                staged = inputs / name
                shutil.copyfile(payload / name, staged)
                assert fixture.digest(staged) == fixture.digest(payload / name)
            print(json.dumps({"staged_inputs": str(inputs),
                              "first_sha256": fixture.digest(inputs / "first"),
                              "second_sha256": fixture.digest(inputs / "second")}))
            fixture.exercise(inputs / "first", inputs / "second")
        assert not inputs.exists()
        print(f"CLEANED INPUTS: {inputs}")
    finally:
        cli.unlink()
        prefix.rmdir()
        prefix.parent.rmdir()
        work.rmdir()
    assert not cli.exists() and not work.exists()
    print("T41 PASS: copied-prefix version/help/errors/noninteractive and linked closure; "
          "unchanged offline installer fixture; owned guest files removed")


if __name__ == "__main__":
    verify(Path(sys.argv[1]), sys.argv[2])

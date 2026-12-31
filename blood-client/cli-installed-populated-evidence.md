# Installed populated-state rehearsal resumed at clean `d2f6580`

**Implementing run and independent coordinator replay passed. No release/cutover or completed gate.**
One fresh offline build pair, selected check/lint, strict TypeScript, ABI/closure
inspection and one isolated populated live run passed. No live correction/rerun
was needed in the implementing run. The coordinator then used the exact approved replay inputs once without rebuilding.

## Verified resumed result

Restored the archived candidate without changing the historical archive. The
observer now opens `f"{(self.server / 'metadata.sqlite').as_uri()}?mode=ro"` under
`contextlib.closing`, closing the read-only connection before the next ordinary
command. No production/installer/lock/dependency/crypto changes. The helper is
byte-identical to the archived final helper, including verified port **17337**.
Default and genesis-only flag selection/assertions remain intact; they were not
separately runtime-tested.

The one same installed path passed all six phases: legacy empty, legacy
sequence-2 populated, Blood exact prior view, Blood-created separate sequence-1
vault, refusal of implicit downgrade, and explicit legacy rollback reading both.
Nine ordinary state commands, four installer calls, **30 exact help/error
checks**; exact receipt/binary modes/hashes and refusal preservation passed.
Original vault UUID `56f586b9-4bff-44da-9353-4d4b277d6cad` remained sequence 2;
Blood-created UUID `0aa7f524-459c-45d7-aea6-0e25cc503259` remained sequence 1.

At every populated boundary, original per-vault `server_state`, `revisions`,
`revision_parents`, `revision_objects`, `object_catalog`, `recovery_wraps`,
`upload_sessions`, `vault_creations` rows matched exactly, including head.
Global `metadata_migrations`, `accounts`, `bootstrap_state`, `devices`,
`password_sessions`, `enrollment_requests` rows matched exactly. Original three
stored objects retained hashes, identity, owner, mode, links and size. Metadata
DB identity/private mode stayed fixed, not its changing bytes. Existing pepper,
bootstrap, password, recovery and seed-client credential files retained hashes,
identities and private modes; only boolean observations were emitted, not secret
values or their hashes. Disposable server/client/password/recovery state was
removed; runtime tmp is empty and outer stderr is empty.

Populated-mode command logging omits arbitrary streams. Failures emit only a
fixed phase/classification and at most eight bounded fixture line coordinates,
plus a numeric SQLite result code when supplied by SQLite. The outer verifier
allowlists those fields and discards unrecognized output. No exception text is
reported. Default/genesis-only logging remains as before.

Observer self-check invoked the actual snapshot method on synthetic SQLite
state: exact URI, `SQLITE_READONLY`, connection unusable after return, subsequent
normal writer and no stray `?mode=ro` DB all passed. A separate failure-format
check passed. The observer self-check's first draft had a Python mock parameter
collision (`uri`); corrected only that test, not candidate/runtime, then passed.
Initial hygiene under system Python lacked NumPy; existing pinned Python env
ran it successfully without installation. Remaining hygiene findings are layout/
long-line diagnostics, not a clean hygiene claim; no post-pass candidate edits.

## Fresh artifacts and environment

| Artifact | SHA-256 |
| --- | --- |
| Legacy | `be081552306e7c6ee0097bf615fc902663aafa05e8720d692071494e24551da2` |
| Blood | `d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612` |
| Seed | `2a2860864bb9e45e93096f0b866e354c9840b0ed1231ca7d052b00ec540563c2` |

Legacy freshly built from unchanged `fe20891` via pinned Bun 1.4.2,
offline/frozen/ignore-scripts dependencies and unchanged binary build script.
Blood freshly built using pinned 0.0.23, locked offline project shell, generic
CPU, separate DB and copied package cache; identical output hash is not artifact
reuse. Seed freshly compiled from the genuine legacy protocol helper. One seed
build preparation command initially lacked the destination directory; creating
that directory resolved it before compilation or any live run.

Unchanged 106-path read-only verified Nix runtime closure; private bwrap net/PID
namespaces, loopback only, absent host HOME/checkout/usr/etc/bin/Bun/Blood,
installed-only CLI PATH and no source fallback. Synthetic local `v0.0.1`/`v0.0.2`
assets only. All three loader/NEEDED inventories inspected; Blood requires
GLIBC_2.42, Nix glibc 2.44 loader and Nix/checkout RUNPATH. This is a
**Nix-closure-dependent local rehearsal**, not portable ABI qualification.

## Evidence and independent replay handoff

Historical `.cache/cli-installed-populated-69d779b/archive.sha256` reverified
unchanged. New private `.cache/cli-installed-populated-d2f6580/` retains safe
source/scripts, logs, observer/failure checks, ABI, input hashes, closure and
verified public output. No secret fixture state archived.

Short-lived private `/tmp/ns-cli-populated-resume.YLyZjR` retains the exact
successful binaries and read-only fixture inputs for **one independent t41
replay**, without rebuild or further candidate edits. `replay.sha256` pins the
runner/verifier/source/help/installer/closure/ELFs. The coordinator verified every hash and the tracked fixture identity, ran once, and confirmed exit 0, empty outer stderr, all six state phases, 30 exact help/error checks, nine state commands, four installer calls and empty fixture tmp. The safe public result was retained in the ignored archive; the owned replay scratch and binaries were removed.

```sh
OUT=/tmp/ns-cli-populated-resume.YLyZjR
# Already executed once each:
bash "$OUT/build.sh"
bash "$OUT/blood.sh" check nanosync_cli.main
bash "$OUT/blood.sh" lint nanosync_cli.main
# Strict tsc via pinned Node 24.22.2, same options as historical command below.
# Seed: pinned Bun build --compile --target=bun-linux-x64
#   blood-client/interop/cli-installed-populated.ts --outfile "$OUT/populated-seed"
# inside the same offline legacy build sandbox.
bash "$OUT/run.sh" > "$OUT/verification.json" 2> "$OUT/verification.stderr"
# Independent coordinator replay, executed once before removing the owned OUT:
(cd "$OUT" && sha256sum -c replay.sha256)
bash "$OUT/run.sh" > "$OUT/t41.json" 2> "$OUT/t41.stderr"
```

No broad suites, dependency installation, host/mobile work, agents, goals,
commits/push or release actions in the implementing run. Historical failed evidence below is preserved as history, not relabeled a pass.

---

# Historical installed populated-state attempt at clean `69d779b`

**STOPPED_AT_RETRY_LIMIT — NOT a populated upgrade/rollback pass.**
Only this evidence note remains changed. The tested candidate is archived locally;
`interop/cli-install.py` is restored byte-for-byte to HEAD. Its existing
`--upgrade-rollback --state-handoff` remains **genesis-only**. No new option is
shipped, no release published, and no parity/checklist gate closes.

## Exact safe labels

| Label | Tested result |
| --- | --- |
| `OFFLINE_LOCAL_BUILDS_PASS` | One fresh legacy build from `fe20891`, one fresh pinned generic Blood CLI build; unchanged installer/production sources/locks. Separate compiled fixture helper. |
| `FOCUSED_GATES_PASS` | `blood check nanosync_cli.main`, `blood lint nanosync_cli.main` (zero findings), strict TypeScript for the helper, ELF inspection and closure verification. |
| `PRIVATE_RUNTIME_PREFLIGHT_PASS` | Both launches asserted distinct net/PID namespaces, loopback only, absent host HOME/checkout/usr/etc/bin and absent Bun/Blood executables in the mounted store. |
| `FIRST_RUNTIME_FAILED_BEFORE_SEED` | Helper requested port 0, rejected by existing server configuration (requires 1–65535). No populated result. |
| `ONE_RUNTIME_FIX_RERUN` | Changed helper port to 17337, bound explicitly to 127.0.0.1 inside the private network namespace. |
| `REAL_PROTOCOL_SEED_PASS` | On rerun, helper returned exit 0, empty stderr and exact `POPULATED_SEQUENCE_2_READBACK_STOPPED` stdout. It asserted approved enrollment, real publish acceptance, sequence-2 head, decrypted chunk readback, graceful stop, connection refusal and owner-lock removal. |
| `POPULATED_SNAPSHOT_FAILED` | Rerun then failed at candidate `cli-install.py:157`, executing the first metadata snapshot comprehension (`populate:189`, installer exercise:290). Public diagnostic retained coordinates only; unverified streams were discarded. |
| `INSTALLED_POPULATED_HANDOFF_NOT_PROVEN` | No successful populated legacy view, Blood upgrade view/create, refusal preservation or explicit rollback in this attempt. No exact original metadata/object/credential preservation claim. |
| `COORDINATOR_INDEPENDENT_NOT_RUN` | No successful candidate to hand off. No independent/coordinator pass claimed; no agent launched. |
| `TEARDOWN_PASS` | Disposable runtime tmp empty after both failures; no owned process remained. Build/source/package-cache/ELF scratch removed. No password, recovery, client credential, database or stored object archived. |

## Candidate scope and stopping point

The candidate added only an opt-in `--populated-seed EXECUTABLE` to the current
installer seam plus a named `cli-installed-populated.ts` helper. The installed
legacy CLI initialized the private server and created its first vault through
its ordinary same-path commands. A separately compiled **legacy-source fixture
helper**, not the installed server executable, then used the actual
`cli-vault-delete.ts` enrollment/unlock/HttpRemote publish/download flow on that
server directory. No fabricated head, SQL insert or invented ciphertext was used.
The helper's passed assertions are the only sequence-2 evidence here; they are
not a successful installed legacy/Blood/legacy handoff.

The intended snapshot covered original per-vault metadata, credential tables,
stored object hashes/identities and private credential/recovery files. It did
**not** complete. Static inspection after stopping shows the Python SQLite name
was `.../metadata.sqlite?mode=ro` without the `file:` URI prefix; `uri=True` alone
does not make that an enforced read-only URI. No further installer patch or installer runtime was attempted after the one allowed runtime correction. The coordinator checked the archive hashes and independently calibrated pinned Python SQLite in fresh private temporary state: the malformed name opens a separate empty file, while `f"{db.as_uri()}?mode=ro"` sees the original schema and refuses a write with `SQLITE_READONLY`. This verifies the observer prerequisite only, not the full installer scenario. This is a bounded harness
failure, not evidence of a product incompatibility or an unavailable dependency.
The incomplete candidate was removed from the working tree rather than shipping
a knowingly failing option.

## Inputs and limits

| Locally built artifact | SHA-256 |
| --- | --- |
| Legacy | `0b469543a21a8eac077ec2b0a9f7847b9490a9bc0de019e5a2307330e6ecf2a0` |
| Blood | `d3708bf76eb648b7a1db3e22a42692bdba133c314e77e7a7d46d10afd2e7e612` |
| Final helper | `1330a21b479757756cf892fc6897d0e648886fd7abf7a0435d811514f3f9343e` |

These were **local synthetic `v0.0.1`/`v0.0.2` assets**, not fetched cross-version
release artifacts. Legacy source matched unchanged `packages`, `bun.lock`, root
manifest and installer/binary build scripts at `fe20891`; built using cached Bun
1.4.2, offline/frozen/ignore-scripts dependencies and unchanged `build/binary.sh`.
Blood used the locked offline project shell, cached 0.0.23 compiler,
`BLOOD_CPU=generic`, separate compiler DB and copied package cache.

All three ELFs retain the Nix glibc 2.44 loader. Blood has direct GLIBC_2.42
requirements and Nix/checkout RUNPATH; this is **Nix-closure-dependent local
rehearsal**, not portable release/ABI qualification. Native was built and inspected,
but the attempt stopped before installing/running it. Final helper ABI was
inspected after its port correction; initial `abi.log` describes the port-0 helper.

Runtime reused the prior handoff's 106-path verified read-only closure, bwrap
`--unshare-all --die-with-parent --new-session --clearenv`, private proc/dev/tmp,
read-only copied inputs and one owned writable `/fixture`. CLI PATH remained only
its installed directory; no Bun executable or source fallback was available.
The fixture helper embeds Bun internally, like the compiled legacy artifact;
this is not a Bun-free fixture implementation. LD_LIBRARY_PATH explicitly supplied
only captured glibc/GCC libraries. Outer stderr was empty on both launches.

Strict TypeScript initially crashed under Bun's tsc runner before checking code;
the standard Node 24.22.2 runner passed the same strict invocation, and passed
again for the final helper. That tooling failure is retained, not hidden.

## Evidence archive

Ignored, private **0700** `.cache/cli-installed-populated-69d779b/` retains only
safe tested-source snapshots, exact build/runtime scripts, input hashes, closure
roots/list/verification, build/check/lint/strict-TS logs, ABI inventories, the two
sanitized failure records and cleanup record. No runtime-state files or ELFs
remain. The archived candidate is **failed experimental code, not a shipped or
replay-certified implementation**; scripts record the original removed scratch
path `/tmp/ns-cli-populated-install.yzWmwK`.

Core executed commands (full wrappers/argv in that archive):

```sh
# build.sh: fresh offline legacy + Blood build, once each
bash "$OUT/build.sh"
bash "$OUT/blood.sh" check nanosync_cli.main
bash "$OUT/blood.sh" lint nanosync_cli.main
# Strict helper check, standard cached Node runner:
node node_modules/typescript/bin/tsc --noEmit --strict --skipLibCheck \
  --target ESNext --module preserve --moduleResolution bundler \
  --allowImportingTsExtensions --types bun --lib ESNext,DOM,DOM.Iterable \
  blood-client/interop/cli-installed-populated.ts
# Within the isolated run.sh namespace, twice (one port correction):
python3 /source/blood-client/interop/cli-install.py --upgrade-rollback \
  --state-handoff --populated-seed /input/populated-seed /input/legacy /input/native
```

No broad suites, dependency/crypto changes, personal state, host configuration,
mobile work, goals, agents, commits or push. Existing default installer and
unmodified genesis-only modes were not separately rerun. Their source/receipt/Bun
absence semantics are unchanged, **not newly runtime-certified by this attempt**.

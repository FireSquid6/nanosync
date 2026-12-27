# First sync

**Prerequisite:** [Install the Linux CLI](installation.md). This demo uses one machine, two disposable folders, and isolated state. It does not touch `~/.nanosync`.

```text
first/  <-->  demo vault (127.0.0.1:7337)  <-->  second/
```

## 1. Initialize and provision

**Terminal A:**

```sh
umask 077
DEMO=$(mktemp -d "$HOME/nanosync-demo.XXXXXX")
printf 'Demo directory: %s\n' "$DEMO"
nanosync server init --server-dir "$DEMO/server"
nanosync server vaults create --server-dir "$DEMO/server" --name demo
```

- Set an owner password at the hidden prompt.
- Save the recovery key outside the sync folders, then retype it when prompted. It cannot be retrieved later. Do not log this terminal.
- Create the vault before starting the server; local creation requires a stopped runtime.

```sh
nanosync server run --server-dir "$DEMO/server" --host 127.0.0.1 --port 7337 \
  --web-ui --external-origin http://127.0.0.1:7337
```

Leave the server running. `http://127.0.0.1:7337/admin` uses the owner password. This HTTP setup is for local testing only.

## 2. Start the client daemon, then enroll and approve a client

**Terminal B:** paste the demo directory printed in terminal A, then start the daemon:

```sh
umask 077
printf 'Demo directory from terminal A: '
read -r DEMO
test -d "$DEMO/server" || exit 1
nanosync client daemon --client-dir "$DEMO/client"
```

Leave terminal B running. **Terminal C:** paste the same directory, then enter the owner password when asked.

```sh
umask 077
printf 'Demo directory from terminal A: '
read -r DEMO
test -d "$DEMO/server" || exit 1
nanosync client connections add --client-dir "$DEMO/client" \
  --url http://127.0.0.1:7337 --alias demo --device-name demo-linux --wait-ms 0
```

**Expected:** a request UUID, verification code, and exit **3** (saved, pending approval).

```sh
nanosync server devices view --server-dir "$DEMO/server"
```

Compare the codes. Approve the exact matching request UUID, not the device name. You can also approve in `/admin` and skip the first three lines below.

```sh
printf 'Verified pending device UUID: '
read -r DEVICE_ID
nanosync server devices approve --server-dir "$DEMO/server" --device-id "$DEVICE_ID"
nanosync client connections add --client-dir "$DEMO/client" \
  --url http://127.0.0.1:7337 --alias demo --wait-ms 0
```

The second `add` resumes the saved request and stores credentials without asking for the password again.

## 3. Bind two empty demo folders

In terminal C:
```sh
mkdir "$DEMO/first" "$DEMO/second"
nanosync client vaults connect --client-dir "$DEMO/client" \
  --server demo --vault demo --path "$DEMO/first"
nanosync client vaults connect --client-dir "$DEMO/client" \
  --server demo --vault demo --path "$DEMO/second"
```

- Enter the recovery key when asked. Approval grants access; the key unlocks the data.
- New bindings sync automatically. Folders must not overlap or contain private state.

## 4. Publish and receive a file

```sh
printf 'Hello from nanosync\n' > "$DEMO/first/hello.txt"
nanosync client sync --client-dir "$DEMO/client" --path "$DEMO/first"
nanosync client sync --client-dir "$DEMO/client" --path "$DEMO/second"
cmp "$DEMO/first/hello.txt" "$DEMO/second/hello.txt"
```

`cmp` prints nothing when the files match. `client sync` waits for one daemon pass; the daemon continues syncing both folders afterward.

For another device, enroll separately against the server's HTTPS address, approve its own request, and deliver the recovery key securely. See [Mobile sync](mobile.md) for phones and tablets.

## Finish safely

- Stop the daemon in terminal B and the server in terminal A with Ctrl-C. Remove only the disposable demo directory, after you finish inspecting it.
- Before importing real files: take an independent backup and set up [ignore rules](ignore-rules.md). Existing files participate in sync.
- Before connecting another machine: [configure an HTTPS reverse proxy](server.md#https-reverse-proxy).

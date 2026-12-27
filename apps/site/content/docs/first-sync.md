# First sync

Try nanosync with disposable folders on one Linux machine before connecting personal files. This exercise keeps the server on loopback, isolates client state from `~/.nanosync`, and binds two independent folders to one demo vault. It requires the executable from [Installation](installation.md).

## 1. Initialize and provision

In terminal A, create a private demo directory under your home directory:

```sh
umask 077
DEMO=$(mktemp -d "$HOME/nanosync-demo.XXXXXX")
printf 'Demo directory: %s\n' "$DEMO"
nanosync server init --server-dir "$DEMO/server"
nanosync server vaults create --server-dir "$DEMO/server" --name demo
```

Set an owner password at the hidden prompts. Vault creation displays a recovery secret and asks you to retype it to acknowledge its backup. Save it privately, outside the sync folders; it cannot be retrieved later. Do not record this terminal in shared logs.

Local vault creation requires a stopped runtime. Now start it:

```sh
nanosync server run --server-dir "$DEMO/server" --host 127.0.0.1 --port 7337 \
  --web-ui --external-origin http://127.0.0.1:7337
```

Leave this terminal running. Browser administration is available at `http://127.0.0.1:7337/admin`, using the owner password. This HTTP setup is for the same machine only, not a public deployment.

## 2. Start the client daemon, then enroll and approve a client

In terminal B, enter the exact demo directory printed in terminal A and start the daemon:

```sh
umask 077
printf 'Demo directory from terminal A: '
read -r DEMO
test -d "$DEMO/server" || exit 1
nanosync client daemon --client-dir "$DEMO/client"
```

Leave terminal B running. In terminal C, enter the same directory and enroll:

```sh
umask 077
printf 'Demo directory from terminal A: '
read -r DEMO
test -d "$DEMO/server" || exit 1
nanosync client connections add --client-dir "$DEMO/client" \
  --url http://127.0.0.1:7337 --alias demo --device-name demo-linux --wait-ms 0
```

Enter the owner password. The command submits a request, prints its UUID and verification code, and normally exits **3**, meaning pending approval, not failure to save the request.

Review the request on this same server:

```sh
nanosync server devices view --server-dir "$DEMO/server"
```

Compare the verification code with the client's printed code. Device names are labels, not proof of identity. Enter the exact matching request UUID:

```sh
printf 'Verified pending device UUID: '
read -r DEVICE_ID
nanosync server devices approve --server-dir "$DEMO/server" --device-id "$DEVICE_ID"
nanosync client connections add --client-dir "$DEMO/client" \
  --url http://127.0.0.1:7337 --alias demo --wait-ms 0
```

The repeated add resumes the saved request and stores approved credentials; it does not need a new password. You could instead approve the matching request in `/admin`.

## 3. Bind two empty demo folders

Still in terminal C:

```sh
mkdir "$DEMO/first" "$DEMO/second"
nanosync client vaults connect --client-dir "$DEMO/client" \
  --server demo --vault demo --path "$DEMO/first"
nanosync client vaults connect --client-dir "$DEMO/client" \
  --server demo --vault demo --path "$DEMO/second"
```

Supply the vault recovery secret when asked. It is needed only when this client lacks the vault key. Approval grants server access; the recovery secret separately unlocks encrypted data. The daemon starts syncing new folders after you confirm the binding. The folders must not overlap, and neither may contain server or client private state.

## 4. Publish and receive a file

```sh
printf 'Hello from nanosync\n' > "$DEMO/first/hello.txt"
nanosync client sync --client-dir "$DEMO/client" --path "$DEMO/first"
nanosync client sync --client-dir "$DEMO/client" --path "$DEMO/second"
cmp "$DEMO/first/hello.txt" "$DEMO/second/hello.txt"
```

`cmp` produces no output when the contents match. The daemon continues syncing both folders while it runs. `client sync` asks it for a pass and waits; it doesn't start another sync process. For a second physical device, enroll it independently against the server's HTTPS address, approve its own request, and provide the recovery secret securely.

## Finish safely

Stop the daemon in terminal B and the server in terminal A with Ctrl-C. The demo directory remains available for inspection; this guide deliberately does not delete state or secrets automatically. Keep the private directory until you have finished testing, then remove only this disposable demo using your usual file-management tools.

For real folders, create [ignore rules](ignore-rules.md) before first import, take an independent backup, and understand that existing local files participate in synchronization. See [Server](server.md) before enabling remote access.

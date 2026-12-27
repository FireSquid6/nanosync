# Run a server

The executable includes the HTTP API, metadata and object storage, integrity scanning, and optional browser administration. It does not terminate TLS.

## Initialize private storage

Run as the server's dedicated OS user, not root. Keep server state outside all sync roots.

```sh
umask 077
nanosync server init --server-dir "$HOME/nanosync-server"
nanosync server vaults create --server-dir "$HOME/nanosync-server" --name documents
```

- Set an owner password.
- Save and acknowledge the vault recovery key. It cannot be retrieved later. Local creation handles plaintext keys temporarily on the operator's machine.

```sh
# API only, loopback at 127.0.0.1:7337
nanosync server run --server-dir "$HOME/nanosync-server"

# Or enable browser admin on the same listener
nanosync server run --server-dir "$HOME/nanosync-server" --web-ui \
  --external-origin http://127.0.0.1:7337
```

Run **one** command. Stop with Ctrl-C or SIGTERM before switching.

| Setting | Result |
| --- | --- |
| `--web-ui` | Enables `/admin` on the same listener. Log in with the owner password. No extra frontend or assets needed. |
| No `--web-ui` | Admin assets and APIs return 404. |
| No `--external-origin` | Enrollment can discover an enabled UI, but no admin link is advertised. |

## HTTPS reverse proxy

```text
Clients / browser
       | HTTPS: sync.example.com
       v
Reverse proxy
       | HTTP: 127.0.0.1:8787
       v
nanosync
```

For a proxy on the same host, configure its HTTPS virtual host first:

```sh
nanosync server run --server-dir "$HOME/nanosync-server" \
  --host 127.0.0.1 --port 8787 --web-ui \
  --external-origin https://sync.example.com --trusted-proxy 127.0.0.1
```

**Proxy checklist**

- Accept only your intended hostname. Route all paths to the backend; keep admin assets on the same HTTPS origin.
- Preserve `Origin` and `X-Nanosync-CSRF`. Disable shared caching for admin HTML and API responses.
- Allow streaming uploads with suitable size and timeout limits. Don't log authorization headers, cookies, passwords, or request bodies.

**Backend checklist**

- Set `--external-origin` to the public scheme, host, and optional port. No path or trailing slash.
- Set `--trusted-proxy` to the exact socket-peer IP as observed by the backend, not a hostname, subnet, or forwarded header. The configured origin is authoritative for that peer. Restrict access; untrusted processes sharing that IP are not distinguishable.
- If the proxy is on a different host, bind an appropriate backend interface, firewall it to the proxy, and add `--acknowledge-exposure` for nonloopback binding. This flag does **not** provide TLS or allow nonloopback browser HTTP. A VPN does not waive HTTPS for browser access.
- Never publicly expose the backend. Test enrollment and browser login using the public HTTPS URL before syncing real data.

## Process and storage ownership

| Server state | Operations |
| --- | --- |
| Must stop | Initialization, local vault creation, offline reports, consistent backups. |
| Can keep running | Device administration, vault view/rename/delete, vault creation in `/admin`. |

- One runtime per server directory. For a lock error, stop the owner and retry; don't delete `.sync-owner`. Definitely dead owners are recovered automatically.
- Restart with the same OS user and directory. For a service manager, use absolute executable and state paths and allow graceful shutdown.
- Back up the **entire stopped state**, not just `metadata.sqlite` or the executable. See [Administration](administration.md#backups-and-recovery) and [Security](security.md).

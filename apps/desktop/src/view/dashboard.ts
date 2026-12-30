export interface ServerView {
  serverId: string;
  alias: string;
  url: string;
  deviceId: string;
}

export interface EnrollmentView {
  alias: string;
  url: string;
  deviceName: string;
  deviceId: string;
  status: string;
  verificationCode?: string;
  adminUrl?: string;
}

export interface PointView {
  connectionId: string;
  serverId: string;
  vaultId: string;
  root: string;
  paused: boolean;
  running: boolean;
  lastSuccess: number | null;
  error: string | null;
}

export interface VaultView { vaultId: string; name: string; unlocked: boolean }
export interface DashboardSnapshot {
  servers: ServerView[];
  pending: EnrollmentView[];
  points: PointView[];
}

export interface ViewBridge {
  snapshot(): Promise<DashboardSnapshot>;
  enroll(input: { url: string; alias: string; deviceName: string; password?: string; fresh?: boolean }): Promise<unknown>;
  removeServer(server: string, force: boolean): Promise<unknown>;
  vaults(server: string): Promise<VaultView[]>;
  unlock(server: string, vault: string, recoverySecret: string): Promise<unknown>;
  connect(input: { server: string; vault: string; path: string; confirmNonempty: boolean }): Promise<unknown>;
  disconnect(path: string, force: boolean): Promise<unknown>;
  pause(connectionId: string): Promise<unknown>;
  resume(connectionId: string): Promise<unknown>;
  sync(path: string): Promise<unknown>;
  pickFolder(): Promise<string | null>;
  openFolder(path: string): Promise<unknown>;
  openExternal(url: string): Promise<unknown>;
  quickSetup(): Promise<{ ready: boolean; foregroundCommand?: string }>;
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, className?: string) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text: string, action: () => void, className = "") {
  const node = element("button", text, className);
  node.type = "button";
  node.addEventListener("click", action);
  return node;
}

function field(form: HTMLElement, label: string, type = "text", required = true) {
  const wrapper = element("label", label);
  const input = element("input");
  input.type = type;
  input.required = required;
  if (type === "password") input.autocomplete = "off";
  wrapper.append(input);
  form.append(wrapper);
  return input;
}

function checkbox(form: HTMLElement, label: string) {
  const wrapper = element("label", undefined, "check");
  const input = element("input");
  input.type = "checkbox";
  wrapper.append(input, document.createTextNode(label));
  form.append(wrapper);
  return input;
}

export function actionableError(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  const messages: Record<string, string> = {
    DAEMON_UNAVAILABLE: "The sync daemon is not reachable. Start it below, then retry.",
    DAEMON_DOWN: "The sync daemon is not reachable. Start it below, then retry.",
    CONNECTION_IN_USE: "This server still has linked folders. Disconnect them first, or explicitly confirm forced removal.",
    UNSYNCED_WORK: "Pending work remains. Sync first, or explicitly confirm discarding pending sync state.",
    NONEMPTY: "This folder contains files. Confirm that existing files may participate in synchronization.",
    INVALID_INPUT: "Check the supplied values and try again.",
    NOT_FOUND: "This item changed or is no longer available. Refresh and select it again.",
    REQUEST_TIMEOUT: "The server did not respond. Check connectivity, then retry; enrollment can be resumed.",
    CONFLICT: "The saved state changed or conflicts with this request. Refresh before trying again.",
    INPUT_REQUIRED: "Unlock the vault with its recovery key before linking a folder.",
    UNAUTHORIZED: "Access was denied. Check device approval with the server owner.",
    OPEN_FAILED: "The system could not open this item. Check that a file manager or browser is installed.",
  };
  // Native errors may contain input or transport details; never echo arbitrary exception messages.
  return messages[code] ?? "The action could not complete. Check daemon/server availability and folder permissions, then retry. Pending work is preserved.";
}

export function formatSuccess(timestamp: number | null): string {
  if (timestamp === null) return "Not synced yet";
  const date = new Date(timestamp);
  return Number.isNaN(date.valueOf()) ? "Not synced yet" : date.toLocaleString();
}

export function mountDashboard(root: HTMLElement, bridge: ViewBridge) {
  const header = element("header", undefined, "app-header");
  const brand = element("div", undefined, "brand");
  brand.append(element("span", "↔", "brand-mark"), element("strong", "nanosync"));
  const refresh = button("Refresh", () => {
    report("");
    void reload();
  });
  header.append(brand, element("span", "Desktop client", "muted"), refresh);

  const main = element("main");
  const heading = element("div", undefined, "page-heading");
  const title = element("div");
  title.append(element("p", "YOUR WORK, EVERYWHERE", "eyebrow"), element("h1", "Your sync points"),
    element("p", "One place for your servers, vaults, and local folders.", "muted"));
  heading.append(title, button("＋ Add server", () => addServer(), "primary"));
  const notice = element("p", undefined, "notice");
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  const content = element("div");
  const footer = element("footer", "Closing this window does not stop sync. The daemon keeps your enabled folders up to date.");
  main.append(heading, notice, content, footer);
  root.replaceChildren(header, main);
  let disposed = false;
  let loading = false;
  let busy = 0;
  let snapshot: DashboardSnapshot | null = null;

  function report(message: string, failure = false) {
    notice.textContent = message;
    notice.className = failure ? "notice error" : "notice";
    notice.setAttribute("role", failure ? "alert" : "status");
  }

  async function perform(action: () => Promise<unknown>, message: string) {
    busy++;
    root.setAttribute("aria-busy", "true");
    try {
      await action();
      report(message);
      await reload();
    } catch (error) {
      report(actionableError(error), true);
    } finally {
      busy--;
      if (!busy) root.removeAttribute("aria-busy");
    }
  }

  function dialog(titleText: string, submitText: string, submit: () => Promise<unknown>, success: string) {
    const modal = element("dialog");
    const form = element("form");
    const title = element("h2", titleText);
    title.id = "dialog-title";
    modal.setAttribute("aria-labelledby", title.id);
    const body = element("div", undefined, "form-body");
    const errorBox = element("p", undefined, "error");
    errorBox.setAttribute("role", "alert");
    const actions = element("div", undefined, "actions");
    const cancel = button("Cancel", () => modal.close());
    const confirm = element("button", submitText, "primary");
    confirm.type = "submit";
    actions.append(cancel, confirm);
    form.append(title, body, errorBox, actions);
    modal.append(form);
    root.append(modal);
    const previousFocus = document.activeElement;
    modal.addEventListener("close", () => {
      form.reset();
      modal.remove();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (confirm.disabled) return;
      busy++;
      confirm.disabled = true;
      cancel.disabled = true;
      modal.setAttribute("aria-busy", "true");
      const preventClose = (event: Event) => event.preventDefault();
      modal.addEventListener("cancel", preventClose);
      try {
        await submit();
        modal.close();
        report(success);
        await reload();
      } catch (error) {
        errorBox.textContent = actionableError(error);
      } finally {
        form.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(input => { input.value = ""; });
        busy--;
        confirm.disabled = false;
        cancel.disabled = false;
        modal.removeAttribute("aria-busy");
        modal.removeEventListener("cancel", preventClose);
      }
    });
    // Open after callers populate fields, so native dialog focus lands on the first input.
    queueMicrotask(() => { if (!disposed) modal.showModal(); });
    return body;
  }

  function addServer(pending?: EnrollmentView) {
    let url: HTMLInputElement, alias: HTMLInputElement, deviceName: HTMLInputElement, password: HTMLInputElement;
    const body = dialog(pending ? "Start a new enrollment" : "Add a server", "Request approval", async () => {
      const input = { url: url.value.trim(), alias: alias.value.trim(), deviceName: deviceName.value.trim(),
        password: password.value, fresh: !!pending };
      password.value = "";
      await bridge.enroll(input);
    }, "Enrollment updated. Compare the verification code with the server owner, then resume after approval.");
    body.append(element("p", "Your owner password is used only for enrollment. Approve this device outside the app; no server page is loaded here."));
    if (pending) body.append(element("p", "This explicitly replaces the denied or expired request with a new device identity.", "warning"));
    url = field(body, "Server URL");
    url.placeholder = "https://sync.example.com";
    alias = field(body, "Server alias");
    alias.maxLength = 128;
    deviceName = field(body, "Device display name");
    deviceName.maxLength = 128;
    deviceName.value = "Linux desktop";
    password = field(body, "Owner password", "password");
    if (pending) {
      url.value = pending.url; url.readOnly = true;
      alias.value = pending.alias; alias.readOnly = true;
      deviceName.value = pending.deviceName;
    }
  }

  function removeServer(server: ServerView) {
    let force: HTMLInputElement;
    const body = dialog(`Remove ${server.alias}?`, "Remove server", () => bridge.removeServer(server.serverId, force.checked),
      "Server removed locally. Remote device access has not been revoked; local files and remote data are preserved.");
    body.append(element("p", "This forgets the local registration, not the remote device. Ask the server owner to revoke remote access separately."));
    force = checkbox(body, "Force removal: disconnect all linked folders and discard pending sync state. Local files and remote data are preserved.");
    force.closest("label")!.classList.add("warning");
  }

  function disconnect(point: PointView) {
    let force: HTMLInputElement;
    const body = dialog("Disconnect folder?", "Disconnect", () => bridge.disconnect(point.root, force.checked), "Folder disconnected. Your files remain on disk.");
    body.append(element("code", point.root), element("p", "Stops synchronization for this folder. Local files and remote data are preserved. Unsynced work blocks ordinary disconnect."));
    force = checkbox(body, "Force disconnect: I understand pending synchronization state will be discarded.");
    force.closest("label")!.classList.add("warning");
  }

  async function selectVault(server: ServerView) {
    await perform(async () => {
      const vaults = await bridge.vaults(server.serverId);
      if (disposed) return;
      let selection: HTMLSelectElement, path: HTMLInputElement, recovery: HTMLInputElement, confirmNonempty: HTMLInputElement;
      const body = dialog(`Link a folder · ${server.alias}`, "Link folder", async () => {
        const vault = vaults.find(item => item.vaultId === selection.value);
        if (!vault) throw { code: "NOT_FOUND" };
        if (!vault.unlocked) {
          const secret = recovery.value;
          recovery.value = "";
          await bridge.unlock(server.serverId, vault.vaultId, secret);
        }
        await bridge.connect({ server: server.serverId, vault: vault.vaultId, path: path.value.trim(), confirmNonempty: confirmNonempty.checked });
      }, "Folder linked and enabled. The daemon will sync it automatically.");
      if (!vaults.length) body.append(element("p", "No vaults available. Ask the server owner to create one, then cancel and retry."));
      const label = element("label", "Vault");
      selection = element("select");
      selection.required = true;
      for (const vault of vaults) {
        const option = element("option", `${vault.name} · ${vault.unlocked ? "unlocked" : "locked"}`);
        option.value = vault.vaultId;
        selection.append(option);
      }
      label.append(selection); body.append(label);
      recovery = field(body, "Vault recovery key (not your owner password)", "password");
      const updateLock = () => {
        const locked = !vaults.find(item => item.vaultId === selection.value)?.unlocked;
        recovery.required = locked;
        recovery.closest("label")!.hidden = !locked;
        recovery.value = "";
      };
      selection.addEventListener("change", updateLock); updateLock();
      path = field(body, "Local folder (absolute path)");
      path.pattern = "/.*";
      body.append(button("Choose folder…", () => void perform(async () => {
        const chosen = await bridge.pickFolder();
        if (chosen) path.value = chosen;
      }, "Folder selected.")));
      confirmNonempty = checkbox(body, "If this folder already contains files, I confirm they may participate in synchronization.");
      body.append(element("p", "Folders must not overlap another sync point. Newly linked folders start syncing automatically.", "muted"));
    }, "Select a vault and a local folder.");
  }

  function enrollmentCard(pending: EnrollmentView) {
    const card = element("article", undefined, "enrollment card");
    card.append(element("p", `DEVICE ENROLLMENT · ${pending.status.toUpperCase()}`, "eyebrow"), element("h2", pending.alias), element("p", pending.url, "muted"), element("p", `Device: ${pending.deviceName} · ${pending.deviceId}`));
    if (pending.verificationCode) card.append(element("p", "Compare this code with the server owner before approval:"), element("code", pending.verificationCode, "verification"));
    card.append(element("p", "Approve this device via the server's /admin page or the server CLI, then resume enrollment here."));
    const actions = element("div", undefined, "actions");
    if (pending.adminUrl) actions.append(button("Open /admin ↗", () => void perform(() => bridge.openExternal(pending.adminUrl!), "Administration opened in your browser.")));
    if (["denied", "expired"].includes(pending.status)) actions.append(button("Start new enrollment", () => addServer(pending), "primary"));
    else actions.append(button("Resume enrollment", () => void perform(() => bridge.enroll({ url: pending.url, alias: pending.alias, deviceName: pending.deviceName }), "Enrollment checked. If approved, you can now link a folder."), "primary"));
    card.append(actions);
    return card;
  }

  function pointCard(point: PointView) {
    const row = element("article", undefined, "point");
    const info = element("div", undefined, "point-info");
    const state = point.running ? "Syncing" : point.error ? "Needs attention" : point.paused ? "Paused" : "Watching";
    info.append(element("span", state, `badge ${point.error ? "bad" : point.paused ? "neutral" : "good"}`), element("h3", point.root),
      element("p", `Vault ${point.vaultId}`, "muted"), element("p", `Last successful sync: ${formatSuccess(point.lastSuccess)}`, "muted"));
    if (point.error) info.append(element("p", "Sync failed. Check that the server is online, the vault still exists, and this folder is writable; then use Sync Now to retry.", "error"));
    const actions = element("div", undefined, "actions point-actions");
    actions.append(button("Open Folder", () => void perform(() => bridge.openFolder(point.root), "Folder opened.")),
      button(point.paused ? "Resume" : "Pause", () => void perform(() => point.paused ? bridge.resume(point.connectionId) : bridge.pause(point.connectionId), point.paused ? "Automatic sync resumed." : "Automatic sync paused. Sync Now still works.")),
      button(point.running ? "Queue Sync" : "Sync Now", () => void perform(() => bridge.sync(point.root), "Sync completed. Paused folders remain paused."), "primary"),
      button("Disconnect", () => disconnect(point), "quiet danger"));
    row.append(info, actions);
    return row;
  }

  function render(data: DashboardSnapshot) {
    const summary = element("section", undefined, "summary");
    summary.setAttribute("aria-label", "Sync overview");
    for (const [value, label] of [[data.servers.length, "Servers"], [data.points.length, "Sync points"], [data.points.filter(point => point.paused).length, "Paused"], [data.points.filter(point => point.error).length, "Need attention"]]) {
      const stat = element("div"); stat.append(element("strong", String(value)), element("span", String(label))); summary.append(stat);
    }
    content.replaceChildren(summary);
    for (const pending of data.pending) content.append(enrollmentCard(pending));
    if (!data.servers.length && !data.pending.length) {
      const empty = element("section", undefined, "empty card");
      empty.append(element("span", "↔", "empty-mark"), element("h2", "A home for your files. Everywhere."), element("p", "Add your first server, approve this device, then choose a vault and link a local folder.", "muted"), button("Add your first server", () => addServer(), "primary"));
      content.append(empty);
    }
    for (const server of data.servers) {
      const section = element("section", undefined, "server card");
      const heading = element("div", undefined, "server-heading");
      const info = element("div");
      info.append(element("p", "SERVER", "eyebrow"), element("h2", server.alias), element("p", server.url, "muted"));
      const actions = element("div", undefined, "actions");
      actions.append(button("Link folder", () => void selectVault(server), "primary"), button("Remove server", () => removeServer(server), "quiet danger"));
      heading.append(info, actions); section.append(heading);
      const points = data.points.filter(point => point.serverId === server.serverId);
      if (!points.length) section.append(element("p", "No folders linked. Choose a vault to create your first sync point.", "empty-row muted"));
      for (const point of points) section.append(pointCard(point));
      content.append(section);
    }
    const orphaned = data.points.filter(point => !data.servers.some(server => server.serverId === point.serverId));
    if (orphaned.length) {
      const section = element("section", undefined, "card");
      section.append(element("h2", "Missing server registration"), element("p", "Restore the server registration or disconnect these saved folders.", "error"));
      for (const point of orphaned) section.append(pointCard(point));
      content.append(section);
    }
  }

  function renderDaemonDown() {
    const card = element("section", undefined, "card daemon-down");
    card.append(element("p", "DAEMON OFFLINE", "eyebrow"), element("h2", "Let's get sync running"),
      element("p", "Opening this app never starts a daemon silently. Start it in a terminal, or allow Quick Setup to install and start a per-user systemd service."),
      element("code", "nanosync client daemon"), element("p", "Keep that terminal running. No systemd user manager? The foreground command works without one.", "muted"));
    const actions = element("div", undefined, "actions");
    actions.append(button("Quick Setup…", () => {
      const body = dialog("Enable automatic sync?", "Install, enable & start", async () => {
        const result = await bridge.quickSetup();
        if (!result.ready) {
          const command = element("code", result.foregroundCommand ?? "nanosync client daemon");
          body.append(element("p", "The user service manager is unavailable. Run this foreground command, then cancel and retry:", "warning"), command);
          throw { code: "DAEMON_UNAVAILABLE" };
        }
      }, "Sync daemon is ready. Automatic startup is enabled.");
      body.append(element("p", "Allow Nanosync to install its per-user unit and run systemctl --user enable --now nanosync.service? This starts sync now and on future logins. It does not enable lingering or change system services."));
    }, "primary"), button("Retry connection", () => void reload()));
    card.append(actions);
    content.replaceChildren(card);
  }

  async function reload() {
    if (disposed || loading) return;
    loading = true;
    refresh.disabled = true;
    try {
      snapshot = await bridge.snapshot();
      if (!disposed) render(snapshot);
    } catch (error) {
      if (!disposed) {
        if (snapshot) report("Cannot refresh status. Showing the last known state; check the daemon and retry.", true);
        else report(actionableError(error), true);
        renderDaemonDown();
      }
    } finally {
      loading = false;
      refresh.disabled = false;
    }
  }

  void reload();
  const refreshVisible = () => {
    if (!document.hidden && !root.querySelector("dialog")) void reload();
  };
  const interval = setInterval(refreshVisible, 60_000);
  window.addEventListener("scheduleChanged", refreshVisible);
  window.addEventListener("focus", refreshVisible);
  document.addEventListener("visibilitychange", refreshVisible);
  return { refresh: reload, dispose() {
    disposed = true;
    clearInterval(interval);
    window.removeEventListener("scheduleChanged", refreshVisible);
    window.removeEventListener("focus", refreshVisible);
    document.removeEventListener("visibilitychange", refreshVisible);
    root.querySelectorAll("dialog").forEach(modal => { modal.close(); modal.remove(); });
    root.replaceChildren();
  } };
}

import BackgroundTasks
import SwiftUI
import UserNotifications

final class AppDelegate: NSObject, UIApplicationDelegate {
    let client = Client()

    func application(
        _ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: Client.backgroundID, using: .main) { [client] task in
            MainActor.assumeIsolated {
                let work = Task { @MainActor in
                    client.schedule()
                    await client.syncAll(background: true)
                    task.setTaskCompleted(
                        success: !Task.isCancelled
                            && !client.settings.vaults.contains { $0.background && !$0.paused && $0.error != nil })
                }
                task.expirationHandler = { work.cancel() }
            }
        }
        return true
    }
}

@main
struct NanosyncApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var delegate
    private var client: Client { delegate.client }
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            Dashboard(client: client)
                .task(id: phase) {
                    #if SIMULATOR_TEST && targetEnvironment(simulator)
                        if ProcessInfo.processInfo.arguments.contains("--fixture") {
                            if phase == .active { await client.fixture() }
                            return
                        }
                    #endif
                    guard phase == .active else {
                        if phase == .background {
                            client.stopForeground()
                            client.schedule()
                        }
                        return
                    }
                    await client.syncAll()
                    while !Task.isCancelled {
                        do { try await Task.sleep(for: client.nextForegroundDelay()) } catch { return }
                        await client.syncAll(poll: true)
                    }
                }
        }
    }
}

struct Dashboard: View {
    private enum Destination: Hashable {
        case settings
        case vault(UUID)
    }

    let client: Client
    @State private var path: [Destination] = []
    @State private var adding = false
    @State private var selecting: Server?
    @State private var removing: UUID?

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if client.settings.servers.isEmpty && !client.unavailable {
                    ContentUnavailableView {
                        Label("No Servers", systemImage: "server.rack")
                    } description: {
                        Text("Add your server, approve this device, then connect an existing vault. Keep your recovery key outside this app.")
                    } actions: {
                        Button("Add server") { adding = true }
                            .buttonStyle(.borderedProminent)
                    }
                } else {
                    List {
                        if client.unavailable {
                            Label("Configuration unavailable", systemImage: "exclamationmark.triangle")
                        }
                        if client.busy && !adding && selecting == nil {
                            ProgressView("Working…")
                        }
                        ForEach(client.settings.servers) { server in
                            serverSection(server)
                        }
                    }
                    .listStyle(.insetGrouped)
                }
            }
            .navigationTitle("Nanosync")
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) {
                    NavigationLink(value: Destination.settings) {
                        Label("Settings", systemImage: "gearshape")
                            .labelStyle(.iconOnly)
                    }
                    if !client.settings.servers.isEmpty {
                        Button("Add server", systemImage: "plus") { adding = true }
                            .labelStyle(.iconOnly)
                    }
                }
            }
            .disabled(client.busy || client.unavailable)
            .navigationDestination(for: Destination.self) { destination in
                switch destination {
                case .settings:
                    AppSettings(client: client)
                case .vault(let id):
                    if let vault = client.settings.vaults.first(where: { $0.id == id }) {
                        VaultDetail(client: client, vault: vault) { removing = id }
                    } else {
                        ContentUnavailableView("Vault not connected", systemImage: "folder.badge.questionmark")
                    }
                }
            }
            .sheet(isPresented: $adding) { ConnectionForm(client: client, server: nil) }
            .sheet(item: $selecting) { ConnectionForm(client: client, server: $0) }
            .alert("Use cellular data?", isPresented: .constant(client.settings.cellular == nil && !client.unavailable)) {
                Button("Wi-Fi only") { client.configure { $0.cellular = false } }
                Button("Allow cellular") { client.configure { $0.cellular = true } }
            } message: {
                Text("Sync may transfer large files. You can override this default per vault.")
            }
        }
        .onOpenURL { url in
            guard let id = PinnedVault.vaultID(from: url), client.settings.vaults.contains(where: { $0.id == id }) else { return }
            adding = false
            selecting = nil
            path = [.vault(id)]
        }
        .alert(
            "Disconnect?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
            presenting: removing
        ) { id in
            Button("Disconnect", role: .destructive) {
                do {
                    try client.disconnect(id)
                    if case .vault(let openedID) = path.last, !client.settings.vaults.contains(where: { $0.id == openedID }) {
                        path.removeLast()
                    }
                } catch { client.message = error.localizedDescription }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in
            Text("Local files stay. Private keys and pending sync history for this connection are removed. Keep your recovery key.")
        }
        .alert(
            "Nanosync", isPresented: Binding(get: { client.message != nil }, set: { if !$0 { client.message = nil } })
        ) {
            Button("OK") { client.message = nil }
        } message: {
            Text(client.message ?? "")
        }
    }

    private func serverSection(_ server: Server) -> some View {
        Section {
            if server.status == "approved" {
                ForEach(client.settings.vaults.filter { $0.serverID == server.id }) { vault in
                    NavigationLink(value: Destination.vault(vault.id)) {
                        Label {
                            VStack(alignment: .leading) {
                                Text(vault.remote.name)
                                Text(client.progress[vault.id]?.text ?? vault.widgetStatus.status)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                        } icon: {
                            Image(systemName: "folder")
                        }
                    }
                }
                Button("Connect existing vault", systemImage: "folder.badge.plus") { selecting = server }
            } else if server.status == "pending" {
                Text("Compare this code before approving on your server:")
                Text(server.code).textSelection(.enabled).monospaced()
                Button("Check approval / resume", systemImage: "arrow.clockwise") {
                    client.perform { try await client.resume(server) }
                }
            } else {
                Text("Remove this server and enroll again.")
            }
            Button("Remove server", role: .destructive) { removing = server.id }
        } header: {
            Text(server.origin)
                .textCase(nil)
        } footer: {
            Text("\(server.deviceName) · \(server.status.capitalized)")
        }
    }
}

private struct AppSettings: View {
    let client: Client
    @State private var confirmHTTP = false

    var body: some View {
        Form {
            Section {
                Toggle(
                    "Allow cellular by default",
                    isOn: Binding(
                        get: { client.settings.cellular == true },
                        set: { value in client.configure { $0.cellular = value } }))
                Toggle(
                    "Allow insecure local HTTP",
                    isOn: Binding(
                        get: { client.settings.allowHTTP },
                        set: { value in
                            if value { confirmHTTP = true } else { client.configure { $0.allowHTTP = false } }
                        }))
            } header: {
                Text("Network")
            } footer: {
                Text("HTTP exposes passwords and tokens on the network.")
            }
            if let status = client.scheduling {
                Section("Background Sync") { Text(status) }
            } else if client.settings.vaults.contains(where: { $0.background }) {
                Section("Background Sync") {
                    Text("Background enabled. iOS may defer sync until the app reopens.")
                }
            }
            Section("Local Files") {
                Text("Files are stored unencrypted in your chosen folder. Deleting Nanosync removes its On My iPhone folders. Back up unsynced edits first.")
            }
        }
        .disabled(client.busy || client.unavailable)
        .navigationTitle("Settings")
        .alert("Allow insecure HTTP?", isPresented: $confirmHTTP) {
            Button("Allow", role: .destructive) { client.configure { $0.allowHTTP = true } }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("HTTP exposes passwords and tokens on the network. iOS may still block nonlocal servers.")
        }
    }
}

private struct VaultDetail: View {
    let client: Client
    let vault: Vault
    let disconnect: () -> Void

    var body: some View {
        Form {
            Section("Status") {
                if vault.deleted {
                    Label("Deleted on server. Local files preserved.", systemImage: "exclamationmark.triangle")
                } else {
                    if let progress = client.progress[vault.id] {
                        ProgressView(progress.text, value: progress.downloadFraction)
                            .progressViewStyle(.linear)
                    } else if let error = vault.error {
                        Label(error, systemImage: "exclamationmark.circle")
                            .foregroundStyle(Color(uiColor: .systemRed))
                            .textSelection(.enabled)
                    } else if !vault.paused && vault.lastSync == nil {
                        Text("Not synced yet").foregroundStyle(.secondary)
                    }
                    if vault.paused {
                        Label("Paused · manual sync available", systemImage: "pause.circle")
                    }
                    ForEach(vault.conflicts, id: \.self) { Text("Conflict: \($0)").textSelection(.enabled) }
                }
                if let last = vault.lastSync {
                    LabeledContent("Last success", value: last.formatted())
                }
            }
            if !vault.deleted {
                Section("Sync") {
                    Button(vault.paused ? "Resume" : "Pause", systemImage: vault.paused ? "play" : "pause") {
                        client.change(vault) { $0.paused.toggle() }
                    }
                    .accessibilityHint("Controls automatic sync for \(vault.remote.name)")
                    Toggle("Background sync", isOn: Binding(get: { vault.background }, set: setBackgroundSync))
                    Picker(
                        "Data",
                        selection: Binding(get: { vault.policy }, set: { policy in client.change(vault) { $0.policy = policy } })
                    ) {
                        ForEach(Policy.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                    }
                    Button("Sync once with cellular", systemImage: "antenna.radiowaves.left.and.right") {
                        Task { await client.sync(vault.id, once: true, override: true) }
                    }
                    .disabled(client.progress[vault.id] != nil)
                }
            }
            Section("Files") {
                Label(
                    "\(vault.folder.bookmark == nil ? "On My iPhone → Nanosync → " : "")\(vault.folder.name)",
                    systemImage: "folder"
                ).textSelection(.enabled)
            }
            Section("Home Screen Widget") {
                let pinned = client.settings.pinnedVaultID == vault.id
                Button(pinned ? "Unpin from widget" : "Pin to widget", systemImage: pinned ? "pin.slash" : "pin") {
                    client.configure { $0.pinnedVaultID = pinned ? nil : vault.id }
                }
            }
            Section {
                Button("Disconnect vault", role: .destructive, action: disconnect)
            }
        }
        .navigationTitle(vault.remote.name)
        .toolbar {
            if !vault.deleted {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Sync now", systemImage: "arrow.clockwise") {
                        Task { await client.sync(vault.id, once: true) }
                    }
                    .labelStyle(.iconOnly)
                    .disabled(client.progress[vault.id] != nil)
                }
            }
        }
        .disabled(client.busy || client.unavailable)
    }

    private func setBackgroundSync(_ enabled: Bool) {
        client.change(vault) { $0.background = enabled }
        guard enabled else { return }
        Task {
            do {
                _ = try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
            } catch { client.message = error.localizedDescription }
        }
    }
}

private struct ConnectionForm: View {
    let client: Client
    let server: Server?
    @Environment(\.dismiss) private var dismiss
    @State private var origin = ""
    @State private var name = "iPhone"
    @State private var secret = ""
    @State private var choices: [RemoteVault] = []
    @State private var selected = ""
    @State private var picking = false
    @State private var existing: URL?
    @State private var problem: String?
    @State private var loading = false

    var body: some View {
        NavigationStack {
            Form {
                if server != nil {
                    Section("Vault") {
                        if !choices.isEmpty {
                            Picker("Vault", selection: $selected) { ForEach(choices) { Text($0.name).tag($0.id) } }
                            SecureField("Recovery key", text: $secret)
                        } else if !loading && problem == nil {
                            Text("No unconnected vaults available.")
                        }
                    }
                    Section {
                        Label(existing?.lastPathComponent ?? "New folder in On My iPhone → Nanosync", systemImage: "folder")
                        Button("Choose existing local folder") { picking = true }
                        if existing != nil { Button("Use a new folder") { existing = nil } }
                    } header: {
                        Text("Local Folder")
                    } footer: {
                        Text("Non-ignored files in this folder will merge with the server and be uploaded. Choose a dedicated local folder, not cloud storage.")
                    }
                } else {
                    Section("Server") {
                        TextField("https://sync.example.com", text: $origin)
                            .accessibilityLabel("Server URL")
                            .keyboardType(.URL)
                            .textContentType(.URL)
                        SecureField("Owner password", text: $secret)
                    }
                    Section("This Device") {
                        TextField("Device name", text: $name)
                    }
                }
                if let problem {
                    Section {
                        Label(problem, systemImage: "exclamationmark.circle")
                            .foregroundStyle(Color(uiColor: .systemRed))
                    }
                }
                if loading || client.busy {
                    Section {
                        ProgressView(loading ? "Loading vaults…" : server == nil ? "Enrolling…" : "Connecting…")
                    }
                }
            }
            .disabled(client.busy || loading)
            .autocorrectionDisabled().textInputAutocapitalization(.never)
            .navigationTitle(server == nil ? "Add server" : "Connect vault")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }.disabled(client.busy)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(server == nil ? "Enroll" : "Connect and sync") { submit() }
                        .disabled(client.busy || loading || secret.isEmpty || (server != nil && selected.isEmpty))
                }
            }
            .interactiveDismissDisabled(client.busy)
            .fileImporter(isPresented: $picking, allowedContentTypes: [.folder]) { result in
                do { existing = try result.get() } catch { problem = error.localizedDescription }
            }
            .task {
                guard let server else { return }
                loading = true
                defer { loading = false }
                do {
                    choices = try await client.available(server)
                    selected = choices.first?.id ?? ""
                } catch { problem = error.localizedDescription }
            }
        }
    }

    private func submit() {
        let credential = secret
        let knownServers = client.settings.servers.count
        secret = ""
        client.perform {
            do {
                if let server, let remote = choices.first(where: { $0.id == selected }) {
                    let id = try await client.connect(server, remote, recovery: credential, existing: existing)
                    Task { await client.sync(id) }
                } else if server == nil {
                    try await client.enroll(origin, password: credential, name: name)
                }
                dismiss()
            } catch {
                if server == nil && client.settings.servers.count > knownServers {
                    dismiss()
                    client.message = error.localizedDescription
                } else {
                    problem = error.localizedDescription
                }
            }
        }
    }
}

extension Client {
    func perform(_ action: @escaping @MainActor () async throws -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do { try await action() } catch { message = error.localizedDescription }
        }
    }
}

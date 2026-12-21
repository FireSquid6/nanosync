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
                    while !Task.isCancelled {
                        await client.syncAll()
                        do { try await Task.sleep(for: .seconds(60)) } catch { return }
                    }
                }
        }
    }
}

struct Dashboard: View {
    @Bindable var client: Client
    @Environment(\.colorScheme) private var scheme
    @State private var adding = false
    @State private var selecting: Server?
    @State private var removing: UUID?
    @State private var confirmHTTP = false
    @State private var collapsed = Set<UUID>()

    var body: some View {
        NavigationStack {
            List {
                if client.settings.servers.isEmpty {
                    Section("Get started") {
                        Text(
                            "Add your server, approve this device, then connect an existing vault. Keep your recovery key outside this app."
                        )
                    }
                }
                ForEach(client.settings.servers) { server in
                    Section {
                        DisclosureGroup(
                            isExpanded: Binding(
                                get: { !collapsed.contains(server.id) },
                                set: { open in
                                    if open { collapsed.remove(server.id) } else { collapsed.insert(server.id) }
                                })
                        ) {
                            if server.status == "approved" {
                                ForEach(client.settings.vaults.filter { $0.serverID == server.id }) { vault in
                                    VaultPanel(client: client, vault: vault) { removing = vault.id }
                                }
                                Button("Connect existing vault") { selecting = server }
                            } else if server.status == "pending" {
                                Text("Compare this code before approving on your server:")
                                Text(server.code).textSelection(.enabled).font(.callout.monospaced())
                                Button("Check approval / resume") { client.perform { try await client.resume(server) } }
                            } else {
                                Text("Remove this server and enroll again.")
                            }
                            Button("Remove server", role: .destructive) { removing = server.id }
                        } label: {
                            VStack(alignment: .leading) {
                                Text(server.origin).font(.headline.monospaced())
                                Text("\(server.deviceName) · \(server.status)").font(.caption)
                            }
                        }
                    }
                }
                Button("Add server", systemImage: "plus") { adding = true }
                Section("Settings") {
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
                    if let status = client.scheduling {
                        Text(status).font(.caption)
                    } else if client.settings.vaults.contains(where: { $0.background }) {
                        Text("Background enabled. iOS may defer sync until the app reopens.").font(.caption)
                    }
                    Text(
                        "Files are stored unencrypted in your chosen folder. Deleting Nanosync removes its On My iPhone folders. Back up unsynced edits first."
                    ).font(.footnote)
                }
            }
            .disabled(client.busy || client.unavailable)
            .overlay { if client.busy { ProgressView().padding().background(.regularMaterial) } }
            .scrollContentBackground(.hidden)
            .background(
                scheme == .dark ? Color(red: 0.16, green: 0.16, blue: 0.16) : Color(red: 0.98, green: 0.94, blue: 0.79)
            )
            .navigationTitle("Nanosync")
            .sheet(isPresented: $adding) { ConnectionForm(client: client, server: nil) }
            .sheet(item: $selecting) { ConnectionForm(client: client, server: $0) }
            .alert("Use cellular data?", isPresented: .constant(client.settings.cellular == nil && !client.unavailable)) {
                Button("Wi-Fi only") { client.configure { $0.cellular = false } }
                Button("Allow cellular") { client.configure { $0.cellular = true } }
            } message: {
                Text("Sync may transfer large files. You can override this default per vault.")
            }
            .alert("Allow insecure HTTP?", isPresented: $confirmHTTP) {
                Button("Allow", role: .destructive) { client.configure { $0.allowHTTP = true } }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("HTTP exposes passwords and tokens on the network. iOS may still block nonlocal servers.")
            }
            .alert(
                "Disconnect?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
                presenting: removing
            ) { id in
                Button("Disconnect", role: .destructive) {
                    do { try client.disconnect(id) } catch { client.message = error.localizedDescription }
                }
                Button("Cancel", role: .cancel) {}
            } message: { _ in
                Text(
                    "Local files stay. Private keys and pending sync history for this connection are removed. Keep your recovery key."
                )
            }
            .alert(
                "Nanosync", isPresented: Binding(get: { client.message != nil }, set: { if !$0 { client.message = nil } })
            ) {
                Button("OK") { client.message = nil }
            } message: {
                Text(client.message ?? "")
            }
        }
        .fontDesign(.monospaced)
        .tint(scheme == .dark ? Color(red: 0.98, green: 0.74, blue: 0.18) : Color(red: 0.55, green: 0.22, blue: 0.05))
    }
}

private struct VaultPanel: View {
    let client: Client
    let vault: Vault
    let disconnect: () -> Void
    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(vault.remote.name).font(.headline)
            Text("Files → \(vault.folder.bookmark == nil ? "On My iPhone → Nanosync → " : "")\(vault.folder.name)").font(
                .caption
            ).textSelection(.enabled)
            if let last = vault.lastSync { Text("Last success: \(last.formatted())").font(.caption) }
            if vault.deleted {
                Text("Deleted on server. Local files preserved.")
            } else {
                if let progress = client.progress[vault.id] {
                    ProgressView()
                    Text(progress).font(.caption)
                } else if let error = vault.error {
                    Text(error).foregroundStyle(.red).textSelection(.enabled)
                }
                ForEach(vault.conflicts, id: \.self) { Text("Conflict: \($0)").textSelection(.enabled) }
                if vault.paused { Text("Paused · manual sync available").font(.caption) }
                Button(vault.paused ? "Resume" : "Pause") { client.change(vault) { $0.paused.toggle() } }
                    .accessibilityHint("Controls automatic sync for \(vault.remote.name)")
                Toggle(
                    "Background sync",
                    isOn: Binding(
                        get: { vault.background },
                        set: { value in
                            client.change(vault) { $0.background = value }
                            if value {
                                Task {
                                    do {
                                        _ = try await UNUserNotificationCenter.current().requestAuthorization(options: [
                                            .alert, .sound,
                                        ])
                                    } catch { client.message = error.localizedDescription }
                                }
                            }
                        }))
                Picker(
                    "Data",
                    selection: Binding(get: { vault.policy }, set: { policy in client.change(vault) { $0.policy = policy } })
                ) {
                    ForEach(Policy.allCases, id: \.self) { Text($0.rawValue) }
                }
                Group {
                    Button("Sync now") { Task { await client.sync(vault.id, once: true) } }
                    Button("Sync once with cellular") { Task { await client.sync(vault.id, once: true, override: true) } }
                }.disabled(client.progress[vault.id] != nil)
            }
            Button("Disconnect vault", role: .destructive, action: disconnect)
        }.buttonStyle(.borderless).padding(.vertical, 8)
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
                    if choices.isEmpty && !loading { Text("No unconnected vaults available.") }
                    Picker("Vault", selection: $selected) { ForEach(choices) { Text($0.name).tag($0.id) } }
                    SecureField("Recovery key", text: $secret)
                    Text(existing?.lastPathComponent ?? "New folder in On My iPhone → Nanosync")
                    Button("Choose existing local folder") { picking = true }
                    if existing != nil { Button("Use a new folder") { existing = nil } }
                    Text(
                        "Non-ignored files in this folder will merge with the server and be uploaded. Choose a dedicated local folder, not cloud storage."
                    ).font(.footnote)
                } else {
                    TextField("https://sync.example.com", text: $origin).keyboardType(.URL)
                    TextField("Device name", text: $name)
                    SecureField("Owner password", text: $secret)
                }
                if let problem { Text(problem).foregroundStyle(.red) }
                if loading { ProgressView() }
                Button(server == nil ? "Enroll" : "Connect and sync") { submit() }
                    .disabled(secret.isEmpty || (server != nil && selected.isEmpty))
            }
            .disabled(client.busy || loading)
            .autocorrectionDisabled().textInputAutocapitalization(.never)
            .navigationTitle(server == nil ? "Add server" : "Connect vault")
            .toolbar { Button("Cancel") { dismiss() }.disabled(client.busy) }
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

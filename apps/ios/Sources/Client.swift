import BackgroundTasks
import CoreFoundation
import Security
import SwiftUI
import UserNotifications
import WidgetKit

private enum Secrets {
    static func query(_ id: UUID) -> JSON {
        [
            kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Bundle.main.bundleIdentifier!,
            kSecAttrAccount as String: id.uuidString,
        ]
    }
    static func store(_ value: String, id: UUID) throws {
        var attributes = query(id)
        attributes[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        attributes[kSecValueData as String] = Data(value.utf8)
        guard SecItemAdd(attributes as CFDictionary, nil) == errSecSuccess else { throw Failure("Cannot save to Keychain") }
    }
    static func load(_ id: UUID) throws -> String {
        var attributes = query(id)
        attributes[kSecReturnData as String] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(attributes as CFDictionary, &result) == errSecSuccess, let data = result as? Data,
            let value = String(data: data, encoding: .utf8)
        else { throw Failure("Unlock this device to access Keychain or reconnect.") }
        return value
    }
    static func remove(_ id: UUID) throws {
        let status = SecItemDelete(query(id) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure("Keychain cleanup failed") }
    }
}

struct RemoteVault: Codable, Identifiable {
    let vaultId: String
    let name: String
    var id: String { vaultId }
}

struct Server: Identifiable, Codable {
    var id = UUID()
    let origin: String
    let deviceName: String
    let fingerprint: Data
    var status = "pending"
    var code: String { id.uuidString + "-" + fingerprint.prefix(8).map { String(format: "%02X", $0) }.joined() }
}

enum Policy: String, Codable, CaseIterable {
    case inherit = "Default"
    case wifi = "Wi-Fi only"
    case allow = "Allow cellular"
}

struct Vault: Identifiable, Codable {
    var id = UUID()
    let serverID: UUID
    let remote: RemoteVault
    let folder: Folder
    var paused = false
    var background = false
    var policy = Policy.inherit
    var deleted = false
    var lastSync: Date?
    var conflicts: [String] = []
    var error: String?
    var storage: URL { URL.applicationSupportDirectory.appending(component: id.uuidString) }

    var widgetStatus: PinnedVault {
        let status: String
        if deleted { status = "Removed on server" }
        else if error != nil { status = "Needs attention" }
        else if !conflicts.isEmpty { status = conflicts.count == 1 ? "1 conflict" : "\(conflicts.count) conflicts" }
        else if paused { status = "Paused" }
        else { status = lastSync == nil ? "Not synced yet" : "Last sync OK" }
        return PinnedVault(id: id, name: remote.name, status: status, lastSuccess: lastSync)
    }
}

struct Settings: Codable {
    var servers: [Server] = []
    var vaults: [Vault] = []
    var cellular: Bool?
    var allowHTTP = false
    var cleanup: [UUID] = []
    var pinnedVaultID: UUID?
}

struct IdleSyncSchedule {
    private static let firstPollInterval: Duration = .seconds(10)
    // shortcut: Files providers can miss change notifications; keep a bounded full rescan.
    private static let scanInterval: Duration = .seconds(120)
    private static let maxPollInterval: Duration = .seconds(40)
    private let revision: String
    private let sequence: Int
    let scanAt: ContinuousClock.Instant
    private(set) var pollAt: ContinuousClock.Instant
    private var interval = Self.firstPollInterval

    init(revision: String, sequence: Int, now: ContinuousClock.Instant) {
        self.revision = revision
        self.sequence = sequence
        scanAt = now + Self.scanInterval
        pollAt = now + Self.firstPollInterval
    }

    mutating func acceptHead(_ head: JSON?, now: ContinuousClock.Instant) -> Bool {
        guard now < scanAt, let head, head.count == 4, Self.matches(head["protocolVersion"], 1),
            head["status"] as? String == "head", head["revisionId"] as? String == revision,
            Self.matches(head["sequence"], sequence)
        else { return false }
        interval = min(Self.maxPollInterval, interval * 2)
        pollAt = min(scanAt, now + interval)
        return true
    }

    private static func matches(_ value: Any?, _ expected: Int) -> Bool {
        guard let number = value as? NSNumber, CFGetTypeID(number) != CFBooleanGetTypeID() else { return false }
        return number as? Int == expected
    }
}

@MainActor @Observable
final class Client {
    static let backgroundID = Bundle.main.bundleIdentifier! + ".sync"
    private let config = URL.applicationSupportDirectory.appending(component: "settings.json")
    private(set) var settings = Settings()
    var message: String?
    var progress: [UUID: SyncProgress] = [:]
    var scheduling: String?
    var busy = false
    private(set) var unavailable = false
    private var engines: [UUID: Engine] = [:]
    private var backgroundRuns = Set<UUID>()
    @ObservationIgnored var idleNow: () -> ContinuousClock.Instant = { .now }
    private var idleSchedules: [UUID: IdleSyncSchedule] = [:]
    private var retryAt: [UUID: ContinuousClock.Instant] = [:]
    private var headChecks: [UUID: Transport] = [:]
    private var pendingTransport: Transport?
    private var unlocking: Engine?

    init() {
        do {
            var support = URL.applicationSupportDirectory
            try FileManager.default.createDirectory(at: support, withIntermediateDirectories: true)
            var flags = URLResourceValues()
            flags.isExcludedFromBackup = true
            try support.setResourceValues(flags)
            do { settings = try JSONDecoder().decode(Settings.self, from: Data(contentsOf: config)) } catch CocoaError
                .fileReadNoSuchFile
            { try save() }
        } catch {
            unavailable = true
            message = error.localizedDescription
            publishWidget()
            return
        }
        do { try cleanup() } catch { message = error.localizedDescription }
        publishWidget()
    }

    private func publishWidget() {
        let vault = settings.vaults.first { $0.id == settings.pinnedVaultID }
        if PinnedVault.publish(vault?.widgetStatus) {
            WidgetCenter.shared.reloadTimelines(ofKind: PinnedVault.kind)
        }
    }

    private func save() throws {
        try JSONEncoder().encode(settings).write(
            to: config, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    func update(_ edit: (inout Settings) -> Void) throws {
        guard !unavailable else { throw Failure("Configuration unavailable") }
        let before = settings
        edit(&settings)
        if !settings.vaults.contains(where: { $0.id == settings.pinnedVaultID }) { settings.pinnedVaultID = nil }
        do { try save() } catch {
            settings = before
            throw error
        }
        publishWidget()
    }

    func configure(_ edit: (inout Settings) -> Void) {
        do {
            let before = settings
            try update(edit)
            if settings.allowHTTP != before.allowHTTP || settings.cellular != before.cellular { stopForeground(all: true) }
            schedule()
        } catch { message = error.localizedDescription }
    }

    func change(_ vault: Vault, _ edit: (inout Vault) -> Void) {
        guard let index = settings.vaults.firstIndex(where: { $0.id == vault.id }) else { return }
        configure { edit(&$0.vaults[index]) }
        let changed = settings.vaults[index]
        if changed.paused != vault.paused || changed.policy != vault.policy {
            resetIdle(vault.id)
        }
        if changed.paused || changed.policy != vault.policy || (!changed.background && backgroundRuns.contains(vault.id)) {
            engines[vault.id]?.stop()
        }
        if vault.paused && !changed.paused { Task { await sync(vault.id) } }
    }

    private func network(_ origin: String, policy: Policy = .inherit, override: Bool = false) throws -> Transport {
        let allowed = override || policy == .allow || (policy == .inherit && settings.cellular == true)
        return try Transport(origin, cellular: allowed, allowHTTP: settings.allowHTTP)
    }

    func enroll(_ origin: String, password: String, name: String) async throws {
        let transport = try network(origin)
        guard !settings.servers.contains(where: { $0.origin == transport.origin }) else {
            throw Failure("Server already added. Resume enrollment instead.")
        }
        guard !name.isEmpty, name.utf8.count <= 128, name.rangeOfCharacter(from: .controlCharacters) == nil,
            (1...1024).contains(password.utf8.count)
        else { throw Failure("Enter a device name and password") }
        pendingTransport = transport
        defer { pendingTransport = nil }
        let response = try await transport.api("/v1/auth/password", payload: ["protocolVersion": 1, "password": password])
        guard let token = response["sessionToken"] as? String, token.wholeMatch(of: /[A-Za-z0-9_-]{43}/) != nil else {
            throw Failure("Invalid authentication response")
        }
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else {
            throw Failure("Cannot create fingerprint")
        }
        let server = Server(origin: transport.origin, deviceName: name, fingerprint: Data(bytes))
        try Secrets.store(token, id: server.id)
        do { try update { $0.servers.append(server) } } catch {
            try Secrets.remove(server.id)
            throw error
        }
        try await resume(server)
    }

    func resume(_ server: Server) async throws {
        let transport = try network(server.origin)
        pendingTransport = transport
        defer { pendingTransport = nil }
        let fingerprint = server.fingerprint.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        let id = server.id.uuidString.lowercased()
        let token = try Secrets.load(server.id)
        let status: String
        do {
            let reply = try await transport.api(
                "/v1/auth/enrollments", token: token,
                payload: [
                    "protocolVersion": 1, "deviceId": id, "displayName": server.deviceName, "platform": "ios",
                    "clientVersion": "1", "fingerprint": fingerprint,
                ])
            guard reply["deviceId"] as? String == id, let state = reply["status"] as? String,
                ["pending", "approved", "denied", "expired"].contains(state)
            else { throw Failure("Unexpected enrollment response") }
            status = state
        } catch let error as HTTPFailure where error.status == 401 {
            _ = try await transport.api("/v1/vaults", token: token)
            status = "approved"
        }
        guard let index = settings.servers.firstIndex(where: { $0.id == server.id }) else { throw Failure("Server removed") }
        try update { $0.servers[index].status = status }
    }

    func available(_ server: Server) async throws -> [RemoteVault] {
        let transport = try network(server.origin)
        pendingTransport = transport
        defer { pendingTransport = nil }
        let reply = try await transport.api("/v1/vaults", token: Secrets.load(server.id))
        guard let list = reply["vaults"] as? [JSON] else { throw Failure("Missing vault list") }
        let vaults = try JSONDecoder().decode([RemoteVault].self, from: JSONSerialization.data(withJSONObject: list))
        guard vaults.allSatisfy({ UUID(uuidString: $0.id) != nil && !$0.name.isEmpty }) else {
            throw Failure("Invalid vault list")
        }
        return vaults.filter { remote in !settings.vaults.contains { $0.serverID == server.id && $0.remote.id == remote.id }
        }
    }

    private func context(_ server: Server, _ remote: RemoteVault, _ secrets: JSON) throws -> JSON {
        let vault: JSON = ["vaultId": remote.id, "id": remote.id, "rootPath": ""]
        return [
            "server": [
                "baseUrl": server.origin, "token": try Secrets.load(server.id),
                "deviceId": server.id.uuidString.lowercased(),
            ], "vault": vault.merging(secrets) { _, value in value }, "allowHttp": settings.allowHTTP,
        ]
    }

    func connect(_ server: Server, _ remote: RemoteVault, recovery: String, existing: URL? = nil) async throws -> UUID {
        guard server.status == "approved", !recovery.isEmpty else { throw Failure("Approval and recovery key required") }
        let engine = Engine(try network(server.origin), files: nil) { _ in }
        unlocking = engine
        defer { unlocking = nil }
        let result = try await engine.run(context(server, remote, ["recoveryKey": recovery]))
        guard let master = result["masterKeyHex"] as? String, master.wholeMatch(of: /[a-f0-9]{64}/) != nil else {
            throw Failure("Vault unavailable")
        }
        guard settings.servers.contains(where: { $0.id == server.id }),
            !settings.vaults.contains(where: { $0.serverID == server.id && $0.remote.id == remote.id })
        else { throw Failure("Connection changed") }
        let scoped = existing?.startAccessingSecurityScopedResource() == true
        defer { if scoped { existing?.stopAccessingSecurityScopedResource() } }
        let manager = FileManager.default
        let safeName = remote.name.replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: "\\", with: "-")
        let root =
            existing ?? URL.documentsDirectory.appending(component: "Vault - \(safeName) - \(UUID().uuidString.prefix(8))")
        let path = root.resolvingSymlinksInPath().path.lowercased() + "/"
        let documents = URL.documentsDirectory.resolvingSymlinksInPath().path.lowercased() + "/"
        let storage = URL.applicationSupportDirectory.resolvingSymlinksInPath().path.lowercased() + "/"
        guard !documents.hasPrefix(path), !path.hasPrefix(storage), !storage.hasPrefix(path) else {
            throw Failure("Choose a dedicated subfolder")
        }
        for other in settings.vaults {
            let used = try other.folder.resolve().resolvingSymlinksInPath().path.lowercased() + "/"
            guard !path.hasPrefix(used), !used.hasPrefix(path) else { throw Failure("Folder overlaps another vault") }
        }
        if existing == nil { try manager.createDirectory(at: root, withIntermediateDirectories: false) }
        let parent = root.deletingLastPathComponent().resolvingSymlinksInPath().path.lowercased() + "/"
        guard parent == documents || path.hasPrefix(documents) || scoped else {
            throw Failure("Folder access denied. Choose an on-device folder again.")
        }
        let folder = try Folder(root, external: parent != documents)
        guard manager.isWritableFile(atPath: root.path), !settings.vaults.contains(where: { $0.folder.key == folder.key })
        else { throw Failure("Folder is not writable or already connected") }
        let vault = Vault(serverID: server.id, remote: remote, folder: folder)
        try manager.createDirectory(at: vault.storage, withIntermediateDirectories: false)
        try Data("{}".utf8).write(to: vault.storage.appending(component: "journal"), options: .atomic)
        try Secrets.store(master, id: vault.id)
        do { try update { $0.vaults.append(vault) } } catch {
            try Secrets.remove(vault.id)
            throw error
        }
        return vault.id
    }

    private func resetIdle(_ id: UUID) {
        idleSchedules[id] = nil
        retryAt[id] = nil
        headChecks.removeValue(forKey: id)?.cancel()
    }

    private func skipIdlePass(_ vault: Vault, server: Server) async -> Bool {
        let id = vault.id, now = idleNow()
        guard var schedule = idleSchedules[id], now < schedule.scanAt else { return false }
        if now < schedule.pollAt || headChecks[id] != nil { return true }
        let transport: Transport
        do { transport = try network(server.origin, policy: vault.policy) } catch { return false }
        headChecks[id] = transport
        let timeout = Task {
            do { try await Task.sleep(for: .seconds(5)) } catch { return }
            transport.cancel()
        }
        defer { timeout.cancel() }
        var head: JSON?
        do {
            let response = try await transport.engineRequest(encode([
                "path": "/v1/head", "method": "GET",
                "headers": ["authorization": "Bearer " + (try Secrets.load(server.id)),
                            "x-nanosync-vault-id": vault.remote.id],
            ]))
            if response["status"] as? Int == 200, let body = response["bodyBase64"] as? String,
                let data = Data(base64Encoded: body)
            {
                head = try JSONSerialization.jsonObject(with: data) as? JSON
            }
        } catch { /* The full pass owns user-visible errors and deletion handling. */ }
        guard headChecks[id] === transport else { return true }
        headChecks[id] = nil
        guard !Task.isCancelled else { return true }
        guard schedule.acceptHead(head, now: idleNow()) else { return false }
        idleSchedules[id] = schedule
        return true
    }

    func sync(_ id: UUID, once: Bool = false, override: Bool = false, background: Bool = false, poll: Bool = false) async {
        guard !Task.isCancelled, engines[id] == nil, let vault = settings.vaults.first(where: { $0.id == id }), !vault.deleted,
            once || !vault.paused, !background || vault.background,
            let server = settings.servers.first(where: { $0.id == vault.serverID })
        else { return }
        if poll, !once, !background {
            if let retry = retryAt[id], idleNow() < retry { return }
            if await skipIdlePass(vault, server: server) { return }
        }
        resetIdle(id)
        progress[id] = SyncProgress("Starting…")
        if background { backgroundRuns.insert(id) }
        defer {
            progress[id] = nil
            engines[id] = nil
            backgroundRuns.remove(id)
        }
        do {
            let root = try vault.folder.resolve()
            let scoped = root.startAccessingSecurityScopedResource()
            defer { if scoped { root.stopAccessingSecurityScopedResource() } }
            if vault.folder.bookmark != nil && !scoped
                && !root.resolvingSymlinksInPath().path.hasPrefix(
                    URL.documentsDirectory.resolvingSymlinksInPath().path + "/")
            {
                throw Failure("Folder permission lost. Restore access before syncing.")
            }
            let files = VaultFiles(root: root, key: vault.folder.key, storage: vault.storage)
            let engine = Engine(try network(server.origin, policy: vault.policy, override: override), files: files) {
                [weak self] update in self?.progress[id] = update
            }
            engines[id] = engine
            let result = try await engine.run(context(server, vault.remote, ["masterKeyHex": Secrets.load(id)]))
            guard let index = settings.vaults.firstIndex(where: { $0.id == id }) else { return }
            let deleted = result["terminal"] as? String == "vault-deleted"
            let revision = result["revisionId"] as? String
            let sequence = result["sequence"] as? Int
            guard deleted || (revision.flatMap(UUID.init(uuidString:)) != nil && (sequence ?? 0) > 0) else {
                throw Failure("No verified sync result")
            }
            try update {
                $0.vaults[index].deleted = deleted
                $0.vaults[index].error = nil
                if !deleted {
                    $0.vaults[index].lastSync = Date()
                    $0.vaults[index].conflicts = result["conflicts"] as? [String] ?? []
                }
            }
            if !deleted, let revision, let sequence {
                idleSchedules[id] = IdleSyncSchedule(revision: revision, sequence: sequence, now: idleNow())
            }
        } catch {
            if let index = settings.vaults.firstIndex(where: { $0.id == id }) {
                retryAt[id] = idleNow() + .seconds(60)
                let reason = error is CancellationError ? "Interrupted. Resume to continue." : error.localizedDescription
                do { try update { $0.vaults[index].error = reason } } catch { message = error.localizedDescription }
            }
        }
        if background, !Task.isCancelled, let current = settings.vaults.first(where: { $0.id == id }),
            current.error != nil || current.deleted || !current.conflicts.isEmpty
        {
            let content = UNMutableNotificationContent()
            content.title = "Nanosync"
            content.body = "A vault needs attention. Open Nanosync for details."
            do {
                try await UNUserNotificationCenter.current().add(
                    UNNotificationRequest(identifier: id.uuidString, content: content, trigger: nil))
            } catch { scheduling = error.localizedDescription }
        }
    }

    func syncAll(background: Bool = false, poll: Bool = false) async {
        let ids = settings.vaults.filter { !$0.deleted && !$0.paused && (!background || $0.background) }.map(\.id)
        // Limit WebKit memory while allowing a healthy vault past a blocked one.
        await withTaskGroup(of: Void.self) { group in
            for (index, id) in ids.enumerated() {
                if index >= 2 { await group.next() }
                if Task.isCancelled { break }
                group.addTask { await self.sync(id, background: background, poll: poll) }
            }
        }
    }

    func nextForegroundDelay() -> Duration {
        let now = idleNow()
        let pending = settings.vaults.compactMap { vault -> ContinuousClock.Instant? in
            guard !vault.paused, !vault.deleted, engines[vault.id] == nil else { return nil }
            return idleSchedules[vault.id]?.pollAt ?? retryAt[vault.id] ?? now
        }.min()
        guard let pending else { return .seconds(60) }
        return max(.seconds(1), min(.seconds(60), now.duration(to: pending)))
    }

    func stopForeground(all: Bool = false) {
        pendingTransport?.cancel()
        unlocking?.stop()
        idleSchedules.removeAll()
        retryAt.removeAll()
        for transport in headChecks.values { transport.cancel() }
        headChecks.removeAll()
        for (id, engine) in engines where all || !backgroundRuns.contains(id) { engine.stop() }
    }

    func schedule() {
        let scheduler = BGTaskScheduler.shared
        scheduler.cancel(taskRequestWithIdentifier: Self.backgroundID)
        scheduling = nil
        guard settings.vaults.contains(where: { $0.background && !$0.paused && !$0.deleted }) else { return }
        let request = BGProcessingTaskRequest(identifier: Self.backgroundID)
        request.requiresNetworkConnectivity = true
        do {
            try scheduler.submit(request)
            scheduling = "Background requested. iOS decides when it runs."
        } catch { scheduling = "Background unavailable: \(error.localizedDescription)" }
    }

    func disconnect(_ id: UUID) throws {
        let ids = Set(settings.vaults.filter { $0.id == id || $0.serverID == id }.map(\.id) + [id])
        guard !busy, ids.allSatisfy({ engines[$0] == nil }) else {
            throw Failure("Pause sync and wait for it to stop before disconnecting.")
        }
        try update {
            $0.servers.removeAll { $0.id == id }
            $0.vaults.removeAll { ids.contains($0.id) }
            $0.cleanup.append(contentsOf: ids)
        }
        for id in ids { resetIdle(id) }
        schedule()
        try cleanup()
    }

    private func cleanup() throws {
        for id in settings.cleanup {
            try Secrets.remove(id)
            let path = URL.applicationSupportDirectory.appending(component: id.uuidString)
            do { try FileManager.default.removeItem(at: path) } catch CocoaError.fileNoSuchFile {}
            try update { $0.cleanup.removeAll { $0 == id } }
        }
    }
}

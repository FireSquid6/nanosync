import Foundation
import OSLog

struct PinnedVault: Codable, Equatable {
    static let kind = "PinnedVault"
    private static let log = Logger(subsystem: "org.nanosync.ios", category: "PinnedVault")

    let id: UUID
    let name: String
    let status: String
    let lastSuccess: Date?

    private static var file: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "NanosyncWidgetGroup") as? String else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appending(path: "Widget/pinned-vault.json")
    }

    static func read() -> PinnedVault? {
        guard let file, let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(Self.self, from: data)
    }

    static func publish(_ vault: PinnedVault?) -> Bool {
        guard let file else { return false }
        let manager = FileManager.default
        do {
            if let vault {
                guard vault != read() else { return false }
                var directory = file.deletingLastPathComponent()
                try manager.createDirectory(at: directory, withIntermediateDirectories: true)
                var flags = URLResourceValues()
                flags.isExcludedFromBackup = true
                try directory.setResourceValues(flags)
                try JSONEncoder().encode(vault).write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            } else {
                guard manager.fileExists(atPath: file.path) else { return false }
                try manager.removeItem(at: file)
            }
            return true
        } catch {
            log.error("Could not update widget status")
            return false
        }
    }

    var url: URL? {
        guard let scheme = Self.urlScheme else { return nil }
        return URL(string: "\(scheme)://vault/\(id.uuidString)")
    }

    static func vaultID(from url: URL) -> UUID? {
        guard url.scheme == urlScheme, url.host == "vault", url.pathComponents.count == 2 else { return nil }
        return UUID(uuidString: url.lastPathComponent)
    }

    private static var urlScheme: String? {
        Bundle.main.object(forInfoDictionaryKey: "NanosyncWidgetURLScheme") as? String
    }
}

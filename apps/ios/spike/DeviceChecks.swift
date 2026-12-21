import Foundation

struct ProbeFailure: LocalizedError {
    let message: String
    var errorDescription: String? { message }

    init(_ message: String) { self.message = message }
}

struct VaultFixture {
    static let heading = "Nanosync Files probe"
    static let marker = "Edited in place"
    static let maximumBytes = 4096

    private static let edited = "\(heading)\n\(marker)"
    private static let replacement = "\(edited)\nReplaced by Nanosync Probe\n"

    let documents: URL
    private var folder: URL { documents.appending(path: "Probe Vault", directoryHint: .isDirectory) }
    private var file: URL { folder.appending(path: "edit-me.txt", directoryHint: .notDirectory) }

    func prepare() throws {
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
        } catch CocoaError.fileWriteFileExists {
            try checkFolder()
        }
        do {
            try Data("\(Self.heading)\n".utf8).write(to: file, options: .withoutOverwriting)
        } catch CocoaError.fileWriteFileExists {
            _ = try contents()
        }
    }

    func verifiesEdit() throws -> Bool {
        let lines = try contents().split(whereSeparator: \.isNewline)
        return lines.first == Substring(Self.heading) && lines.dropFirst().contains(Substring(Self.marker))
    }

    func replaceVerifiedEdit() throws -> Bool {
        try checkFolder()
        try checkFile(file)
        var coordinationError: NSError?
        var writeResult: Result<Bool, Error>?
        NSFileCoordinator().coordinate(writingItemAt: file, options: .forReplacing, error: &coordinationError) { url in
            writeResult = Result {
                let coordinatedPath = url.standardizedFileURL.path
                let resolvedPath = documents.resolvingSymlinksInPath()
                    .appending(component: folder.lastPathComponent).appending(component: file.lastPathComponent).path
                guard coordinatedPath == resolvedPath || coordinatedPath == file.standardizedFileURL.path else {
                    throw ProbeFailure("Files did not coordinate access at the original probe path.")
                }
                try checkFolder()
                let text = try read(url)
                if text == Self.replacement { return false }
                let normalized = text.replacingOccurrences(of: "\r\n", with: "\n")
                guard normalized == Self.edited || normalized == Self.edited + "\n" else {
                    throw ProbeFailure("Not replaced: expected only the sample heading and external edit line.")
                }
                try Data(Self.replacement.utf8).write(to: url, options: .atomic)
                do {
                    try checkFolder()
                    guard try read(url) == Self.replacement else {
                        throw ProbeFailure("Readback did not match the expected contents.")
                    }
                } catch {
                    throw ProbeFailure("The sample was replaced, but readback failed: \(error.localizedDescription)")
                }
                return true
            }
        }
        if let coordinationError { throw coordinationError }
        guard let writeResult else {
            throw ProbeFailure("Could not coordinate a replacement of the original probe file.")
        }
        return try writeResult.get()
    }

    private func checkFolder() throws {
        let attributes = try folder.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        guard attributes.isDirectory == true, attributes.isSymbolicLink != true else {
            throw ProbeFailure("Probe Vault is no longer an ordinary folder.")
        }
    }

    private func contents() throws -> String {
        try checkFolder()
        var coordinationError: NSError?
        var readResult: Result<String, Error>?
        NSFileCoordinator().coordinate(readingItemAt: file, options: .withoutChanges, error: &coordinationError) { url in
            readResult = Result { try read(url) }
        }
        if let coordinationError { throw coordinationError }
        guard let readResult else { throw ProbeFailure("Could not coordinate a read of the original probe file.") }
        return try readResult.get()
    }

    private func checkFile(_ url: URL) throws {
        var fresh = url
        fresh.removeAllCachedResourceValues()
        let attributes = try fresh.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
        guard attributes.isRegularFile == true, attributes.isSymbolicLink != true else {
            throw ProbeFailure("The original probe path must contain an ordinary file.")
        }
    }

    private func read(_ url: URL) throws -> String {
        try checkFile(url)
        let handle = try FileHandle(forReadingFrom: url)
        defer { handle.closeFile() }
        let bytes = try handle.read(upToCount: Self.maximumBytes + 1) ?? Data()
        guard bytes.count <= Self.maximumBytes, let text = String(data: bytes, encoding: .utf8) else {
            throw ProbeFailure("The probe file must be UTF-8 text under 4 KiB.")
        }
        return text
    }
}

final class NoProbeRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest) async -> URLRequest? { nil }
}

enum LANProbe {
    static func endpoint(_ input: String) throws -> URL {
        let origin = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard var parts = URLComponents(string: origin), parts.scheme?.lowercased() == "https",
              let host = parts.host, !host.isEmpty, parts.user == nil, parts.password == nil,
              parts.query == nil, parts.fragment == nil, parts.path.isEmpty || parts.percentEncodedPath == "/" else {
            throw ProbeFailure("Enter an HTTPS origin, with no credentials, path, query, or fragment.")
        }
        parts.path = "/v1/capabilities"
        guard let url = parts.url else { throw ProbeFailure("Invalid HTTPS origin.") }
        return url
    }

    static func check(_ input: String) async throws {
        let url = try endpoint(input)
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForResource = 15
        let session = URLSession(configuration: configuration, delegate: NoProbeRedirects(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let (bytes, response) = try await session.bytes(from: url)
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            throw ProbeFailure("Expected HTTP 200 from Nanosync; received \(status). Redirects are not followed.")
        }
        var data = Data()
        for try await byte in bytes {
            guard data.count < 16 * 1024 else { throw ProbeFailure("Capabilities response exceeds 16 KiB.") }
            data.append(byte)
        }
        try validateCapabilities(data)
    }

    static func validateCapabilities(_ data: Data) throws {
        struct Capabilities: Decodable {
            let protocolVersions: [Int]
            let revisionFormatVersions: [Int]
            let objectFormatVersions: [Int]
        }
        guard let versions = try? JSONDecoder().decode(Capabilities.self, from: data),
              versions.protocolVersions.contains(1), versions.revisionFormatVersions.contains(1),
              versions.objectFormatVersions.contains(1) else {
            throw ProbeFailure("The server did not advertise the Nanosync v1 protocol and formats.")
        }
    }
}

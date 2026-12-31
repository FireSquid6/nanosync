import CFNetwork
import Foundation
import Security

enum EnrollmentFailure: Error, Equatable {
    case origin, input, busy, alreadyRecorded, noRecord, keychain, random
    case network, redirect, http(Int), bodySize, invalidReply
}

struct EnrollmentReceipt: Equatable, Sendable {
    enum Status: String, Decodable, Sendable { case pending, approved, denied, expired }
    let deviceID: UUID
    let status: Status
}

// Call from native code only. This worker has no UI effect or preferences interface.
@MainActor
final class EnrollmentWorker {
    private let origin: String
    private let keychainService: String
    private let allowsCellularAccess: Bool
    private var busy = false
    private nonisolated static let replyLimit = 4096

    init(origin: String, allowsCellularAccess: Bool = false, developmentLoopbackPort: UInt16? = nil) throws {
        self.origin = try Self.scopedOrigin(origin, developmentLoopbackPort)
        guard let bundleID = Bundle.main.bundleIdentifier else { throw EnrollmentFailure.keychain }
        keychainService = bundleID + ".enrollment.v1"
        self.allowsCellularAccess = allowsCellularAccess
    }

    func start(password: String, deviceName: String) async throws -> EnrollmentReceipt {
        guard !busy else { throw EnrollmentFailure.busy }
        busy = true
        defer { busy = false }
        guard try load() == nil else { throw EnrollmentFailure.alreadyRecorded }
        guard (1...1024).contains(password.utf8.count), Self.validName(deviceName) else {
            throw EnrollmentFailure.input
        }
        let body = try Self.encode(PasswordRequest(password: password))
        let (_, reply) = try await send(.password, body: body)
        let auth = try Self.decode(PasswordReply.self, reply, failure: .invalidReply)
        guard auth.protocolVersion == 1, auth.status == "authenticated", Self.validToken(auth.sessionToken),
              auth.expiresAtMs <= 9_007_199_254_740_991 else { throw EnrollmentFailure.invalidReply }

        var fingerprint = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, fingerprint.count, &fingerprint) == errSecSuccess else {
            throw EnrollmentFailure.random
        }
        let payload = EnrollmentRequest(deviceId: UUID().uuidString.lowercased(), displayName: deviceName,
                                        fingerprint: Self.base64URL(Data(fingerprint)))
        let record = Record(origin: origin, session: auth.sessionToken, body: try Self.encode(payload))
        // A single add publishes the session and the frozen request before any enrollment POST.
        try save(record)
        #if NANOSYNC_ONBOARDING_SYNC
        guard let persisted = try load(), persisted.body == record.body, persisted.session == record.session else {
            throw EnrollmentFailure.keychain
        }
        #endif
        return try await submit(record, expectedID: payload.deviceId)
    }

    func resume() async throws -> EnrollmentReceipt {
        guard !busy else { throw EnrollmentFailure.busy }
        busy = true
        defer { busy = false }
        guard let record = try load() else { throw EnrollmentFailure.noRecord }
        return try await submit(record, expectedID: record.requestID())
    }

    private func submit(_ record: Record, expectedID: String) async throws -> EnrollmentReceipt {
        let (status, body) = try await send(.enrollments, body: record.body, token: record.session)
        let reply = try Self.decode(EnrollmentReply.self, body, failure: .invalidReply)
        guard reply.protocolVersion == 1, reply.deviceId == expectedID, let deviceID = UUID(uuidString: expectedID),
              status == (reply.status == .approved ? 200 : 202) else { throw EnrollmentFailure.invalidReply }
        return EnrollmentReceipt(deviceID: deviceID, status: reply.status)
    }

    #if NANOSYNC_VAULT_RECOVERY
    func recoverVault(_ vault: String, recovery: borrowing Data) async throws {
        let slot = try vaultSlot(vault)
        guard recovery.count == Int(NANOSYNC_RECOVERY_DISPLAY_SIZE) else { throw EnrollmentFailure.input }
        guard !busy else { throw EnrollmentFailure.busy }
        busy = true
        defer { busy = false }
        guard let record = try load() else { throw EnrollmentFailure.noRecord }
        _ = try record.requestID()
        // The server, not a local receipt or the acceptance driver, authorizes this GET.
        let (_, body) = try await send(.recoveryWrap, token: record.session, vault: vault)
        try Task.checkCancellation()
        let wrap = try RecoveryEnvelope.wrap(from: body)
        guard wrap.count <= Self.replyLimit else { throw EnrollmentFailure.bodySize }
        try slot.unlock(recovery: recovery, wrap: wrap, vault: vault)
    }

    func hasRecoveredKey(_ vault: String) throws -> Bool {
        try vaultSlot(vault).exists()
    }

    private func vaultSlot(_ vault: String) throws -> VaultKeychain {
        guard vault.utf8.count == Int(NANOSYNC_RECOVERY_VAULT_SIZE),
              vault.wholeMatch(of: /[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/)
                != nil else { throw EnrollmentFailure.input }
        guard let bundleID = Bundle.main.bundleIdentifier else { throw EnrollmentFailure.keychain }
        return VaultKeychain(service: bundleID + ".vault-master.v1", account: origin + "/" + vault)
    }
    #endif

    #if NANOSYNC_ONBOARDING_SYNC && DEBUG && targetEnvironment(simulator)
    func startProofEnrollment(home: Int32) async throws -> EnrollmentReceipt {
        var input = try privateRead(home, ".onboarding-password", consume: true)
        defer { wipeBytes(&input) }
        guard (1...1024).contains(input.count), !input.contains(0), !input.contains(10), !input.contains(13),
              let password = String(data: input, encoding: .utf8) else { throw EnrollmentFailure.input }
        return try await start(password: password, deviceName: "iOS onboarding proof")
    }

    func checkProofRecoveryRejection(_ vault: String, pending: Bool) async throws {
        let wrong = Data("aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aaaaa-aajn3-izuq".utf8)
        do {
            try await recoverVault(vault, recovery: wrong)
            throw Refusal.recovery
        } catch EnrollmentFailure.http(401) where pending {
            guard try !hasRecoveredKey(vault) else { throw Refusal.recovery }
        } catch VaultRecoveryFailure.rejected where !pending {
            guard try !hasRecoveredKey(vault) else { throw Refusal.recovery }
        }
    }

    func recoverProofVault(_ vault: String, home: Int32) async throws {
        guard try !hasRecoveredKey(vault) else { throw Refusal.recovery }
        var input = try privateRead(home, ".onboarding-recovery", consume: true)
        defer { wipeBytes(&input) }
        try await recoverVault(vault, recovery: input)
        guard try hasRecoveredKey(vault) else { throw Refusal.recovery }
    }

    func syncProofVault(_ replica: OnboardingReplica) async throws -> UUID {
        guard !busy else { throw EnrollmentFailure.busy }
        busy = true
        defer { busy = false }
        guard origin == replica.origin, let record = try load() else { throw EnrollmentFailure.noRecord }
        let receipt = try await submit(record, expectedID: record.requestID())
        guard receipt.status == .approved else { throw EnrollmentFailure.invalidReply }
        let slot = try vaultSlot(replica.vault)
        try Task.checkCancellation()
        try await Task.detached { [token = record.session] in
            try slot.runProofReplica(replica, device: receipt.deviceID, token: token)
        }.value
        return receipt.deviceID
    }
    #endif

    private enum Endpoint: String {
        case password = "/v1/auth/password"
        case enrollments = "/v1/auth/enrollments"
        #if NANOSYNC_VAULT_RECOVERY
        case recoveryWrap = "/v1/recovery-wrap"
        #endif
    }

    private func send(_ endpoint: Endpoint, body: Data? = nil, token: String? = nil, vault: String? = nil)
        async throws -> (Int, Data) {
        guard (body?.count ?? 0) <= 2048, let url = URL(string: origin + endpoint.rawValue) else {
            throw EnrollmentFailure.input
        }
        #if NANOSYNC_VAULT_RECOVERY
        if endpoint == .recoveryWrap {
            guard body == nil, token != nil, vault != nil else { throw EnrollmentFailure.input }
        }
        #endif
        try Task.checkCancellation()
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpMethod = body == nil ? "GET" : "POST"
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        if let vault { request.setValue(vault, forHTTPHeaderField: "X-Nanosync-Vault-Id") }
        request.httpShouldHandleCookies = false
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token, endpoint != .password {
            request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
        }

        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.allowsCellularAccess = allowsCellularAccess
        config.timeoutIntervalForResource = 10
        if url.scheme == "http" {
            config.connectionProxyDictionary = [
                kCFNetworkProxiesHTTPEnable as String: 0,
                kCFNetworkProxiesProxyAutoConfigEnable as String: 0,
            ]
        }
        let session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        do {
            let (bytes, response) = try await session.bytes(for: request)
            defer { bytes.task.cancel() }
            guard let http = response as? HTTPURLResponse, http.url == url, !(300..<400).contains(http.statusCode) else {
                throw EnrollmentFailure.redirect
            }
            let status = http.statusCode
            guard status == 200 || (endpoint == .enrollments && status == 202) else {
                throw EnrollmentFailure.http(status)
            }
            guard http.mimeType?.lowercased() == "application/json" else { throw EnrollmentFailure.invalidReply }
            let encoding = http.value(forHTTPHeaderField: "Content-Encoding")?.lowercased() ?? "identity"
            let data = try await Self.collect(bytes, length: http.expectedContentLength)
            if encoding == "identity", http.expectedContentLength >= 0, data.count != http.expectedContentLength {
                throw EnrollmentFailure.network
            }
            return (status, data)
        } catch let failure as EnrollmentFailure {
            throw failure
        } catch {
            try Task.checkCancellation()
            throw EnrollmentFailure.network
        }
    }

    private nonisolated static func collect(_ bytes: URLSession.AsyncBytes, length: Int64) async throws -> Data {
        guard length <= replyLimit else { throw EnrollmentFailure.bodySize }
        var data = Data()
        for try await byte in bytes {
            guard data.count < replyLimit else { throw EnrollmentFailure.bodySize }
            data.append(byte)
        }
        return data
    }

    private static func scopedOrigin(_ raw: String, _ port: UInt16?) throws -> String {
        #if DEBUG && targetEnvironment(simulator)
        if let port, port != 0 {
            let exact = "http://127.0.0.1:\(port)"
            if raw == exact { return exact }
        }
        #endif
        guard raw.utf8.count <= 512, raw.utf8.allSatisfy({ (33...126).contains($0) }),
              var parts = URLComponents(string: raw, encodingInvalidCharacters: false),
              parts.scheme?.lowercased() == "https", let host = parts.percentEncodedHost?.lowercased(),
              host.wholeMatch(of: /[a-z0-9.-]+|\[[0-9a-f:.]+\]/) != nil,
              parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
              ["", "/"].contains(parts.percentEncodedPath), (1...65535).contains(parts.port ?? 443) else {
            throw EnrollmentFailure.origin
        }
        let authority = host + (parts.port.map { ":\($0)" } ?? "")
        guard raw.lowercased() == "https://" + authority + parts.percentEncodedPath else {
            throw EnrollmentFailure.origin
        }
        parts.scheme = "https"
        parts.percentEncodedHost = host
        parts.path = ""
        if parts.port == 443 { parts.port = nil }
        guard let origin = parts.url?.absoluteString else { throw EnrollmentFailure.origin }
        return origin
    }

    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: keychainService,
         kSecAttrAccount as String: origin,
         kSecAttrSynchronizable as String: false]
    }

    private func save(_ record: Record) throws {
        var item = query
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        item[kSecValueData as String] = try Self.encode(record)
        let status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem { throw EnrollmentFailure.alreadyRecorded }
        guard status == errSecSuccess else { throw EnrollmentFailure.keychain }
    }

    private func load() throws -> Record? {
        var read = query
        read[kSecReturnData as String] = true
        read[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(read as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data, data.count <= 4096 else {
            throw EnrollmentFailure.keychain
        }
        let record = try Self.decode(Record.self, data, failure: .keychain)
        guard record.origin == origin, Self.validToken(record.session) else { throw EnrollmentFailure.keychain }
        return record
    }

    private static func encode(_ value: some Encodable) throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        do { return try encoder.encode(value) } catch { throw EnrollmentFailure.input }
    }

    private static func decode<T: Decodable>(_ type: T.Type, _ data: Data, failure: EnrollmentFailure) throws -> T {
        do { return try JSONDecoder().decode(type, from: data) } catch { throw failure }
    }

    private static func validName(_ name: String) -> Bool {
        (1...128).contains(name.utf8.count) && name.rangeOfCharacter(from: .controlCharacters) == nil
    }

    private static func validToken(_ text: String) -> Bool {
        guard text.utf8.count == 43,
              let bytes = Data(base64Encoded: text.replacingOccurrences(of: "-", with: "+")
                  .replacingOccurrences(of: "_", with: "/") + "=") else { return false }
        return bytes.count == 32 && base64URL(bytes) == text
    }

    private static func base64URL(_ bytes: Data) -> String {
        bytes.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    private struct PasswordRequest: Encodable {
        let protocolVersion = 1
        let password: String
    }
    private struct PasswordReply: Decodable {
        let protocolVersion: Int
        let status: String
        let sessionToken: String
        let expiresAtMs: UInt64
    }
    private struct EnrollmentRequest: Codable {
        var protocolVersion = 1
        var platform = "ios"
        var clientVersion = "1"
        let deviceId: String
        let displayName: String
        let fingerprint: String
    }
    private struct EnrollmentReply: Decodable {
        let protocolVersion: Int
        let deviceId: String
        let status: EnrollmentReceipt.Status
    }
    private struct Record: Codable {
        let origin: String
        let session: String
        let body: Data

        @MainActor
        func requestID() throws -> String {
            guard body.count <= 2048 else { throw EnrollmentFailure.keychain }
            let request = try decode(EnrollmentRequest.self, body, failure: .keychain)
            guard request.protocolVersion == 1, request.platform == "ios", request.clientVersion == "1",
                  UUID(uuidString: request.deviceId)?.uuidString.lowercased() == request.deviceId,
                  validName(request.displayName), validToken(request.fingerprint) else { throw EnrollmentFailure.keychain }
            return request.deviceId
        }
    }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }

    func urlSession(
        _ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
        completionHandler: @escaping @Sendable (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
    ) {
        let isTrust = challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust
        completionHandler(isTrust ? .performDefaultHandling : .cancelAuthenticationChallenge, nil)
    }
}

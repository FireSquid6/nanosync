import CryptoKit
import Foundation

private let invalid: Int32 = -2
private let overLimit: Int32 = -3
private let unexpected: Int32 = -4
private let cancelled: Int32 = -5
private let deadlineExceeded: Int32 = -6
private let networkFailure: Int32 = -7
private let maxBody = 8_388_608  // nanosync_protocol.MAX_JSON_METADATA_BYTES
private let binary = "application/octet-stream"
private let json = "application/json"
private let protocolVersion = "X-Nanosync-Protocol-Version"
private let objectVersion = "X-Nanosync-Object-Format-Version"
private let digestHeader = "X-Nanosync-Ciphertext-Sha256"

// One operation on one native worker thread; it must not suspend or hop threads.
public final class IOSHTTP: @unchecked Sendable {
    private static let scopeKey = "nanosync.ios.http.scope"
    private let base: Endpoint
    fileprivate let loopbackPort: UInt16?
    private let lock = NSLock()
    private var stopped = false
    private var running = false
    private var task: URLSessionDataTask?

    public init?(baseURL: String, developmentLoopbackPort: UInt16? = nil) {
        guard let base = Endpoint(baseURL, loopbackPort: developmentLoopbackPort, canonicalize: true)
        else { return nil }
        self.base = base
        self.loopbackPort = developmentLoopbackPort
    }

    public func run<T>(_ operation: () -> T) -> T? {
        guard !Thread.isMainThread, Self.current == nil, lock.withLock({
            guard !stopped, !running else { return false }
            running = true
            return true
        }) else { return nil }
        Thread.current.threadDictionary[Self.scopeKey] = self
        defer {
            Thread.current.threadDictionary.removeObject(forKey: Self.scopeKey)
            lock.withLock { running = false }
        }
        let outcome = operation()
        return lock.withLock { stopped ? nil : outcome }
    }

    public func cancel() {
        lock.withLock {
            stopped = true
            task?.cancel()
        }
    }

    fileprivate static var current: IOSHTTP? {
        Thread.current.threadDictionary[scopeKey] as? IOSHTTP
    }

    fileprivate func execute(_ request: URLRequest, target: Endpoint, timeout: TimeInterval, deadline: DispatchTime,
                             limit: Int, object: ObjectReply?, publish: (Reply) -> Void) -> Int32 {
        guard base.permits(target) else { return invalid }
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = timeout
        config.timeoutIntervalForResource = timeout
        // shortcut: no cellular access until the app supplies its per-vault policy.
        config.allowsCellularAccess = false
        config.waitsForConnectivity = false
        if target.components.scheme == "http" {
            config.connectionProxyDictionary = [
                "HTTPEnable": 0, "HTTPSEnable": 0, "SOCKSEnable": 0,
                "ProxyAutoConfigEnable": 0, "ProxyAutoDiscoveryEnable": 0,
            ]
        }
        let receiver = Receiver(limit: limit, object: object)
        let session = URLSession(configuration: config, delegate: receiver, delegateQueue: nil)
        defer { session.invalidateAndCancel() }
        let requestTask = session.dataTask(with: request)
        let setup: Int32 = lock.withLock {
            if stopped || task != nil { return cancelled }
            if DispatchTime.now() >= deadline { return deadlineExceeded }
            task = requestTask
            requestTask.resume()
            return 0
        }
        if setup != 0 { return setup }
        defer { lock.withLock { task = nil } }
        let wait = receiver.finished.wait(timeout: deadline)
        return lock.withLock {
            if stopped { return cancelled }
            if wait == .timedOut || DispatchTime.now() >= deadline { return deadlineExceeded }
            if receiver.code != 0 { return receiver.code }
            guard let reply = receiver.reply else { return unexpected }
            publish(reply)
            return 0
        }
    }
}

private struct ObjectReply {
    let headers: [String: String]
    let size: Int

    init(kind: String, checksum: String, size: Int) {
        self.size = size
        self.headers = [
            "Content-Type": binary, protocolVersion: "1", objectVersion: "1",
            "X-Nanosync-Object-Type": kind, digestHeader: checksum,
        ]
    }

    func matches(_ response: HTTPURLResponse) -> Bool {
        let length = response.value(forHTTPHeaderField: "Content-Length")
        return (length == nil || length == String(size)) &&
            headers.allSatisfy { response.value(forHTTPHeaderField: $0.key) == $0.value }
    }
}

private struct Reply {
    let response: HTTPURLResponse
    var body = Data()

    var isJSON: Bool {
        guard let type = response.value(forHTTPHeaderField: "Content-Type")?.lowercased(),
              type.hasPrefix(json) else { return false }
        let suffix = type.dropFirst(json.count).drop(while: { $0 == " " || $0 == "\t" })
        return suffix.isEmpty || suffix.first == ";"
    }
}

// Delegate callbacks are serial. The worker reads state only after completion signals.
private final class Receiver: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    let finished = DispatchSemaphore(value: 0)
    private let limit: Int
    private let object: ObjectReply?
    private(set) var code: Int32 = 0
    private(set) var reply: Reply?

    init(limit: Int, object: ObjectReply?) {
        self.limit = limit
        self.object = object
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didReceive challenge: URLAuthenticationChallenge,
                    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void) {
        let trust = challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust
        // A challenge must not replay the bearer request with other credentials.
        completionHandler(trust ? .performDefaultHandling : .cancelAuthenticationChallenge, nil)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        code = checkHeaders(response)
        if code == 0, let http = response as? HTTPURLResponse { reply = Reply(response: http) }
        completionHandler(code == 0 ? .allow : .cancel)
    }

    private func checkHeaders(_ response: URLResponse) -> Int32 {
        guard let http = response as? HTTPURLResponse, (100...599).contains(http.statusCode) else { return unexpected }
        if http.expectedContentLength > Int64(limit) { return overLimit }
        if let encoding = http.value(forHTTPHeaderField: "Content-Encoding"), encoding.lowercased() != "identity" {
            return unexpected
        }
        if http.statusCode == 200, let object, !object.matches(http) { return unexpected }
        return 0
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard code == 0, let written = reply?.body.count else { return }
        if data.count > limit - written {
            code = overLimit
            dataTask.cancel()
            return
        }
        reply?.body.append(data)
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: (any Error)?) {
        if code == 0 {
            if let error {
                code = (error as? URLError)?.code == .timedOut ? deadlineExceeded : networkFailure
            } else if let object, let reply, reply.response.statusCode == 200, reply.body.count != object.size {
                code = unexpected
            }
        }
        finished.signal()
    }
}

private let cancelKey = "nanosync.ios.http.cancel-fd"
private let peerKey = "nanosync.ios.http.peer-fd"

// shortcut: descriptor signaling is unsupported; refuse any installed descriptor until implemented.
@_cdecl("nanosync_ios_http_cancel_fd")
func setCancelDescriptor(_ fd: Int32) { Thread.current.threadDictionary[cancelKey] = NSNumber(value: fd) }

@_cdecl("nanosync_ios_http_peer_fd")
func setPeerDescriptor(_ fd: Int32) { Thread.current.threadDictionary[peerKey] = NSNumber(value: fd) }

@_cdecl("nanosync_ios_http_valid_base")
func validBase(_ address: UnsafePointer<CChar>) -> Int32 {
    guard let address = String(validatingCString: address) else { return 0 }
    return Endpoint(address, loopbackPort: IOSHTTP.current?.loopbackPort) == nil ? 0 : 1
}

@_cdecl("nanosync_ios_http_canonical_base")
func canonicalBase(_ address: UnsafePointer<CChar>, _ out: UnsafeMutablePointer<UInt8>, _ capacity: Int) -> Int32 {
    guard let address = String(validatingCString: address),
          let endpoint = Endpoint(address, loopbackPort: IOSHTTP.current?.loopbackPort, canonicalize: true)
    else { return -1 }
    let bytes = endpoint.url.absoluteString.utf8
    guard bytes.count <= capacity else { return -1 }
    _ = UnsafeMutableBufferPointer(start: out, count: capacity).initialize(from: bytes)
    return Int32(bytes.count)
}

@_cdecl("nanosync_ios_http_request")
func nativeRequest(_ address: UnsafePointer<CChar>, _ token: UnsafePointer<CChar>, _ vault: UnsafePointer<CChar>,
                   _ timeoutMS: UInt32, _ body: UnsafePointer<UInt8>?, _ length: Int,
                   _ kind: UnsafePointer<CChar>, _ checksum: UnsafePointer<CChar>, _ expectedSize: UInt64,
                   _ idempotency: UnsafePointer<CChar>, _ out: UnsafeMutablePointer<UInt8>, _ capacity: Int,
                   _ metadata: UnsafeMutablePointer<UInt64>) -> Int32 {
    let start = DispatchTime.now()
    let thread = Thread.current
    guard !thread.isMainThread, let scope = IOSHTTP.current,
          (thread.threadDictionary[cancelKey] as? NSNumber)?.int32Value ?? -1 == -1,
          (thread.threadDictionary[peerKey] as? NSNumber)?.int32Value ?? -1 == -1 else { return cancelled }
    guard (1...120_000).contains(timeoutMS), (1...maxBody).contains(capacity), (0...maxBody).contains(length),
          expectedSize <= capacity, length == 0 || body != nil,
          let address = String(validatingCString: address),
          let target = Endpoint(address, loopbackPort: scope.loopbackPort) else { return invalid }
    let key = String(cString: idempotency)
    let hash = String(cString: checksum)
    let objectKind = String(cString: kind)
    let timeout = TimeInterval(timeoutMS) / 1000
    var request = URLRequest(url: target.url, timeoutInterval: timeout)
    request.setValue("identity", forHTTPHeaderField: "Accept-Encoding")
    if token.pointee != 0 { request.setValue("Bearer " + String(cString: token), forHTTPHeaderField: "Authorization") }
    if vault.pointee != 0 { request.setValue(String(cString: vault), forHTTPHeaderField: "X-Nanosync-Vault-Id") }
    if let body, length > 0 {
        request.httpBody = Data(bytes: body, count: length)
        request.httpMethod = key.isEmpty ? "POST" : "PUT"
        request.setValue(key.isEmpty ? json : binary, forHTTPHeaderField: "Content-Type")
    }
    if !key.isEmpty {
        guard let payload = request.httpBody, matchesSHA256(payload, hash) else { return invalid }
        request.setValue(hash, forHTTPHeaderField: digestHeader)
        request.setValue(key, forHTTPHeaderField: "Idempotency-Key")
        request.setValue("1", forHTTPHeaderField: protocolVersion)
        request.setValue("1", forHTTPHeaderField: objectVersion)
    }
    let object = objectKind.isEmpty ? nil : ObjectReply(kind: objectKind, checksum: hash, size: Int(expectedSize))
    return scope.execute(request, target: target, timeout: timeout, deadline: start + .milliseconds(Int(timeoutMS)),
                         limit: capacity, object: object) { reply in
        reply.body.copyBytes(to: out, count: reply.body.count)
        metadata[0] = UInt64(reply.body.count)
        metadata[1] = UInt64(reply.response.statusCode)
        metadata[2] = reply.isJSON ? 1 : 0
    }
}

private func matchesSHA256(_ body: Data, _ checksum: String) -> Bool {
    let expected = Array(checksum.utf8)
    guard expected.count == 64 else { return false }
    let digits = Array("0123456789abcdef".utf8)
    for (index, byte) in SHA256.hash(data: body).enumerated() {
        if expected[2 * index] != digits[Int(byte >> 4)] || expected[2 * index + 1] != digits[Int(byte & 15)] {
            return false
        }
    }
    return true
}

import Foundation
import Network

struct HTTPFailure: LocalizedError {
    let status: Int
    var errorDescription: String? { "HTTP \(status). Check credentials and server approval." }
}

private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(
        _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void
    ) {
        completionHandler(nil)
    }
}

@MainActor
final class Transport {
    let origin: String
    private let cellular: Bool
    private let session: URLSession
    private let limit = 8 * 1024 * 1024

    static func canonical(_ text: String, allowHTTP: Bool) throws -> String {
        guard var parts = URLComponents(string: text.trimmingCharacters(in: .whitespacesAndNewlines)),
            let scheme = parts.scheme?.lowercased(), let host = parts.host?.lowercased(), !host.isEmpty,
            parts.user == nil, parts.password == nil, parts.query == nil, parts.fragment == nil,
            ["", "/"].contains(parts.percentEncodedPath), (1...65535).contains(parts.port ?? 443)
        else {
            throw Failure("Enter a server origin, for example https://sync.example.com")
        }
        guard scheme == "https" || (scheme == "http" && allowHTTP) else {
            throw Failure("HTTPS required. Enable insecure local HTTP only on a trusted network.")
        }
        parts.scheme = scheme
        parts.host = host
        parts.path = ""
        if parts.port == (scheme == "https" ? 443 : 80) { parts.port = nil }
        guard let origin = parts.url?.absoluteString else { throw Failure("Invalid server address") }
        return origin
    }

    init(_ origin: String, cellular: Bool, allowHTTP: Bool) throws {
        self.origin = try Self.canonical(origin, allowHTTP: allowHTTP)
        self.cellular = cellular
        let config = URLSessionConfiguration.ephemeral
        config.allowsCellularAccess = cellular
        config.httpShouldSetCookies = false
        config.urlCredentialStorage = nil
        config.urlCache = nil
        config.timeoutIntervalForResource = 90
        session = URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }
    deinit { session.invalidateAndCancel() }
    func cancel() { session.invalidateAndCancel() }

    private func request(_ path: String, method: String, headers: [String: String], body: Data?) async throws -> (
        HTTPURLResponse, Data
    ) {
        guard path.hasPrefix("/v1/"), !path.contains("\\"), !path.contains("#"),
            let url = URL(string: origin + path), url.standardized.path.hasPrefix("/v1/"),
            ["GET", "POST", "PUT"].contains(method), (body?.count ?? 0) <= limit
        else { throw Failure("Invalid API request") }
        if !cellular {
            let monitor = NWPathMonitor()
            defer { monitor.cancel() }
            let paths = AsyncStream<NWPath> { stream in monitor.pathUpdateHandler = { stream.yield($0) } }
            monitor.start(queue: .global())
            var iterator = paths.makeAsyncIterator()
            guard let route = await iterator.next(), route.status == .satisfied, route.usesInterfaceType(.wifi),
                !route.usesInterfaceType(.cellular)
            else {
                throw Failure("Waiting for Wi-Fi. Use Sync once with cellular to override.")
            }
        }
        try Task.checkCancellation()
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpBody = body
        request.allowsCellularAccess = cellular
        for (name, value) in headers {
            guard
                ["content-type", "content-length", "authorization", "idempotency-key"].contains(name)
                    || name.hasPrefix("x-nanosync-"),
                !value.contains("\r"), !value.contains("\n")
            else { throw Failure("Invalid API header") }
            if name != "content-length" { request.setValue(value, forHTTPHeaderField: name) }
        }
        let (bytes, response) = try await session.bytes(for: request)
        defer { bytes.task.cancel() }
        guard let http = response as? HTTPURLResponse, !(300..<400).contains(http.statusCode), http.url == url else {
            throw Failure("Server redirect refused")
        }
        guard http.expectedContentLength <= limit else { throw Failure("Response too large") }
        let data = try await Self.collect(bytes, limit: limit)
        return (http, data)
    }

    private nonisolated static func collect(_ bytes: URLSession.AsyncBytes, limit: Int) async throws -> Data {
        var data = Data()
        for try await byte in bytes {
            guard data.count < limit else { throw Failure("Response too large") }
            data.append(byte)
        }
        return data
    }

    func api(_ path: String, token: String? = nil, payload: JSON? = nil) async throws -> JSON {
        var headers = ["content-type": "application/json"]
        if let token { headers["authorization"] = "Bearer " + token }
        let (response, data) = try await request(
            path, method: payload == nil ? "GET" : "POST", headers: headers,
            body: try payload.map { try JSONSerialization.data(withJSONObject: $0) })
        guard (200..<300).contains(response.statusCode) else { throw HTTPFailure(status: response.statusCode) }
        guard let result = try JSONSerialization.jsonObject(with: data) as? JSON, result["protocolVersion"] as? Int == 1
        else { throw Failure("Invalid v1 response") }
        return result
    }

    func engineRequest(_ text: String) async throws -> JSON {
        let args = try object(text)
        guard let path = args["path"] as? String, let method = args["method"] as? String,
            let headers = args["headers"] as? [String: String]
        else { throw Failure("Malformed HTTP message") }
        let body = try (args["bodyBase64"] as? String).map { text in
            guard let data = Data(base64Encoded: text) else { throw Failure("Invalid HTTP body") }
            return data
        }
        let (response, data) = try await request(path, method: method, headers: headers, body: body)
        var fields: [String: String] = [:]
        for (name, value) in response.allHeaderFields {
            let key = String(describing: name).lowercased()
            if key.hasPrefix("x-nanosync-") || key == "content-type" || key == "content-length" {
                fields[key] = String(describing: value)
            }
        }
        return ["status": response.statusCode, "headers": fields, "bodyBase64": data.base64EncodedString()]
    }
}

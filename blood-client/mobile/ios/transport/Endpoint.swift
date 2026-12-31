import Foundation

private let pathDelimiters = Set("%/\\;?#".utf8)

struct Endpoint {
    let components: URLComponents
    let url: URL
    let path: String

    init?(_ input: String, loopbackPort: UInt16?, canonicalize: Bool = false) {
        guard !input.isEmpty, input.utf8.count <= 8192,
              input.utf8.allSatisfy({ $0 > 32 && $0 != 127 && $0 != 92 }) else { return nil }
        let address: String
        if canonicalize && !input.contains("://") {
            let local = loopbackPort.map { input == "127.0.0.1:\($0)" } ?? false
            address = (local ? "http://" : "https://") + input
        } else {
            address = input
        }
        guard let separator = address.range(of: "://"),
              var parsed = URLComponents(string: address, encodingInvalidCharacters: false),
              let host = parsed.host, !host.isEmpty, parsed.user == nil, parsed.password == nil,
              parsed.query == nil, parsed.fragment == nil else { return nil }
        let authority = address[separator.upperBound...].prefix { $0 != "/" }
        guard !authority.contains("%"), !authority.hasSuffix(":"),
              parsed.port.map({ (1...65535).contains($0) }) ?? true else { return nil }
        switch address[..<separator.lowerBound] {
        case "https":
            parsed.host = host.lowercased()
            if parsed.port == 443 { parsed.port = nil }
        case "http":
            #if DEBUG && targetEnvironment(simulator)
            guard let loopbackPort, loopbackPort != 0,
                  authority == "127.0.0.1:\(loopbackPort)", host == "127.0.0.1",
                  parsed.port == Int(loopbackPort) else { return nil }
            #else
            return nil
            #endif
        default: return nil
        }
        let rawPath = parsed.percentEncodedPath
        guard rawPath.split(separator: "/").allSatisfy({ segment in
            guard let decoded = segment.removingPercentEncoding else { return false }
            return decoded != "." && decoded != ".." &&
                decoded.utf8.allSatisfy { $0 >= 32 && $0 != 127 && !pathDelimiters.contains($0) }
        }) else { return nil }
        if canonicalize && rawPath.hasSuffix("/") { parsed.percentEncodedPath.removeLast() }
        guard let url = parsed.url, url.absoluteString.utf8.count <= 8192 else { return nil }
        self.components = parsed
        self.url = url
        self.path = parsed.percentEncodedPath
    }

    func permits(_ target: Endpoint) -> Bool {
        target.components.scheme == components.scheme && target.components.host == components.host &&
            target.components.port == components.port && target.path.hasPrefix(path + "/v1/")
    }
}

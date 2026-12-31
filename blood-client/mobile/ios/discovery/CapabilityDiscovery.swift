import Foundation

enum CapabilityDiscoveryError: Error, Equatable {
    case outsideScope, transport, status(Int), bodySize, unsupportedBody, bloodTrap
}

private struct CapabilityReply: Decodable {
    let status: Int
    let body: String
}

// Keep the transport cap in sync with the independent Blood ABI guard.
private let capabilityBodyLimit = 16 * 1024

@MainActor
func discoverCapabilities(at endpoint: String, developmentLoopbackPort: UInt16? = nil) async throws -> UInt64 {
    let url = try scopedCapabilityURL(endpoint, developmentLoopbackPort)
    let services = Services()
    defer { services.close() }
    let envelope: String
    do {
        envelope = try await services.run("http", [
            "url": url,
            "method": "GET",
            "developmentLoopback": "true",
            "limit": String(capabilityBodyLimit),
            "headers": #"{"Accept":"application/json"}"#
        ])
    } catch let error as ServiceError {
        switch error.code {
        case "too_large": throw CapabilityDiscoveryError.bodySize
        case "invalid_utf8": throw CapabilityDiscoveryError.unsupportedBody
        default: throw CapabilityDiscoveryError.transport
        }
    }
    guard let reply = try? JSONDecoder().decode(CapabilityReply.self, from: Data(envelope.utf8)) else {
        throw CapabilityDiscoveryError.unsupportedBody
    }
    guard reply.status == 200 else { throw CapabilityDiscoveryError.status(reply.status) }
    let body = Array(reply.body.utf8)
    guard !body.isEmpty, body.count <= capabilityBodyLimit else { throw CapabilityDiscoveryError.bodySize }
    return try body.withUnsafeBufferPointer { try decodeCapabilityBody($0.baseAddress, count: $0.count) }
}

private func scopedCapabilityURL(_ endpoint: String, _ port: UInt16?) throws -> String {
    #if DEBUG && targetEnvironment(simulator)
    if let port, port != 0 {
        let expected = "http://127.0.0.1:\(port)/v1/capabilities"
        if endpoint.utf8.elementsEqual(expected.utf8) { return expected }
    }
    #endif
    throw CapabilityDiscoveryError.outsideScope
}

func decodeCapabilityBody(_ bytes: UnsafePointer<UInt8>?, count: Int) throws -> UInt64 {
    let objectBytes = nanosync_decode_capabilities(bytes, count)
    guard blood_last_trap_code() == 0 else { throw CapabilityDiscoveryError.bloodTrap }
    guard objectBytes != 0 else { throw CapabilityDiscoveryError.unsupportedBody }
    return objectBytes
}

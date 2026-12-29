import Foundation

#if !DEBUG || !targetEnvironment(simulator)
#error("The private bridge fixture is simulator-only")
#endif

@MainActor
enum BridgeFixture {
    enum Result: String, CaseIterable {
        case pending, approved, recovered, published, error

        var action: String { "fixture:" + rawValue }
    }

    static var harnessEvent: Bool {
        CommandLine.arguments.dropFirst().last == "--fixture-event"
    }

    static func run() async -> Result {
        let args = Array(CommandLine.arguments.dropFirst())
        guard args.count == (harnessEvent ? 4 : 3),
              let rawPhase = UInt8(args[0]), String(rawPhase) == args[0],
              let phase = Phase(rawValue: rawPhase),
              let port = UInt16(args[1]), port > 0, String(port) == args[1],
              let vault = UUID(uuidString: args[2]), vault.uuidString.lowercased() == args[2] else {
            return .error
        }
        let result: Result
        switch phase {
        case .pending: result = .pending
        case .approved: result = .approved
        case .recovered: result = .recovered
        case .published: result = .published
        default: return .error
        }
        do {
            _ = try await Onboarding.runPhase(phase, port: port, vault: vault)
            return result
        } catch {
            return .error
        }
    }
}

#if SIMULATOR_TEST && targetEnvironment(simulator)
    import Foundation

    extension Client {
        func fixture() async {
            let input = URL.libraryDirectory.appending(component: "fixture.json")
            let report = URL.libraryDirectory.appending(component: "result.json")
            do {
                let args = try object(String(contentsOf: input, encoding: .utf8))
                try FileManager.default.removeItem(at: input)
                if let message { throw Failure(message) }
                let action = args["action"] as! String
                if action == "enroll" {
                    try update {
                        $0.cellular = true
                        $0.allowHTTP = args["allowHTTP"] as? Bool == true
                    }
                    try await enroll(args["origin"] as! String, password: args["password"] as! String, name: "Simulator")
                } else if let server = settings.servers.first {
                    switch action {
                    case "approve": try await resume(server)
                    case "connect", "overlap", "second":
                        let list = try await available(server)
                        guard let remote = list.first(where: { $0.id == args["vaultId"] as? String }) else {
                            throw Failure("No vaults returned")
                        }
                        var root: URL? = URL.documentsDirectory.appending(component: "Fixture")
                        if action == "second" { root = nil }
                        _ = try await connect(server, remote, recovery: args["recovery"] as! String, existing: root)
                    case "disconnect": try disconnect(server.id)
                    default:
                        guard let vault = settings.vaults.first else { throw Failure("No connection") }
                        if action == "pause" {
                            change(vault) {
                                $0.paused = true
                                $0.policy = .wifi
                            }
                        }
                        if action == "resume" {
                            try update {
                                $0.vaults[0].paused = false
                                $0.vaults[0].policy = .inherit
                            }
                        }
                        switch action {
                        case "pin": try update { $0.pinnedVaultID = vault.id }
                        case "idle": try await checkIdleScheduling(vault)
                        case "once": await sync(vault.id, once: true, override: true)
                        case "wifi": await sync(vault.id, once: true)
                        case "background":
                            try update { $0.vaults[0].background = true }
                            await syncAll(background: true)
                        default: await syncAll()
                        }
                    }
                }
                if let message { throw Failure(message) }
                try JSONEncoder().encode(settings).write(to: report, options: .atomic)
            } catch {
                try? JSONEncoder().encode(["failure": error.localizedDescription]).write(to: report, options: .atomic)
            }
            exit(0)
        }

        private func checkIdleScheduling(_ vault: Vault) async throws {
            var now = ContinuousClock.now
            idleNow = { now }
            await sync(vault.id)
            guard nextForegroundDelay() == .seconds(10) else { throw Failure("Expected a first head poll") }
            now = now + .seconds(10)
            let previous = settings.vaults.first?.lastSync
            await sync(vault.id, poll: true)
            guard nextForegroundDelay() == .seconds(20), settings.vaults.first?.lastSync == previous else {
                throw Failure("An unchanged head must back off without recording a success")
            }
            // A nested edit does not move the server head. It must still be discovered by the scan deadline.
            let folder = try vault.folder.resolve().appending(component: "idle-check")
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try Data("local edit".utf8).write(to: folder.appending(component: "nested"))
            now = now + .seconds(110)
            await sync(vault.id, poll: true)
        }
    }
#endif

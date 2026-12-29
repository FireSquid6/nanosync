import Darwin
import Foundation
import UIKit

#if !DEBUG || !targetEnvironment(simulator)
#error("The private bridge fixture is simulator-only")
#endif

@MainActor
enum BridgeFixture {
    enum Result: String, CaseIterable {
        case pending, approved, recovered, published, error

        var action: String { "fixture:" + rawValue }
    }

    private enum Mode: String {
        case fixtureEvent = "--fixture-event"
        case fixtureStatusEvent = "--fixture-status-event"
        case native = "--native-input"
        case nativeStatus = "--native-status"
        case nativeDriver = "--secure-input-event"
    }

    private static var mode: Mode? {
        CommandLine.arguments.dropFirst().last.flatMap(Mode.init(rawValue:))
    }

    static var harnessEvent: Bool {
        mode == .fixtureEvent || mode == .fixtureStatusEvent || mode == .nativeDriver
    }

    static var statusOnly: Bool {
        let arguments = CommandLine.arguments.dropFirst()
        return arguments.isEmpty || arguments.elementsEqual(["--status-only"])
    }

    static var statusAfterPublish: Bool {
        mode == .fixtureStatusEvent || mode == .nativeStatus
    }

    static func readStatus() async -> String {
        await Task.detached {
            guard let values = try? Onboarding.readLocalStatus(),
                  values.allSatisfy({ $0 <= UInt64(Int64.max) }) else { return "" }
            return values.map { String($0) }.joined(separator: " ")
        }.value
    }

    static func run() async -> Result {
        let args = Array(CommandLine.arguments.dropFirst())
        guard args.count == (mode == nil ? 3 : 4),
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
            if mode == .native || mode == .nativeStatus || mode == .nativeDriver {
                var submitted: String?
                if phase == .pending || phase == .recovered {
                    let kind: SecureInput.Kind = phase == .pending ? .password : .recovery
                    guard let value = await SecureInput.request(kind, inject: mode == .nativeDriver),
                          UIApplication.shared.applicationState == .active else {
                        return .error
                    }
                    submitted = value
                }
                _ = try await Onboarding.runNativePhase(phase, port: port, vault: vault, submitted: submitted)
            } else {
                _ = try await Onboarding.runPhase(phase, port: port, vault: vault)
            }
            return result
        } catch {
            return .error
        }
    }
}

private final class SecretField: UITextField {
    override func canPerformAction(_ action: Selector, withSender sender: Any?) -> Bool { false }
    override func copy(_ sender: Any?) {}
    override func cut(_ sender: Any?) {}
    override func paste(_ sender: Any?) {}
    override var undoManager: UndoManager? { nil }
}

@MainActor
private final class SecureInput: UIViewController, UITextFieldDelegate {
    enum Kind {
        case password, recovery

        var prompt: String { self == .password ? "Server password" : "Vault recovery key" }

        func accepts(_ text: String) -> Bool {
            let size = text.utf8.count
            switch self {
            case .password:
                return (1...1024).contains(size) && !text.utf8.contains { $0 == 0 || $0 == 10 || $0 == 13 }
            case .recovery:
                return size == Int(NANOSYNC_RECOVERY_DISPLAY_SIZE)
            }
        }
    }

    private let field = SecretField()
    private let submitButton = UIButton(type: .system)
    private let kind: Kind
    private let inject: Bool
    private var interrupted = false
    private var reply: CheckedContinuation<String?, Never>?

    static func request(_ kind: Kind, inject: Bool) async -> String? {
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .filter { $0.activationState == .foregroundActive }.compactMap(\.keyWindow)
        guard windows.count == 1, let host = windows.first?.rootViewController,
              host.viewIfLoaded?.window != nil, host.presentedViewController == nil else { return nil }
        return await withCheckedContinuation { reply in
            let control = SecureInput(kind, inject: inject, reply: reply)
            host.present(control, animated: true)
        }
    }

    private init(_ kind: Kind, inject: Bool, reply: CheckedContinuation<String?, Never>) {
        self.kind = kind
        self.inject = inject
        self.reply = reply
        super.init(nibName: nil, bundle: nil)
        isModalInPresentation = true
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let title = UILabel()
        title.text = kind.prompt
        title.font = .preferredFont(forTextStyle: .headline)
        title.adjustsFontForContentSizeCategory = true

        field.isSecureTextEntry = true
        field.textColor = .clear // Do not expose even UIKit's transient last-character preview.
        field.borderStyle = .roundedRect
        field.accessibilityLabel = kind.prompt
        field.textContentType = UITextContentType(rawValue: "")
        field.autocorrectionType = .no
        field.autocapitalizationType = .none
        field.spellCheckingType = .no
        field.smartQuotesType = .no
        field.smartDashesType = .no
        field.smartInsertDeleteType = .no
        field.returnKeyType = .go
        field.delegate = self
        field.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true

        submitButton.setTitle("Submit", for: .normal)
        submitButton.addTarget(self, action: #selector(submit), for: .touchUpInside)
        let cancelButton = UIButton(type: .system)
        cancelButton.setTitle("Cancel", for: .normal)
        cancelButton.addTarget(self, action: #selector(cancel), for: .touchUpInside)

        let form = UIStackView(arrangedSubviews: [title, field, submitButton, cancelButton])
        form.axis = .vertical
        form.spacing = 16
        form.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(form)
        NSLayoutConstraint.activate([
            form.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 24),
            form.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            form.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(resignActive(_:)),
                                               name: UIApplication.willResignActiveNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard reply != nil else { return }
        _ = field.becomeFirstResponder()
        if inject {
            do {
                try injectIntoField()
                submitButton.sendActions(for: .touchUpInside)
            } catch {
                cancel()
            }
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        clear()
        reply?.resume(returning: nil)
        reply = nil
    }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        submit()
        return false
    }

    @objc private func resignActive(_ notification: Notification) {
        interrupted = true
        cancel()
    }

    @objc private func cancel() { finish(nil) }
    @objc private func submit() { finish(field.text) }

    private func clear() {
        field.text = nil
        field.resignFirstResponder()
    }

    private func finish(_ submitted: String?) {
        guard let reply else { return }
        self.reply = nil
        clear()
        let value = submitted.flatMap { kind.accepts($0) ? $0 : nil }
        dismiss(animated: true) {
            guard !self.interrupted, UIApplication.shared.applicationState == .active,
                  self.field.isSecureTextEntry, self.field.text?.isEmpty != false,
                  !self.field.isFirstResponder, self.presentingViewController == nil,
                  let value else {
                reply.resume(returning: nil)
                return
            }
            if self.inject {
                print("SECURE CONTROL submitted and cleared")
                fflush(nil)
            }
            reply.resume(returning: value)
        }
    }

    private func injectIntoField() throws {
        let raw = NSHomeDirectory()
        let path = raw.hasPrefix("/var/") || raw.hasPrefix("/tmp/") ? "/private" + raw : raw
        let home = try openHome(path)
        defer { close(home) }
        var input = try privateRead(home, ".secure-input-driver", consume: true)
        defer { wipeBytes(&input) }
        guard let text = String(data: input, encoding: .utf8) else { throw Refusal.input }
        field.text = text
    }
}

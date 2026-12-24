import WebKit

struct SyncProgress {
    let text: String
    let downloadFraction: Double?

    init(_ text: String, downloadFraction: Double? = nil) {
        self.text = text
        self.downloadFraction = downloadFraction.flatMap { (0...1).contains($0) ? $0 : nil }
    }
}

@MainActor
final class Engine: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
    private let page = Bundle.main.url(forResource: "engine", withExtension: "html", subdirectory: "Engine")!
    private let transport: Transport
    private let files: VaultFiles?
    private let progress: (SyncProgress) -> Void
    private var view: WKWebView?
    private var context: JSON = [:]
    private var completion: CheckedContinuation<String, Error>?
    #if DEBUG
        private let traceID = UUID().uuidString.prefix(8)

        private func trace(_ message: String) {
            print("[Nanosync sync \(traceID)] \(message)")
        }
    #endif

    init(_ transport: Transport, files: VaultFiles?, progress: @escaping (SyncProgress) -> Void) {
        self.transport = transport
        self.files = files
        self.progress = progress
    }

    func run(_ context: JSON) async throws -> JSON {
        try Task.checkCancellation()
        #if DEBUG
            trace(files == nil ? "Unlock started" : "Sync started")
            defer { trace("Run ended") }
        #endif
        self.context = context
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "native")
        let browser = WKWebView(frame: .zero, configuration: configuration)
        browser.navigationDelegate = self
        browser.uiDelegate = self
        view = browser
        defer {
            configuration.userContentController.removeScriptMessageHandler(forName: "native", contentWorld: .page)
            browser.stopLoading()
            view = nil
            self.context = [:]
        }
        let outcome: Result<String, Error>
        do {
            let value: String = try await withTaskCancellationHandler {
                try await withCheckedThrowingContinuation { continuation in
                    completion = continuation
                    browser.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
                }
            } onCancel: {
                Task { @MainActor in self.stop() }
            }
            outcome = .success(value)
        } catch { outcome = .failure(error) }
        // Drain any coordinated write before releasing the folder or admitting another run.
        await files?.closeRun()
        let result = try object(outcome.get())
        if let error = result["error"] as? String { throw Failure(error) }
        return result
    }

    func stop(_ error: Error = CancellationError()) {
        transport.cancel()
        completion?.resume(throwing: error)
        completion = nil
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.targetFrame?.isMainFrame == true && action.request.url == page ? .allow : .cancel
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stop(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        stop(error)
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        stop(Failure("Sync engine stopped. Retry to resume."))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        webView.callAsyncJavaScript(
            "return await globalThis.syncVault(context)", arguments: ["context": context], in: nil, in: .page
        ) { [weak self] result in
            guard let self, let completion = self.completion else { return }
            self.completion = nil
            do {
                guard let text = try result.get() as? String else { throw Failure("Incomplete engine result") }
                completion.resume(returning: text)
            } catch { completion.resume(throwing: error) }
        }
        context = [:]
    }

    private func trusted(_ frame: WKFrameInfo) -> Bool {
        completion != nil && frame.isMainFrame && frame.request.url == page && frame.webView === view
    }

    func webView(
        _ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
        initiatedByFrame frame: WKFrameInfo
    ) async -> String? {
        guard trusted(frame), let files, let defaultText else { return nil }
        #if DEBUG
            let operation = prompt == "journalRead" ? "journal read" : "journal write"
            trace("Begin \(operation)")
            defer { trace("End \(operation)") }
        #endif
        do { return try await files.journal(prompt, defaultText) } catch {
            stop(error)
            return nil
        }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (
        Any?, String?
    ) {
        guard trusted(message.frameInfo), message.name == "native", let body = message.body as? [String: String],
            let method = body["method"], let json = body["json"]
        else { return (nil, "Untrusted request") }
        #if DEBUG
            let started = ProcessInfo.processInfo.systemUptime
            if method != "progress" { trace("Begin \(method)") }
            defer {
                if method == "listDirectory" || method == "digest" {
                    let elapsed = (ProcessInfo.processInfo.systemUptime - started) * 1_000_000
                    trace("End \(method) \(Int(elapsed)) us")
                } else if method != "progress" {
                    trace("End \(method)")
                }
            }
        #endif
        do {
            switch method {
            case "http":
                let response = try await transport.engineRequest(json)
                #if DEBUG
                    if let status = response["status"] as? Int { trace("HTTP status \(status)") }
                #endif
                #if SIMULATOR_TEST && targetEnvironment(simulator)
                    if ProcessInfo.processInfo.environment["INTERRUPT_AFTER"] == "publish",
                        try object(json)["path"] as? String == "/v1/head/advance"
                    {
                        _exit(0)
                    }
                #endif
                return (response, nil)
            case "progress":
                let event = try object(json)
                #if DEBUG
                    if let phase = event["phase"] as? String { trace("Phase \(phase)") }
                #endif
                if let text = event["progress"] as? String {
                    #if SIMULATOR_TEST && targetEnvironment(simulator)
                        if ProcessInfo.processInfo.environment["INTERRUPT_AFTER"] == "chunk" && text.contains(": 4194304 / ")
                        {
                            _exit(0)
                        }
                    #endif
                    progress(SyncProgress(text, downloadFraction: event["downloadFraction"] as? Double))
                }
                return (true, nil)
            default:
                guard let files else { throw Failure("No vault connected") }
                let text = try await files.perform(method, json)
                #if SIMULATOR_TEST && targetEnvironment(simulator)
                    if ProcessInfo.processInfo.environment["INTERRUPT_AFTER"] == method { _exit(0) }
                #endif
                return (try JSONSerialization.jsonObject(with: Data(text.utf8)), nil)
            }
        } catch { return (nil, error.localizedDescription) }
    }
}

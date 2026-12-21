import SwiftUI
import UIKit
import WebKit

@main
final class ProbeApp: UIResponder, UIApplicationDelegate {}

final class ProbeScene: UIResponder, UIWindowSceneDelegate, WKNavigationDelegate, WKScriptMessageHandler,
    WKScriptMessageHandlerWithReply {
    var window: UIWindow?
    private let status = UILabel()
    private let page = Bundle.main.url(forResource: "engine", withExtension: "html", subdirectory: "ProbeAssets")!
    private let result = URL.applicationSupportDirectory.appending(path: "webkit-probe.json")
    private let frameBytes = 4 * 1024 * 1024 + 96

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        let messages = configuration.userContentController
        messages.add(self, name: "result")
        messages.addScriptMessageHandler(self, contentWorld: .page, name: "chunk")

        let controller = UIViewController()
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = self
        controller.view = view
        status.text = "Running WebKit probe…"
        status.textAlignment = .center
        status.numberOfLines = 0
        status.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(status)
        NSLayoutConstraint.activate([
            status.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            status.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            status.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
        ])
        controller.tabBarItem = UITabBarItem(title: "WebKit", image: UIImage(systemName: "cpu"), tag: 0)
        let deviceChecks = UIHostingController(rootView: DeviceCheckView())
        deviceChecks.tabBarItem = UITabBarItem(title: "Device checks", image: UIImage(systemName: "iphone"), tag: 1)
        let tabs = UITabBarController()
        tabs.viewControllers = [controller, deviceChecks]
        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = tabs
        window.makeKeyAndVisible()
        self.window = window
        view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.targetFrame?.isMainFrame == true && action.request.url == page ? .allow : .cancel
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        finish(ok: false, message: error.localizedDescription)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        finish(ok: false, message: "WebKit content process terminated")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard trusted(message), message.name == "result", let report = message.body as? [String: Any],
              let ok = report["ok"] as? Bool, let text = report["message"] as? String, text.utf8.count <= 1024 else { return }
        finish(ok: ok, message: text)
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard trusted(message), message.name == "chunk", let encoded = message.body as? String,
              encoded.utf8.count == ((frameBytes + 2) / 3) * 4,
              Data(base64Encoded: encoded)?.count == frameBytes else { return (nil, "Invalid probe frame") }
        return (encoded, nil)
    }

    private func trusted(_ message: WKScriptMessage) -> Bool {
        message.frameInfo.isMainFrame && message.frameInfo.request.url == page
    }

    private func finish(ok: Bool, message: String) {
        status.text = message
        do {
            try FileManager.default.createDirectory(at: result.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONSerialization.data(withJSONObject: ["ok": ok, "message": message]).write(to: result, options: .atomic)
        } catch {
            status.text = "\(message)\nCould not write probe result: \(error.localizedDescription)"
        }
    }
}

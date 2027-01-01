// Thin native shell: a full-screen web view pointed at the Firebase-hosted app.
// All features live in the web app, so this only needs reinstalling for big native changes.
import SwiftUI
import WebKit

let appURL = URL(string: "https://reids-brain-app.web.app/")!
extension Notification.Name { static let brainOpenURL = Notification.Name("brain.openURL") }

@main
struct BrainApp: App {
    // Created at launch so iOS can wake Brain in the background when you leave home.
    init() { _ = Locator.shared }
    var body: some Scene {
        WindowGroup {
            BrainWebView()
                .ignoresSafeArea()
                .onOpenURL { url in
                    // brain://open?to=#/tasks (from a widget)
                    guard url.scheme == "brain", let to = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "to" })?.value,
                          to.hasPrefix("#/") else { return }
                    NotificationCenter.default.post(name: .brainOpenURL, object: to)
                }
                .background(Color(red: 0.04, green: 0.06, blue: 0.08))
        }
    }
}

struct BrainWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        let bridge = context.coordinator.bridge
        config.userContentController.addScriptMessageHandler(bridge, contentWorld: .page, name: "brain")
        // Required for service workers (offline + in-app updates) inside a WKWebView.
        config.limitsNavigationsToAppBoundDomains = true
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.04, green: 0.06, blue: 0.08, alpha: 1)
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.allowsBackForwardNavigationGestures = false
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        if #available(iOS 16.4, *) { web.isInspectable = true }
        web.load(URLRequest(url: appURL))
        context.coordinator.web = web
        bridge.web = web
        NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { _ in
            // Let the web app know it came back (it checks for updates on visibility change).
            web.evaluateJavaScript("document.dispatchEvent(new Event('visibilitychange'))")
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    @MainActor final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        weak var web: WKWebView?
        let bridge = Bridge()

        // Open anything outside the app (e.g. links in notes) in Safari.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            // Call, text, FaceTime and email links open the right iPhone app.
            if let url = action.request.url, ["tel", "sms", "facetime", "facetime-audio", "mailto"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url); decisionHandler(.cancel); return
            }
            if let url = action.request.url, let host = url.host, action.targetFrame?.isMainFrame != false,
               host != appURL.host, url.scheme?.hasPrefix("http") == true {
                UIApplication.shared.open(url); decisionHandler(.cancel); return
            }
            decisionHandler(.allow)
        }
        // window.open / target=_blank -> Safari
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { UIApplication.shared.open(url) }
            return nil
        }
        // Offline on very first launch: retry shortly.
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) { webView.load(URLRequest(url: appURL)) }
        }
        // The web process can be killed in the background; reload instead of showing a blank screen.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { webView.reload() }
    }
}

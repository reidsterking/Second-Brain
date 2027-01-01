// Share to Brain: send a link, some text or a photo from any app. It's saved on this iPhone and added to
// your Inbox (or Tasks) the next time Brain opens. Photos aren't uploaded: Brain keeps only the text it reads.
import UIKit
import SwiftUI
import UniformTypeIdentifiers
import Vision

final class ShareViewController: UIViewController {
    private let model = ShareModel()

    override func viewDidLoad() {
        super.viewDidLoad()
        model.finish = { [weak self] in self?.extensionContext?.completeRequest(returningItems: nil) }
        let host = UIHostingController(rootView: ShareView(model: model))
        addChild(host); view.addSubview(host.view)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([host.view.topAnchor.constraint(equalTo: view.topAnchor), host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor),
                                     host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor), host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor)])
        host.didMove(toParent: self)
        Task { await model.load(extensionContext?.inputItems as? [NSExtensionItem] ?? []) }
    }
}

@MainActor @Observable final class ShareModel {
    var text = ""
    var loading = true
    var fromPhoto = false
    var finish: () -> Void = {}

    func load(_ items: [NSExtensionItem]) async {
        var parts: [String] = []
        for item in items {
            if let t = item.attributedContentText?.string.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty { parts.append(t) }
            for p in item.attachments ?? [] {
                if p.hasItemConformingToTypeIdentifier(UTType.url.identifier), let u = try? await p.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL {
                    if !parts.contains(where: { $0.contains(u.absoluteString) }) { parts.append(u.absoluteString) }
                } else if p.hasItemConformingToTypeIdentifier(UTType.plainText.identifier), let t = try? await p.loadItem(forTypeIdentifier: UTType.plainText.identifier) as? String {
                    if !parts.contains(t) { parts.append(t) }
                } else if p.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                    fromPhoto = true
                    if let s = await Self.readText(p) { parts.append(s) }
                }
            }
        }
        text = parts.joined(separator: "\n")
        loading = false
    }

    /// Reads the words in a shared photo on this iPhone. The photo itself isn't kept.
    static func readText(_ p: NSItemProvider) async -> String? {
        guard let obj = try? await p.loadItem(forTypeIdentifier: UTType.image.identifier) else { return nil }
        var cg: CGImage?
        if let u = obj as? URL, let img = UIImage(contentsOfFile: u.path) { cg = img.cgImage }
        else if let d = obj as? Data, let img = UIImage(data: d) { cg = img.cgImage }
        else if let img = obj as? UIImage { cg = img.cgImage }
        guard let cg else { return nil }
        nonisolated(unsafe) let image = cg
        // Text recognition off the main thread so the spinner keeps moving.
        return await Task.detached {
            let req = VNRecognizeTextRequest(); req.recognitionLevel = .accurate; req.usesLanguageCorrection = true
            try? VNImageRequestHandler(cgImage: image).perform([req])
            let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first?.string }
            return lines.isEmpty ? nil : lines.joined(separator: "\n")
        }.value
    }

    func save(as type: String) {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        Store.enqueue(["type": type, "text": t])
        UINotificationFeedbackGenerator().notificationOccurred(.success)
        finish()
    }
}

struct ShareView: View {
    @Bindable var model: ShareModel
    @FocusState private var focused: Bool
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if model.loading { HStack { ProgressView(); Text(model.fromPhoto ? "Reading the photo…" : "Loading…").foregroundStyle(.secondary) } }
                    else { TextEditor(text: $model.text).frame(minHeight: 140).focused($focused) }
                } footer: {
                    Text(model.fromPhoto ? "Brain keeps the words from the photo, not the photo itself. It shows up in Brain next time you open it."
                                         : "It shows up in Brain next time you open it.")
                }
                if !model.loading && model.fromPhoto && model.text.isEmpty {
                    Section { Text("No words found in this photo. Type a note instead.").foregroundStyle(.secondary) }
                }
                Section {
                    Button { model.save(as: "inbox") } label: { Label("Save to Inbox", systemImage: "tray.and.arrow.down") }
                    Button { model.save(as: "task") } label: { Label("Add as a Task", systemImage: "checkmark.circle") }
                }.disabled(model.loading || model.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
            }
            .navigationTitle("Brain")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { model.finish() } } }
        }
    }
}

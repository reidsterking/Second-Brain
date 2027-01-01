// Shared by the app, the widgets and the share extension: files in the App Group container.
import Foundation

enum AppGroup {
    static let id = "group.com.reidking.brain"
    static var dir: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: id) }
    static func url(_ name: String) -> URL? { dir?.appendingPathComponent(name) }
    static func read(_ name: String) -> Data? { url(name).flatMap { try? Data(contentsOf: $0) } }
    static func write(_ name: String, _ data: Data) { if let u = url(name) { try? data.write(to: u, options: .atomic) } }
}

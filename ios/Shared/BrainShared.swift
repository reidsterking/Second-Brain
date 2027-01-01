// Data shared between the app, the widgets and the share extension (all on this iPhone, in the App Group).
// snapshot.json: what the widgets show. The web app writes it through the bridge ("widget.update").
// queue/<id>.json: things done outside the app (widget taps, shares). Brain applies them to your data
// the next time it opens, then deletes each file ("queue.drain" / "queue.ack").
import Foundation

struct Snapshot: Codable {
    var day: String
    var tasks: [TaskItem] = []
    var habits: [HabitItem] = []
    var money: MoneyItem?
    var water: WaterItem?
    struct TaskItem: Codable, Identifiable, Hashable { var id: String; var title: String; var due: String?; var time: String?; var repeating: Bool? }
    struct HabitItem: Codable, Identifiable, Hashable { var id: String; var name: String; var done: Bool; var rest: Bool? }
    struct WaterItem: Codable, Hashable { var oz: Double; var target: Double }
    struct MoneyItem: Codable, Hashable { var safe: Double?; var perDay: Double?; var next: String?; var spent: Double?; var left: Double? }
}

enum DayKey {
    static func of(_ d: Date = Date()) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}

enum Store {
    static func snapshot() -> Snapshot? { AppGroup.read("snapshot.json").flatMap { try? JSONDecoder().decode(Snapshot.self, from: $0) } }
    static func save(_ s: Snapshot) { if let d = try? JSONEncoder().encode(s) { AppGroup.write("snapshot.json", d) } }
    /// Replace the snapshot with the web app's JSON (as sent over the bridge).
    static func saveRaw(_ data: Data) { AppGroup.write("snapshot.json", data) }

    static var queueDir: URL? {
        guard let d = AppGroup.url("queue") else { return nil }
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
    static func newID() -> String { "q" + UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(19).lowercased() }
    /// Add one action to the queue. Each is its own file, so the widget, the share sheet and the app never clash.
    static func enqueue(_ item: [String: Any]) {
        var it = item
        let id = (it["id"] as? String) ?? newID()
        it["id"] = id
        it["at"] = it["at"] ?? Date().timeIntervalSince1970 * 1000
        guard let dir = queueDir, let data = try? JSONSerialization.data(withJSONObject: it) else { return }
        try? data.write(to: dir.appendingPathComponent(id + ".json"), options: .atomic)
    }
    static func queued() -> [[String: Any]] {
        guard let dir = queueDir, let files = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) else { return [] }
        return files.filter { $0.pathExtension == "json" }
            .compactMap { (try? Data(contentsOf: $0)).flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
            .sorted { (($0["at"] as? Double) ?? 0) < (($1["at"] as? Double) ?? 0) }
    }
    static func ack(_ ids: [String]) {
        guard let dir = queueDir else { return }
        for id in ids where id.allSatisfy({ $0.isLetter || $0.isNumber }) { try? FileManager.default.removeItem(at: dir.appendingPathComponent(id + ".json")) }
    }

    // Widget taps: queue the change and show it right away.
    static func completeTask(_ id: String) {
        enqueue(["type": "task.done", "taskId": id, "day": DayKey.of()])
        if var s = snapshot() { s.tasks.removeAll { $0.id == id }; save(s) }
    }
    static func addWater(_ oz: Double) {
        let day = DayKey.of()
        enqueue(["type": "water", "day": day, "oz": oz])
        if var s = snapshot() {
            if s.day != day { s.day = day; for i in s.habits.indices { s.habits[i].done = false }; s.water?.oz = 0 }
            if s.water != nil { s.water!.oz = max(0, s.water!.oz + oz) }
            save(s)
        }
    }
    static func setHabit(_ id: String, done: Bool) {
        let day = DayKey.of()
        enqueue(["type": "habit", "habitId": id, "day": day, "done": done])
        if var s = snapshot() {
            // A new day started since the app last wrote: nothing is done yet today.
            if s.day != day { s.day = day; for i in s.habits.indices { s.habits[i].done = false }; s.water?.oz = 0 }
            if let i = s.habits.firstIndex(where: { $0.id == id }) { s.habits[i].done = done }
            save(s)
        }
    }
}

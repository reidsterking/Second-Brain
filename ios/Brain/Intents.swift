// Siri, Shortcuts and the Action button. Each intent opens Brain and hands the request to the web app,
// which handles it like a message typed into Ask Brain.
import AppIntents
import Foundation

extension Notification.Name { static let brainIntent = Notification.Name("brain.intent") }

@MainActor func queueBrainIntent(_ payload: [String: Any]) {
    UserDefaults.standard.set(payload, forKey: "brain.pendingIntent")
    NotificationCenter.default.post(name: .brainIntent, object: nil)
}

struct AskBrainIntent: AppIntent {
    static let title: LocalizedStringResource = "Ask Brain"
    static let description = IntentDescription("Tell Brain something: add a task, set a reminder, start a habit or ask a question.")
    static let openAppWhenRun = true
    @Parameter(title: "Request", requestValueDialog: "What should Brain do?") var text: String?
    @MainActor func perform() async throws -> some IntentResult {
        queueBrainIntent(["action": "ask", "text": text ?? ""])
        return .result()
    }
}

struct AddTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Add a Task to Brain"
    static let description = IntentDescription("Adds a task. Say a time, like “call mom tomorrow at 5”, to get a reminder.")
    static let openAppWhenRun = true
    @Parameter(title: "Task", requestValueDialog: "What’s the task?") var text: String
    @MainActor func perform() async throws -> some IntentResult {
        queueBrainIntent(["action": "task", "text": text])
        return .result()
    }
}

enum BrainApp_: String, AppEnum {
    case today, tasks, food, habits, workout, money, notes, journal, health, inbox
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Brain App"
    static let caseDisplayRepresentations: [BrainApp_: DisplayRepresentation] = [
        .today: "Today", .tasks: "Tasks", .food: "Food", .habits: "Habits", .workout: "Workout",
        .money: "Money", .notes: "Notes", .journal: "Journal", .health: "Health", .inbox: "Inbox"]
}

struct OpenBrainAppIntent: AppIntent {
    static let title: LocalizedStringResource = "Open a Brain App"
    static let openAppWhenRun = true
    @Parameter(title: "App") var app: BrainApp_
    @MainActor func perform() async throws -> some IntentResult {
        queueBrainIntent(["action": "open", "app": app.rawValue])
        return .result()
    }
}

struct LogFoodPhotoIntent: AppIntent {
    static let title: LocalizedStringResource = "Log Food with the Camera"
    static let description = IntentDescription("Opens Food with the camera ready: a barcode, a nutrition label or your plate.")
    static let openAppWhenRun = true
    @MainActor func perform() async throws -> some IntentResult {
        queueBrainIntent(["action": "foodCamera"])
        return .result()
    }
}

struct BrainShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: AskBrainIntent(), phrases: ["Ask \(.applicationName)", "Tell \(.applicationName)", "Add to \(.applicationName)"],
                    shortTitle: "Ask Brain", systemImageName: "sparkles")
        AppShortcut(intent: AddTaskIntent(), phrases: ["Add a task in \(.applicationName)", "New \(.applicationName) task"],
                    shortTitle: "Add Task", systemImageName: "checkmark.circle")
        AppShortcut(intent: LogFoodPhotoIntent(), phrases: ["Log food in \(.applicationName)", "Scan food with \(.applicationName)"],
                    shortTitle: "Log Food", systemImageName: "camera")
        AppShortcut(intent: OpenBrainAppIntent(), phrases: ["Open \(\.$app) in \(.applicationName)"],
                    shortTitle: "Open App", systemImageName: "square.grid.2x2")
    }
}

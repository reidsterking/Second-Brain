// Home Screen and Lock Screen widgets. They read snapshot.json (written by the app) and queue taps
// for the app to apply next time it opens. Nothing here talks to the internet.
import WidgetKit
import SwiftUI
import AppIntents

// MARK: Timeline: now, and again at midnight so yesterday's checkmarks clear.
struct Entry: TimelineEntry { let date: Date; let snap: Snapshot? }

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, snap: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) {
        completion(Entry(date: .now, snap: Store.snapshot() ?? (context.isPreview ? .sample : nil)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let snap = Store.snapshot()
        let midnight = Calendar.current.startOfDay(for: Date().addingTimeInterval(86400))
        completion(Timeline(entries: [Entry(date: .now, snap: snap), Entry(date: midnight, snap: snap)], policy: .after(midnight.addingTimeInterval(60))))
    }
}

extension Snapshot {
    static let sample = Snapshot(day: DayKey.of(), tasks: [.init(id: "1", title: "Call mom", due: DayKey.of(), time: "5:00 PM"), .init(id: "2", title: "Pay rent", due: DayKey.of())],
                                 habits: [.init(id: "a", name: "Read", done: true), .init(id: "b", name: "Walk", done: false), .init(id: "c", name: "Floss", done: false)],
                                 money: .init(safe: 412, perDay: 45.8, next: DayKey.of(Date().addingTimeInterval(9 * 86400)), spent: 1280, left: 520), water: .init(oz: 24, target: 64))
}

/// What the entry's day actually looks like (the snapshot may be from yesterday).
struct Day {
    let key: String, tasks: [Snapshot.TaskItem], habits: [Snapshot.HabitItem], money: Snapshot.MoneyItem?, water: Snapshot.WaterItem?, empty: Bool
    init(_ e: Entry) {
        key = DayKey.of(e.date)
        guard let s = e.snap else { tasks = []; habits = []; money = nil; water = nil; empty = true; return }
        empty = false
        let k = key
        tasks = s.tasks.filter { ($0.due ?? "9") <= k }
        let stale = s.day != k
        habits = s.habits.map { var h = $0; if stale { h.done = false; h.rest = false }; return h }.filter { $0.rest != true }
        money = s.money
        water = s.water.map { var w = $0; if stale { w.oz = 0 }; return w }
    }
    var habitsDone: Int { habits.filter(\.done).count }
    func overdue(_ t: Snapshot.TaskItem) -> Bool { t.repeating != true && (t.due ?? key) < key }
}

// MARK: Taps (iOS 17 interactive widgets). These run inside the widget, not the app.
struct CompleteTaskIntent: AppIntent {
    static let title: LocalizedStringResource = "Complete Task"
    static let isDiscoverable = false
    @Parameter(title: "Task") var taskId: String
    init() {}
    init(_ id: String) { taskId = id }
    func perform() async throws -> some IntentResult { Store.completeTask(taskId); return .result() }
}
struct ToggleHabitIntent: AppIntent {
    static let title: LocalizedStringResource = "Check Off Habit"
    static let isDiscoverable = false
    @Parameter(title: "Habit") var habitId: String
    @Parameter(title: "Done") var done: Bool
    init() {}
    init(_ id: String, done: Bool) { habitId = id; self.done = done }
    func perform() async throws -> some IntentResult { Store.setHabit(habitId, done: done); return .result() }
}

struct AddWaterIntent: AppIntent {
    static let title: LocalizedStringResource = "Add a Glass of Water"
    static let isDiscoverable = false
    @Parameter(title: "Ounces") var oz: Int
    init() {}
    init(_ oz: Int) { self.oz = oz }
    func perform() async throws -> some IntentResult { Store.addWater(Double(oz)); return .result() }
}

// MARK: Look
let bg = Color(red: 0.07, green: 0.08, blue: 0.10)
let pink = Color(red: 1, green: 0.39, blue: 0.51), blue = Color(red: 0, green: 0.48, blue: 1), green = Color(red: 0.2, green: 0.78, blue: 0.35)
func link(_ hash: String) -> URL { URL(string: "brain://open?to=" + (hash.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""))! }
func money(_ n: Double, cents: Bool = false) -> String { n.formatted(.currency(code: "USD").precision(.fractionLength(cents || abs(n) < 100 ? 2 : 0))) }
func shortDay(_ key: String?) -> String {
    guard let key, let d = DateFormatterCache.day.date(from: key) else { return "" }
    return d.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())
}
enum DateFormatterCache { static let day: DateFormatter = { let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; return f }() }

struct Ring: View {
    let done: Int, total: Int, size: CGFloat, width: CGFloat
    var body: some View {
        ZStack {
            Circle().stroke(pink.opacity(0.25), lineWidth: width)
            Circle().trim(from: 0, to: total == 0 ? 0 : CGFloat(done) / CGFloat(total)).stroke(pink, style: StrokeStyle(lineWidth: width, lineCap: .round)).rotationEffect(.degrees(-90))
            Text("\(done)/\(total)").font(.system(size: size * 0.24, weight: .bold, design: .rounded)).monospacedDigit()
        }.frame(width: size, height: size)
    }
}

struct TaskRow: View {
    let t: Snapshot.TaskItem, overdue: Bool
    var body: some View {
        HStack(spacing: 8) {
            Button(intent: CompleteTaskIntent(t.id)) {
                Image(systemName: "circle").font(.system(size: 17, weight: .regular)).foregroundStyle(blue)
            }.buttonStyle(.plain).accessibilityLabel("Complete \(t.title)")
            VStack(alignment: .leading, spacing: 0) {
                Text(t.title).font(.system(size: 14, weight: .medium)).lineLimit(1)
                if overdue { Text("Overdue").font(.system(size: 11)).foregroundStyle(.red) }
                else if let time = t.time { Text(time).font(.system(size: 11)).foregroundStyle(.secondary) }
            }
            Spacer(minLength: 0)
        }
    }
}

struct HabitChip: View {
    let h: Snapshot.HabitItem
    var body: some View {
        Button(intent: ToggleHabitIntent(h.id, done: !h.done)) {
            HStack(spacing: 5) {
                Image(systemName: h.done ? "checkmark.circle.fill" : "circle").font(.system(size: 14))
                Text(h.name).font(.system(size: 13, weight: .semibold)).lineLimit(1)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 9).frame(maxWidth: .infinity, minHeight: 30)
            .background(h.done ? pink : Color.white.opacity(0.1), in: Capsule())
            .foregroundStyle(h.done ? .white : .primary)
        }.buttonStyle(.plain).accessibilityLabel(h.done ? "\(h.name), done" : "Check off \(h.name)")
    }
}

struct OpenBrain: View {
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "brain.head.profile").font(.title2)
            Text("Open Brain once to fill this in.").font(.caption).multilineTextAlignment(.center).foregroundStyle(.secondary)
        }
    }
}

// MARK: Today widget: tasks with checkboxes and the habit ring
struct TodayView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        let d = Day(e)
        Group {
            if d.empty { OpenBrain() }
            else {
                switch family {
                case .systemSmall: small(d)
                case .systemLarge: large(d)
                case .accessoryCircular: Gauge(value: Double(d.habitsDone), in: 0...Double(max(1, d.habits.count))) { Text("Habits") } currentValueLabel: { Text("\(d.habitsDone)") }.gaugeStyle(.accessoryCircularCapacity)
                case .accessoryRectangular:
                    VStack(alignment: .leading, spacing: 1) {
                        Text(d.tasks.isEmpty ? "All clear" : "\(d.tasks.count) to do").font(.headline)
                        ForEach(d.tasks.prefix(2)) { Text($0.title).font(.caption).lineLimit(1) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                case .accessoryInline: Text(d.tasks.isEmpty ? "Brain: all clear" : "\(d.tasks.count) to do · \(d.tasks[0].title)")
                default: medium(d)
                }
            }
        }
        .widgetURL(link("#/today"))
        .containerBackground(for: .widget) { bg }
    }
    func header(_ d: Day) -> some View {
        Text(d.tasks.isEmpty ? "All clear" : "\(d.tasks.count) to do").font(.system(size: 15, weight: .bold)).foregroundStyle(blue)
    }
    func small(_ d: Day) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            header(d)
            ForEach(d.tasks.prefix(3)) { TaskRow(t: $0, overdue: d.overdue($0)) }
            if d.tasks.isEmpty { Spacer(); HStack { Spacer(); Ring(done: d.habitsDone, total: d.habits.count, size: 64, width: 8); Spacer() } }
            Spacer(minLength: 0)
        }
    }
    func medium(_ d: Day) -> some View {
        HStack(spacing: 14) {
            VStack(spacing: 6) { Ring(done: d.habitsDone, total: d.habits.count, size: 74, width: 9); Text("Habits").font(.caption2.weight(.semibold)).foregroundStyle(.secondary) }
            VStack(alignment: .leading, spacing: 6) {
                header(d)
                if d.tasks.isEmpty { Text("Nothing due today.").font(.subheadline).foregroundStyle(.secondary) }
                ForEach(d.tasks.prefix(3)) { TaskRow(t: $0, overdue: d.overdue($0)) }
                Spacer(minLength: 0)
            }
        }
    }
    func large(_ d: Day) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack { header(d); Spacer(); Text(Date(), format: .dateTime.weekday(.wide).month().day()).font(.caption).foregroundStyle(.secondary) }
            if d.tasks.isEmpty { Text("Nothing due today.").font(.subheadline).foregroundStyle(.secondary) }
            ForEach(d.tasks.prefix(6)) { TaskRow(t: $0, overdue: d.overdue($0)) }
            Spacer(minLength: 0)
            if !d.habits.isEmpty {
                Text("HABITS · \(d.habitsDone) OF \(d.habits.count)").font(.caption2.weight(.semibold)).foregroundStyle(.secondary)
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) { ForEach(d.habits.prefix(6)) { HabitChip(h: $0) } }
            }
        }
    }
}

struct TodayWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "today", provider: Provider()) { TodayView(e: $0) }
            .configurationDisplayName("Today")
            .description("What’s due, with checkboxes, and your habits.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: Habits widget: tap to check off
struct HabitsView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        let d = Day(e)
        Group {
            if d.empty { OpenBrain() }
            else if d.habits.isEmpty { Text("Add a habit in Brain.").font(.caption).foregroundStyle(.secondary) }
            else {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Habits · \(d.habitsDone)/\(d.habits.count)").font(.system(size: 15, weight: .bold)).foregroundStyle(pink)
                    if family == .systemSmall { ForEach(d.habits.prefix(3)) { HabitChip(h: $0) } }
                    else { LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) { ForEach(d.habits.prefix(family == .systemLarge ? 12 : 4)) { HabitChip(h: $0) } } }
                    Spacer(minLength: 0)
                }
            }
        }
        .widgetURL(link("#/habits"))
        .containerBackground(for: .widget) { bg }
    }
}
struct HabitsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "habits", provider: Provider()) { HabitsView(e: $0) }
            .configurationDisplayName("Habits")
            .description("Check off today’s habits without opening Brain.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: Money widget: safe to spend until payday (or what's left of the budget)
struct MoneyView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        let d = Day(e), m = d.money
        Group {
            if d.empty { OpenBrain() }
            else if let m, let safe = m.safe {
                if family == .accessoryRectangular {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Safe to spend").font(.caption)
                        Text(money(safe)).font(.headline).privacySensitive()
                        if let next = m.next { Text("Payday \(shortDay(next))").font(.caption2) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("SAFE TO SPEND").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
                        Text(money(safe)).font(.system(size: 30, weight: .bold, design: .rounded)).foregroundStyle(safe < 0 ? .red : green).minimumScaleFactor(0.5).lineLimit(1).privacySensitive()
                        if let pd = m.perDay, safe > 0 { Text("\(money(pd, cents: true)) a day").font(.system(size: 13, weight: .medium)).privacySensitive() }
                        Spacer(minLength: 0)
                        if let next = m.next { Text("Payday \(shortDay(next))").font(.caption2).foregroundStyle(.secondary) }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
            } else if let m, let spent = m.spent {
                VStack(alignment: .leading, spacing: 4) {
                    Text("SPENT THIS MONTH").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
                    Text(money(spent)).font(.system(size: 28, weight: .bold, design: .rounded)).minimumScaleFactor(0.5).lineLimit(1).privacySensitive()
                    if let left = m.left { Text(left >= 0 ? "\(money(left)) left" : "\(money(-left)) over").font(.caption).foregroundStyle(left >= 0 ? .secondary : Color.red).privacySensitive() }
                    Spacer(minLength: 0)
                    Text("Add your payday in Money").font(.caption2).foregroundStyle(.secondary)
                }.frame(maxWidth: .infinity, alignment: .leading)
            } else { Text("Log spending in Money.").font(.caption).foregroundStyle(.secondary) }
        }
        .widgetURL(link("#/money"))
        .containerBackground(for: .widget) { bg }
    }
}
struct MoneyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "money", provider: Provider()) { MoneyView(e: $0) }
            .configurationDisplayName("Safe to Spend")
            .description("What’s safe to spend until payday.")
            .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

// MARK: Water widget: one tap adds a glass (8 oz)
let waterBlue = Color(red: 0.2, green: 0.67, blue: 0.98)
struct WaterView: View {
    @Environment(\.widgetFamily) var family
    let e: Entry
    var body: some View {
        let d = Day(e), w = d.water ?? .init(oz: 0, target: 64)
        let pct = min(1, w.target > 0 ? w.oz / w.target : 0)
        Group {
            if d.empty { OpenBrain() }
            else if family == .accessoryCircular {
                Gauge(value: pct) { Image(systemName: "drop.fill") } currentValueLabel: { Text("\(Int(w.oz))") }.gaugeStyle(.accessoryCircularCapacity)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    HStack { Text("Water").font(.system(size: 15, weight: .bold)).foregroundStyle(waterBlue); Spacer(); Image(systemName: "drop.fill").foregroundStyle(waterBlue) }
                    HStack(alignment: .firstTextBaseline, spacing: 3) {
                        Text("\(Int(w.oz))").font(.system(size: 30, weight: .bold, design: .rounded)).monospacedDigit()
                        Text("of \(Int(w.target)) oz").font(.system(size: 13)).foregroundStyle(.secondary)
                    }
                    ProgressView(value: pct).tint(waterBlue)
                    Spacer(minLength: 0)
                    Button(intent: AddWaterIntent(8)) {
                        Label(w.oz >= w.target ? "Goal reached · add" : "Add a glass", systemImage: "plus").font(.system(size: 13, weight: .semibold))
                            .frame(maxWidth: .infinity, minHeight: 32).background(waterBlue, in: Capsule()).foregroundStyle(.white)
                    }.buttonStyle(.plain)
                }
            }
        }
        .widgetURL(link("#/food"))
        .containerBackground(for: .widget) { bg }
    }
}
struct WaterWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "water", provider: Provider()) { WaterView(e: $0) }
            .configurationDisplayName("Water")
            .description("Tap to add a glass of water.")
            .supportedFamilies([.systemSmall, .accessoryCircular])
    }
}

@main struct BrainWidgets: WidgetBundle {
    var body: some Widget { TodayWidget(); HabitsWidget(); MoneyWidget(); WaterWidget() }
}

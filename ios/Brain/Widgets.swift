// Kept apart from Bridge.swift: importing WidgetKit there hides PhotosUI's picker types.
import WidgetKit

@MainActor func reloadWidgets() { WidgetCenter.shared.reloadAllTimelines() }

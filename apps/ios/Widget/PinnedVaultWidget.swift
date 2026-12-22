import SwiftUI
import WidgetKit

private struct VaultEntry: TimelineEntry {
    let date = Date()
    let vault: PinnedVault?
}

private struct VaultProvider: TimelineProvider {
    func placeholder(in context: Context) -> VaultEntry {
        VaultEntry(vault: PinnedVault(id: UUID(), name: "Notes", status: "Last sync OK", lastSuccess: Date()))
    }

    func getSnapshot(in context: Context, completion: @escaping (VaultEntry) -> Void) {
        completion(context.isPreview ? placeholder(in: context) : VaultEntry(vault: PinnedVault.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<VaultEntry>) -> Void) {
        completion(Timeline(entries: [VaultEntry(vault: PinnedVault.read())], policy: .never))
    }
}

@main
struct PinnedVaultWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: PinnedVault.kind, provider: VaultProvider()) { entry in
            VStack(alignment: .leading, spacing: 4) {
                Label("Nanosync", systemImage: "arrow.clockwise")
                    .font(.caption.weight(.semibold))
                Spacer(minLength: 2)
                Text(entry.vault?.name ?? "No vault pinned")
                    .font(.headline).lineLimit(1).privacySensitive(entry.vault != nil)
                Text(entry.vault?.status ?? "Pin a vault in Nanosync.")
                    .font(.caption).lineLimit(2).privacySensitive(entry.vault != nil)
                if let last = entry.vault?.lastSuccess {
                    Spacer(minLength: 2)
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Last success")
                        Text(last, format: .dateTime.month(.abbreviated).day().hour().minute())
                            .lineLimit(1).minimumScaleFactor(0.8)
                    }.font(.caption2).foregroundStyle(.secondary).privacySensitive()
                }
            }
            .fontDesign(.monospaced)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .widgetURL(entry.vault?.url)
            .containerBackground(for: .widget) {
                Color(uiColor: UIColor { traits in
                    traits.userInterfaceStyle == .dark
                        ? UIColor(white: 0.16, alpha: 1)
                        : UIColor(red: 0.98, green: 0.94, blue: 0.79, alpha: 1)
                })
            }
        }
        .configurationDisplayName("Pinned vault")
        .description("Last recorded sync status for the vault you pin in Nanosync.")
        .supportedFamilies([.systemSmall])
    }
}

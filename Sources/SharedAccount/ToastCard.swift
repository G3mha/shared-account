import SwiftUI

/// The app's colors for its toasts. Set them once, at the root.
public struct ToastColors {
    var text, secondaryText, card, error, link: Color

    public init(text: Color, secondaryText: Color, card: Color, error: Color, link: Color) {
        (self.text, self.secondaryText, self.card, self.error, self.link) = (text, secondaryText, card, error, link)
    }
}

extension EnvironmentValues {
    @Entry public var toastColors = ToastColors(text: .primary, secondaryText: .secondary, card: .clear, error: .red, link: .accentColor)
}

extension View {
    /// Where the `Toaster`'s toasts float: over a tab's bottom edge, above the tab bar, or under the top one.
    public func toasts(_ edge: VerticalEdge = .bottom) -> some View {
        overlay(alignment: edge.alignment) { ToasterArea(edge: edge) }
    }

    /// Shows a screen's own error in a toast, the way an alert would, but without stopping the screen. With several, the first
    /// one there shows. Closing it clears them, and it closes when the next try clears it.
    public func errorToast(_ errors: Binding<String?>..., edge: VerticalEdge = .bottom) -> some View {
        let error = errors.lazy.compactMap(\.wrappedValue).first
        return overlay(alignment: edge.alignment) {
            ToastArea(toast: error.map { Toast(id: $0, text: $0, isError: true) }, edge: edge) {
                for error in errors { error.wrappedValue = nil }
            }
        }
        .onChange(of: error) { if let error { AccessibilityNotification.Announcement(error).post() } }
    }

    /// Floats a card over the page's bottom edge. A toast can take its place, then it's back.
    public func toastNotice(@ViewBuilder _ notice: @escaping () -> some View) -> some View {
        overlayPreferenceValue(ToastShows.self, alignment: .bottom) { toastShows in
            ZStack { if !toastShows { notice() } }.animation(.snappy, value: toastShows)
        }
    }
}

extension VerticalEdge {
    fileprivate var alignment: Alignment { self == .bottom ? .bottom : .top }
}

/// Whether a toast is up somewhere on the page.
private struct ToastShows: PreferenceKey {
    static let defaultValue = false
    static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

private struct ToasterArea: View {
    let edge: VerticalEdge
    @EnvironmentObject private var toaster: Toaster

    var body: some View { ToastArea(toast: toaster.toast, edge: edge, dismiss: toaster.dismiss) }
}

private struct ToastArea: View {
    let toast: Toast?
    let edge: VerticalEdge
    let dismiss: () -> Void
    @Environment(\.toastColors) private var colors

    var body: some View {
        ZStack {
            if let toast {
                ToastCard(edge: edge, dismiss: dismiss) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        if toast.isError {
                            Image(systemName: "exclamationmark.circle.fill").foregroundStyle(colors.error).accessibilityHidden(true)
                        }
                        Text(toast.text)
                    }
                }
                .id(toast.id)
            }
        }
        .animation(.snappy, value: toast?.id)
        .preference(key: ToastShows.self, value: toast != nil)
    }
}

/// The floating card, with an X. A swipe toward its edge dismisses it too.
struct ToastCard<Content: View>: View {
    let edge: VerticalEdge
    let dismiss: () -> Void
    @ViewBuilder var content: Content
    @Environment(\.toastColors) private var colors
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @GestureState(resetTransaction: Transaction(animation: .snappy)) private var pulled: CGFloat = 0

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            // Very large text can be taller than the screen, and the X has to stay on it.
            ViewThatFits(in: .vertical) {
                words
                ScrollView { words }
            }
            Button(action: dismiss) {
                Image(systemName: "xmark").font(.footnote.weight(.semibold)).foregroundStyle(colors.secondaryText)
                    .frame(minWidth: 20, minHeight: 20)
                    .contentShape(Rectangle().inset(by: -12))
            }
            .buttonStyle(.plain)
            .accessibilityLabel("Dismiss")
        }
        .font(.subheadline)
        .foregroundStyle(colors.text)
        .padding(16)
        // Glass alone lets a dark button through behind the words.
        .background(colors.card.opacity(0.8), in: .rect(cornerRadius: 24))
        .glassEffect(.regular, in: .rect(cornerRadius: 24))
        .frame(maxWidth: 480)
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .offset(y: pulled)
        .gesture(DragGesture()
            .updating($pulled) { drag, pulled, _ in pulled = toEdge(drag.translation.height) }
            .onEnded { if abs(toEdge($0.predictedEndTranslation.height)) > 40 { dismiss() } })
        .transition(reduceMotion ? .opacity : .move(edge: edge == .bottom ? .bottom : .top).combined(with: .opacity))
    }

    private var words: some View {
        content.fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }

    /// Only the way out counts.
    private func toEdge(_ y: CGFloat) -> CGFloat { edge == .bottom ? max(0, y) : min(0, y) }
}

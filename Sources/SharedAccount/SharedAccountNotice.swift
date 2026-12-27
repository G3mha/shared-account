import SwiftUI

/// Says once, on each device, that the two apps share one account. Put it in a `toastNotice`.
public struct SharedAccountNotice: View {
    private let openAccount: () -> Void
    private let openPrivacy: () -> Void
    @AppStorage private var seen: Bool
    @Environment(\.toastColors) private var colors

    /// `seenKey` is where the app remembers that this person closed it.
    public init(seenKey: String, openAccount: @escaping () -> Void, openPrivacy: @escaping () -> Void) {
        self.openAccount = openAccount
        self.openPrivacy = openPrivacy
        _seen = AppStorage(wrappedValue: false, seenKey)
    }

    public var body: some View {
        ZStack {
            if !seen {
                ToastCard(edge: .bottom, dismiss: { seen = true }) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Trophy Rooms and Shiny Radar share one account").fontWeight(.semibold)
                        Text("Your name, picture, bio, handles and ways to sign in are the same in both.")
                            .foregroundStyle(colors.secondaryText)
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: 20) { links }
                            VStack(alignment: .leading, spacing: 20) { links }
                        }
                        .padding(.top, 6)
                    }
                }
            }
        }
        .animation(.snappy, value: seen)
    }

    @ViewBuilder private var links: some View {
        link("Your account", openAccount)
        link("Privacy policy", openPrivacy)
    }

    private func link(_ title: String, _ open: @escaping () -> Void) -> some View {
        Button(title) {
            seen = true
            open()
        }
        .buttonStyle(LinkButtonStyle(color: colors.link))
    }
}

/// Text only, in the color given.
public struct LinkButtonStyle: ButtonStyle {
    private let color: Color
    @Environment(\.isEnabled) private var isEnabled

    public init(color: Color) { self.color = color }

    public func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .fontWeight(.bold)
            .foregroundStyle(color)
            .contentShape(Rectangle().inset(by: -10))
            .opacity(isEnabled ? (configuration.isPressed ? 0.6 : 1) : 0.4)
    }
}

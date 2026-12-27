import Combine
import SwiftUI

/// What just happened, said once over the page.
public struct Toast: Identifiable {
    public let id: String
    public let text: String
    public let isError: Bool

    init(id: String = UUID().uuidString, text: String, isError: Bool) {
        (self.id, self.text, self.isError) = (id, text, isError)
    }
}

/// The toast on screen, one at a time: a new one takes the last one's place.
public final class Toaster: ObservableObject {
    typealias Cancel = () -> Void

    @Published public private(set) var toast: Toast?
    private let after: (Double, @escaping () -> Void) -> Cancel
    private var cancel: Cancel?

    public convenience init() {
        self.init { seconds, run in
            let task = Task {
                try? await Task.sleep(for: .seconds(seconds))
                if !Task.isCancelled { run() }
            }
            return { task.cancel() }
        }
    }

    /// Tests pass their own `after`, to move time themselves.
    init(after: @escaping (Double, @escaping () -> Void) -> Cancel) { self.after = after }

    /// It leaves by itself after the time it takes to read. An error waits to be dismissed, and so does one that `stays`.
    public func show(_ text: String, isError: Bool = false, stays: Bool = false) {
        dismiss()
        toast = Toast(text: text, isError: isError)
        AccessibilityNotification.Announcement(text).post()
        if !isError, !stays { cancel = after(max(4, Double(text.count) / 15)) { [weak self] in self?.dismiss() } }
    }

    /// Shows a page's error, and takes it back once the next try clears it.
    public func follow(_ error: String?) { if let error { show(error, isError: true) } else { dismiss() } }

    public func dismiss() {
        cancel?()
        (cancel, toast) = (nil, nil)
    }
}

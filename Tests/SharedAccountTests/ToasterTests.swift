import Testing
@testable import SharedAccount

struct ToasterTests {
    /// Time that only moves when told to.
    private final class Clock {
        private var now = 0.0, last = 0
        private(set) var due: [Int: (at: Double, run: () -> Void)] = [:]

        func after(_ seconds: Double, _ run: @escaping () -> Void) -> () -> Void {
            last += 1
            let id = last
            due[id] = (now + seconds, run)
            return { self.due[id] = nil }
        }

        func advance(_ seconds: Double) {
            now += seconds
            for (id, timer) in due where timer.at <= now {
                due[id] = nil
                timer.run()
            }
        }
    }

    @Test func confirmationsLeaveAndErrorsStay() {
        let clock = Clock()
        let toaster = Toaster(after: clock.after)

        toaster.show("Profile saved.")
        clock.advance(3)
        #expect(toaster.toast?.text == "Profile saved.")
        clock.advance(1)
        #expect(toaster.toast == nil)

        toaster.show("Couldn’t save.", isError: true)
        clock.advance(600)
        #expect(toaster.toast?.isError == true)
        toaster.dismiss()
        #expect(toaster.toast == nil)
    }

    /// The one it replaced must not take the new one away with it.
    @Test func aNewToastGetsItsOwnTime() {
        let clock = Clock()
        let toaster = Toaster(after: clock.after)
        toaster.show("Link copied.")
        clock.advance(3)
        toaster.show("Picture saved.")
        clock.advance(3)
        #expect(toaster.toast?.text == "Picture saved.")
        clock.advance(1)
        #expect(toaster.toast == nil && clock.due.isEmpty)
    }

    @Test func theNextTryTakesAnErrorBack() {
        let toaster = Toaster(after: Clock().after)
        toaster.follow("Couldn’t save.")
        #expect(toaster.toast?.text == "Couldn’t save.")
        toaster.follow(nil)
        #expect(toaster.toast == nil)
    }
}

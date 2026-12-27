// swift-tools-version: 6.2
import PackageDescription

// The iPhone apps' half of this repo. macOS is here so `swift test` runs without a simulator.
let package = Package(
    name: "shared-account",
    platforms: [.iOS(.v26), .macOS(.v26)],
    products: [.library(name: "SharedAccount", targets: ["SharedAccount"])],
    targets: [
        .target(name: "SharedAccount", swiftSettings: [.defaultIsolation(MainActor.self)]),
        .testTarget(name: "SharedAccountTests", dependencies: ["SharedAccount"], swiftSettings: [.defaultIsolation(MainActor.self)]),
    ]
)

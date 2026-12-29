// swift-tools-version:5.10
// Copyright (c) 2026 Imagery Business Systems, LLC. SPDX-License-Identifier: MIT
import PackageDescription

let package = Package(
    name: "northwind-swift",
    platforms: [.macOS(.v13)],
    dependencies: [
        .package(url: "https://github.com/vapor/vapor.git", from: "4.99.3"),
        .package(url: "https://github.com/vapor/sqlite-nio.git", from: "1.9.0"),
    ],
    targets: [
        .executableTarget(
            name: "App",
            dependencies: [
                .product(name: "Vapor", package: "vapor"),
                .product(name: "SQLiteNIO", package: "sqlite-nio"),
            ]
        ),
    ]
)

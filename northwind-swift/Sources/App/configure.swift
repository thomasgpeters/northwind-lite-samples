// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
import Foundation
import Vapor

/// A mistake of the person is a 400 with a sentence, as in every language version of this sample.
struct NotAllowedMiddleware: AsyncMiddleware {
    func respond(to request: Request, chainingTo next: AsyncResponder) async throws -> Response {
        do { return try await next.respond(to: request) }
        catch let error as NotAllowed {
            let response = Response(status: .badRequest)
            try response.content.encode(["error": error.message], as: .json)
            return response
        }
    }
}

func configure(_ app: Application) async throws {
    // Lite's conventions: the database is in DATA_DIR (/data in a container), and the program listens on PORT (serve --port)
    let folder = Environment.get("DATA_DIR") ?? (FileManager.default.fileExists(atPath: "/data") ? "/data" : "data")
    try FileManager.default.createDirectory(atPath: folder, withIntermediateDirectories: true)
    let db = Database(path: folder + "/northwind.db", pool: app.threadPool, loop: app.eventLoopGroup)
    try await Northwind.open(app, db)

    app.middleware.use(NotAllowedMiddleware())
    app.middleware.use(FileMiddleware(publicDirectory: app.directory.publicDirectory, defaultFile: "index.html"))
    try routes(app, db)
}

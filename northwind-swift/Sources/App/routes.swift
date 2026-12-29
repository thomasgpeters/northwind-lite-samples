// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
import Foundation
import Vapor

/// An answer in JSON, the same shape in every language version of this sample.
func answer<T: Encodable>(_ value: T, status: HTTPStatus = .ok) throws -> Response {
    var headers = HTTPHeaders()
    headers.contentType = .json
    return Response(status: status, headers: headers, body: .init(data: try JSONEncoder().encode(value)))
}

func routes(_ app: Application, _ db: Database) throws {
    app.get("health") { _ in try answer(["status": "ok"]) }

    let api = app.grouped("api")
    api.get("summary") { _ in try answer(try await db.with { try await OrderDesk.summary($0) }) }
    api.get("customers") { _ in try answer(try await db.with { try await OrderDesk.customers($0) }) }
    api.get("products") { _ in try answer(try await db.with { try await OrderDesk.products($0) }) }

    api.get("orders") { req in
        let search = (req.query[String.self, at: "search"] ?? "").trimmingCharacters(in: .whitespaces)
        let status = (req.query[String.self, at: "status"] ?? "").trimmingCharacters(in: .whitespaces)
        let page = max(1, Int(Double(req.query[String.self, at: "page"] ?? "1") ?? 1))
        return try answer(try await db.with { try await OrderDesk.orders($0, search: search, status: status, page: page) })
    }
    api.get("orders", ":id") { req in
        let id = req.parameters.get("id", as: Int.self) ?? 0
        return try answer(try await db.with { try await OrderDesk.order($0, id) })
    }
    api.post("orders") { req in
        let body = try req.content.decode(NewOrder.self)
        return try answer(try await db.with { try await OrderDesk.create($0, body) }, status: .created)
    }
    api.post("orders", ":id", "ship") { req in
        let id = req.parameters.get("id", as: Int.self) ?? 0
        return try answer(try await db.with { c -> JRow in
            try await OrderDesk.ship(c, id)
            return try await OrderDesk.order(c, id)
        })
    }

    api.get("purchase-orders") { _ in try answer(try await db.with { try await OrderDesk.purchaseOrders($0) }) }
    api.post("purchase-orders", ":id", "receive") { req in
        let id = req.parameters.get("id", as: Int.self) ?? 0
        return try answer(try await db.with { try await OrderDesk.receive($0, id) })
    }
}

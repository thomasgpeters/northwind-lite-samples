// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
import Foundation
import NIOCore
import NIOPosix
import SQLiteNIO
import Vapor

/// A value of a column, as JSON.
enum J: Encodable {
    case int(Int), real(Double), text(String), null, rows([[String: J]])

    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .int(let v): try c.encode(v)
        case .real(let v): try c.encode(v)
        case .text(let v): try c.encode(v)
        case .null: try c.encodeNil()
        case .rows(let v): try c.encode(v)
        }
    }
}

typealias JRow = [String: J]

/// A mistake of the person, with a sentence for them.
struct NotAllowed: Error { let message: String; init(_ message: String) { self.message = message } }

/// One connection to the SQLite file, for one request. The rules of the stock are triggers in the database (Resources/northwind).
struct Conn {
    let raw: SQLiteConnection

    func rows(_ sql: String, _ binds: [SQLiteData] = []) async throws -> [JRow] {
        try await raw.query(sql, binds).map { row in
            var out: JRow = [:]
            for column in row.columns {
                switch column.data {
                case .integer(let v): out[column.name] = .int(v)
                case .float(let v): out[column.name] = .real(v)
                case .text(let v): out[column.name] = .text(v)
                case .blob, .null: out[column.name] = .null
                }
            }
            return out
        }
    }

    func exec(_ sql: String, _ binds: [SQLiteData] = []) async throws { _ = try await raw.query(sql, binds) }

    /// The first column of the first row, as a number.
    func number(_ sql: String, _ binds: [SQLiteData] = []) async throws -> Int {
        guard let row = try await raw.query(sql, binds).first, let data = row.columns.first?.data else { return 0 }
        switch data {
        case .integer(let v): return v
        case .float(let v): return Int(v)
        default: return 0
        }
    }

    /// A script of statements. A trigger ends with a line "END;", every other statement with a line that ends with ";".
    func script(_ text: String) async throws {
        var statement = ""
        for line in text.split(separator: "\n", omittingEmptySubsequences: false) {
            let trimmed = line.trimmingCharacters(in: .whitespaces)
            if statement.isEmpty && (trimmed.isEmpty || trimmed.hasPrefix("--")) { continue }
            statement += line + "\n"
            let isTrigger = statement.trimmingCharacters(in: .whitespacesAndNewlines).uppercased().hasPrefix("CREATE TRIGGER")
            if isTrigger ? trimmed == "END;" : trimmed.hasSuffix(";") {
                try await exec(statement)
                statement = ""
            }
        }
    }
}

struct Database {
    let path: String
    let pool: NIOThreadPool
    let loop: EventLoopGroup

    func open() async throws -> Conn {
        let raw = try await SQLiteConnection.open(storage: .file(path: path), threadPool: pool, on: loop.next()).get()
        let conn = Conn(raw: raw)
        try await conn.exec("PRAGMA foreign_keys = ON")
        try await conn.exec("PRAGMA busy_timeout = 5000")
        return conn
    }

    /// Opens a connection for `body`, and closes it.
    func with<T>(_ body: (Conn) async throws -> T) async throws -> T {
        let conn = try await open()
        do {
            let result = try await body(conn)
            try await conn.raw.close().get()
            return result
        } catch {
            try? await conn.raw.close().get()
            throw error
        }
    }
}

// ── The first start: the schema, the data, the purchasing rules ──────────────
private enum Value: Decodable {
    case int(Int), real(Double), text(String), null
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Int.self) { self = .int(v) }
        else if let v = try? c.decode(Double.self) { self = .real(v) }
        else { self = .text(try c.decode(String.self)) }
    }
    var data: SQLiteData {
        switch self {
        case .int(let v): return .integer(v)
        case .real(let v): return .float(v)
        case .text(let v): return .text(v)
        case .null: return .null
        }
    }
}
private struct Table: Decodable { let columns: [String]; let rows: [[Value]] }

enum Northwind {
    /// Parents first, because of the references between the tables.
    static let tables = ["categories", "suppliers", "shippers", "employees", "customers", "products", "orders", "orderdetails"]

    static func file(_ app: Application, _ name: String) throws -> String {
        try String(contentsOfFile: app.directory.resourcesDirectory + "northwind/" + name, encoding: .utf8)
    }

    /// Purchase orders and their rules: a new database gets them with the data, one of version 1 once.
    static func addPurchasing(_ app: Application, _ conn: Conn) async throws {
        try await conn.script(file(app, "purchasing.sql"))
        try await conn.script(file(app, "after_load.sql"))
    }

    static func open(_ app: Application, _ db: Database) async throws {
        try await db.with { conn in
            _ = try await conn.rows("PRAGMA journal_mode = WAL")
            let version = try await conn.number("PRAGMA user_version")
            if version == 0 {
                try await fill(app, conn)
            } else if version == 1 {
                try await addPurchasing(app, conn)
                try await conn.exec("PRAGMA user_version = 2")
            }
        }
    }

    /// The Northwind orders end on 6 May 1998. They are moved so that they end today, and the desk looks at work.
    static func fill(_ app: Application, _ conn: Conn) async throws {
        let data = try file(app, "northwind.json").data(using: .utf8)!
        let tables = try JSONDecoder().decode([String: Table].self, from: data)
        let orders = tables["orders"]!
        let at = orders.columns.firstIndex(of: "orderdate")!
        let last = orders.rows.compactMap { row -> String? in if case .text(let s) = row[at] { return s } else { return nil } }.max()!
        let format = DateFormatter()
        format.dateFormat = "yyyy-MM-dd"
        format.timeZone = TimeZone(identifier: "UTC")
        let days = Int((format.date(from: format.string(from: Date()))!.timeIntervalSince(format.date(from: last)!)) / 86_400)

        try await conn.script(file(app, "schema.sql"))
        try await conn.exec("BEGIN")
        do {
            for name in self.tables {
                let table = tables[name]!
                let marks = table.columns.map { $0.hasSuffix("date") ? "date(?, '\(days) days')" : "?" }.joined(separator: ", ")
                let insert = "INSERT INTO \(name) (\(table.columns.joined(separator: ", "))) VALUES (\(marks))"
                for row in table.rows { try await conn.exec(insert, row.map(\.data)) }
            }
            try await addPurchasing(app, conn)
            try await conn.exec("PRAGMA user_version = 2")
            try await conn.exec("COMMIT")
        } catch {
            try? await conn.exec("ROLLBACK")
            throw error
        }
    }
}

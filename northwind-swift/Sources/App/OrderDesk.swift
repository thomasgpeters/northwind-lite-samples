// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
import Foundation
import SQLiteNIO

/// What the order desk can do. The rules of the stock (the automatic refill, receiving once) are in the database:
/// Resources/northwind/purchasing.sql, the same file in every language version of this sample.
enum OrderDesk {
    static let total = "SUM(d.unitprice * d.quantity * (1 - d.discount))"
    static let status = """
        CASE WHEN o.shippeddate IS NOT NULL THEN 'Shipped' WHEN o.requireddate < date('now') THEN 'Late' ELSE 'Open' END
        """
    static let page = 12

    static func summary(_ c: Conn) async throws -> [String: AnyEncodable] {
        let months = try await c.rows("""
            WITH RECURSIVE m(day, n) AS (SELECT date('now', 'start of month', '-11 months'), 1
                                         UNION ALL SELECT date(day, '+1 month'), n + 1 FROM m WHERE n < 12)
            SELECT strftime('%Y-%m', m.day) AS month, coalesce(\(total), 0) AS sales
              FROM m LEFT JOIN orders o ON strftime('%Y-%m', o.orderdate) = strftime('%Y-%m', m.day)
                     LEFT JOIN orderdetails d ON d.orderid = o.orderid
             GROUP BY month ORDER BY month
            """)
        let best = try await c.rows("""
            SELECT p.productname AS name, \(total) AS sales
              FROM orderdetails d JOIN orders o USING (orderid) JOIN products p USING (productid)
             WHERE o.orderdate > date('now', '-1 year')
             GROUP BY p.productid ORDER BY sales DESC LIMIT 6
            """)
        let sales30 = try await c.rows("""
            SELECT coalesce(\(total), 0) AS v FROM orders o JOIN orderdetails d USING (orderid)
             WHERE o.orderdate > date('now', '-30 days')
            """).first?["v"] ?? .int(0)
        return [
            "openOrders": .init(try await c.number("SELECT count(*) FROM orders WHERE shippeddate IS NULL")),
            "customers": .init(try await c.number("SELECT count(*) FROM customers")),
            "sales30": .init(sales30),
            "openPurchaseOrders": .init(try await c.number("SELECT count(*) FROM purchaseorders WHERE receiveddate IS NULL")),
            "toReorder": .init(try await c.number("SELECT count(*) FROM products WHERE NOT discontinued AND unitsinstock + unitsonorder <= reorderlevel")),
            "months": .init(months),
            "best": .init(best),
        ]
    }

    static func orders(_ c: Conn, search: String, status wanted: String, page number: Int) async throws -> [String: AnyEncodable] {
        // ?1 the order number, ?2 the text to look for, ?3 the status
        let filter = "(o.orderid = ?1 OR c.companyname LIKE ?2 OR c.country LIKE ?2) AND (?3 = '' OR \(status) = ?3)"
        let binds: [SQLiteData] = [.integer(Int(search) ?? 0), .text("%\(search)%"), .text(wanted)]
        let count = try await c.number("SELECT count(*) FROM orders o JOIN customers c USING (customerid) WHERE \(filter)", binds)
        let found = try await c.rows("""
            SELECT o.orderid, c.companyname, c.country, o.orderdate, o.requireddate, o.shippeddate, \(status) AS status,
                   (SELECT \(total) FROM orderdetails d WHERE d.orderid = o.orderid) AS total
              FROM orders o JOIN customers c USING (customerid)
             WHERE \(filter) ORDER BY o.orderdate DESC, o.orderid DESC LIMIT \(page) OFFSET \((number - 1) * page)
            """, binds)
        return ["rows": .init(found), "page": .init(number), "pages": .init(max(1, (count + page - 1) / page)), "count": .init(count)]
    }

    /// An order, with its lines.
    static func order(_ c: Conn, _ id: Int) async throws -> JRow {
        guard var found = try await c.rows("""
            SELECT o.*, c.companyname, c.contactname, c.phone, \(status) AS status, e.firstname || ' ' || e.lastname AS employee
              FROM orders o JOIN customers c USING (customerid) LEFT JOIN employees e USING (employeeid)
             WHERE o.orderid = ?
            """, [.integer(id)]).first else { throw NotAllowed("There is no such order.") }
        found["lines"] = .rows(try await c.rows("""
            SELECT p.productname, d.unitprice, d.quantity, d.discount, d.unitprice * d.quantity * (1 - d.discount) AS amount
              FROM orderdetails d JOIN products p USING (productid) WHERE d.orderid = ? ORDER BY p.productname
            """, [.integer(id)]))
        return found
    }

    /// The price comes from the product, and the stock goes down with the order. Both or nothing.
    static func create(_ c: Conn, _ body: NewOrder) async throws -> [String: Int] {
        let customerId = body.customerId ?? ""
        guard let customer = try await c.rows("SELECT city, country FROM customers WHERE customerid = ?", [.text(customerId)]).first
        else { throw NotAllowed("Choose a customer.") }
        let lines = body.lines ?? []
        if lines.isEmpty { throw NotAllowed("Add at least one product.") }

        try await c.exec("BEGIN")
        do {
            // The refill is a rule of the database (purchasing.sql): count the purchase orders that the order caused
            let before = try await c.number("SELECT coalesce(max(poid), 0) FROM purchaseorders")
            func text(_ v: J?) -> SQLiteData { if case .text(let s)? = v { return .text(s) } else { return .null } }
            try await c.exec("""
                INSERT INTO orders (customerid, employeeid, orderdate, requireddate, shipvia, freight, shipcity, shipcountry)
                VALUES (?, 1, date('now'), date('now', '+28 days'), 1, 0, ?, ?)
                """, [.text(customerId), text(customer["city"]), text(customer["country"])])
            let orderid = try await c.number("SELECT last_insert_rowid()")
            for line in lines {
                guard let product = try await c.rows("SELECT * FROM products WHERE productid = ?", [.integer(Int(line.productId))]).first
                else { throw NotAllowed("Choose a product on every line.") }
                guard case .text(let name)? = product["productname"], case .int(let stock)? = product["unitsinstock"] else { continue }
                let quantity = line.quantity
                if quantity < 1 || quantity != quantity.rounded() { throw NotAllowed("Enter a whole number of \(name).") }
                if case .int(1)? = product["discontinued"] { throw NotAllowed("\(name) is no longer sold.") }
                if Int(quantity) > stock { throw NotAllowed("Only \(stock) of \(name) in stock.") }
                let productid = Int(line.productId)
                if try await c.number("SELECT count(*) FROM orderdetails WHERE orderid = ? AND productid = ?", [.integer(orderid), .integer(productid)]) > 0 {
                    throw NotAllowed("\(name) is on the order twice.")
                }
                var price = 0.0
                switch product["unitprice"] { case .real(let v)?: price = v; case .int(let v)?: price = Double(v); default: break }
                try await c.exec("INSERT INTO orderdetails VALUES (?, ?, ?, ?, 0)", [.integer(orderid), .integer(productid), .float(price), .integer(Int(quantity))])
                try await c.exec("UPDATE products SET unitsinstock = unitsinstock - ? WHERE productid = ?", [.integer(Int(quantity)), .integer(productid)])
            }
            let refills = try await c.number("SELECT count(*) FROM purchaseorders WHERE poid > ?", [.integer(before)])
            try await c.exec("COMMIT")
            return ["orderid": orderid, "refills": refills]
        } catch {
            try? await c.exec("ROLLBACK")
            throw error
        }
    }

    static func ship(_ c: Conn, _ id: Int) async throws {
        let before = try await c.number("SELECT count(*) FROM orders WHERE orderid = ? AND shippeddate IS NULL", [.integer(id)])
        if before == 0 { throw NotAllowed("This order has been shipped already.") }
        try await c.exec("UPDATE orders SET shippeddate = date('now') WHERE orderid = ? AND shippeddate IS NULL", [.integer(id)])
    }

    static func customers(_ c: Conn) async throws -> [JRow] {
        try await c.rows("""
            SELECT c.*, count(DISTINCT o.orderid) AS orders, coalesce(\(total), 0) AS sales
              FROM customers c LEFT JOIN orders o USING (customerid) LEFT JOIN orderdetails d USING (orderid)
             GROUP BY c.customerid ORDER BY c.companyname
            """)
    }

    static func products(_ c: Conn) async throws -> [JRow] {
        try await c.rows("""
            SELECT p.*, c.categoryname, NOT p.discontinued AND p.unitsinstock + p.unitsonorder <= p.reorderlevel AS reorder
              FROM products p JOIN categories c USING (categoryid) ORDER BY p.productname
            """)
    }

    /// The purchase orders, the open ones first. Each says what it buys; the refills of the database say why.
    static func purchaseOrders(_ c: Conn) async throws -> [JRow] {
        try await c.rows("""
            SELECT po.poid, s.companyname AS supplier, po.orderdate, po.receiveddate, po.reason,
                   CASE WHEN po.receiveddate IS NULL THEN 'Open' ELSE 'Received' END AS status,
                   (SELECT group_concat(p.productname || ' x ' || d.quantity, ', ')
                      FROM purchaseorderdetails d JOIN products p USING (productid) WHERE d.poid = po.poid) AS items
              FROM purchaseorders po JOIN suppliers s USING (supplierid)
             ORDER BY po.receiveddate IS NOT NULL, po.orderdate DESC, po.poid DESC
            """)
    }

    /// Receiving is one update. The database puts the quantities into stock, and refuses a second time.
    static func receive(_ c: Conn, _ id: Int) async throws -> JRow {
        if try await c.number("SELECT count(*) FROM purchaseorders WHERE poid = ?", [.integer(id)]) == 0 {
            throw NotAllowed("There is no such purchase order.")
        }
        do {
            try await c.exec("UPDATE purchaseorders SET receiveddate = date('now') WHERE poid = ?", [.integer(id)])
        } catch {
            if "\(error)".contains("received already") { throw NotAllowed("This purchase order has been received already.") }
            throw error
        }
        return try await purchaseOrders(c).first { if case .int(let v)? = $0["poid"] { return v == id } else { return false } } ?? [:]
    }
}

/// An order as the page sends it. The product comes from a <select>, so it can be a number or a text.
struct NewOrder: Decodable {
    struct Line: Decodable {
        let productId: Double
        let quantity: Double
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: Keys.self)
            productId = try Line.number(c, .productId)
            quantity = try Line.number(c, .quantity)
        }
        enum Keys: String, CodingKey { case productId, quantity }
        static func number(_ c: KeyedDecodingContainer<Keys>, _ key: Keys) throws -> Double {
            if let v = try? c.decode(Double.self, forKey: key) { return v }
            return Double(try c.decode(String.self, forKey: key)) ?? 0
        }
    }
    let customerId: String?
    let lines: [Line]?
}

/// A value of any of the shapes that the answers have.
struct AnyEncodable: Encodable {
    private let encode: (Encoder) throws -> Void
    init<T: Encodable>(_ value: T) { encode = { try value.encode(to: $0) } }
    func encode(to encoder: Encoder) throws { try encode(encoder) }
}

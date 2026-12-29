# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
"""Northwind Traders (Python): the order desk of the VCP Lite sample, in Flask.

The same application as the Node.js version in VCP's samples/northwind: the same pages (public/), the same JSON API, and the
same SQL files (data/), so the rules of the stock are the same: they are triggers in the database (data/purchasing.sql), not code
here. Lite conventions: it listens on PORT, and keeps its database in DATA_DIR (/data in VCP's container; ./data by hand).
"""
import json
import os
import sqlite3
from datetime import date
from pathlib import Path

from flask import Flask, g, jsonify, request, send_from_directory

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
DATA_DIR = Path(os.environ.get("DATA_DIR", "data" if not Path("/data").exists() else "/data"))
DB_FILE = DATA_DIR / "northwind.db"
PAGE = 12

# Parents first, because of the references between the tables.
TABLES = ["categories", "suppliers", "shippers", "employees", "customers", "products", "orders", "orderdetails"]

TOTAL = "SUM(d.unitprice * d.quantity * (1 - d.discount))"
STATUS = """CASE WHEN o.shippeddate IS NOT NULL THEN 'Shipped'
                 WHEN o.requireddate < date('now') THEN 'Late' ELSE 'Open' END"""


class NotAllowed(Exception):
    """A mistake of the person, with a sentence for them."""


# ── The database ────────────────────────────────────────────────────────────
def connect() -> sqlite3.Connection:
    db = sqlite3.connect(DB_FILE, isolation_level=None)          # transactions are explicit
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def sql(name: str) -> str:
    return (DATA / name).read_text(encoding="utf-8")


def add_purchasing(db: sqlite3.Connection) -> None:
    """Purchase orders and their rules: a new database gets them with the data, one of version 1 once."""
    db.executescript(sql("purchasing.sql"))
    db.executescript(sql("after_load.sql"))


def fill(db: sqlite3.Connection) -> None:
    """The Northwind orders end on 6 May 1998. They are moved so that they end today, and the desk looks at work."""
    tables = json.loads(sql("northwind.json"))
    at = tables["orders"]["columns"].index("orderdate")
    last = max(str(row[at]) for row in tables["orders"]["rows"])
    shift = f"{(date.today() - date.fromisoformat(last)).days} days"
    db.executescript(sql("schema.sql"))
    db.execute("BEGIN")                                          # the data goes in as one transaction
    for name in TABLES:
        columns, rows = tables[name]["columns"], tables[name]["rows"]
        marks = ", ".join(f"date(?, '{shift}')" if c.endswith("date") else "?" for c in columns)
        db.executemany(f"INSERT INTO {name} ({', '.join(columns)}) VALUES ({marks})", rows)
    db.execute("COMMIT")
    add_purchasing(db)
    db.execute("PRAGMA user_version = 2")


def open_database() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    db = connect()
    db.execute("PRAGMA journal_mode = WAL")
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version == 0:
        fill(db)
    elif version == 1:
        add_purchasing(db)
        db.execute("PRAGMA user_version = 2")
    db.close()


# ── The order desk: every rule about an order is here, and in the database ─────
def rows(cursor) -> list[dict]:
    return [dict(r) for r in cursor.fetchall()]


def one(db, query: str, *args):
    return db.execute(query, args).fetchone()[0]


def summary(db) -> dict:
    return {
        "openOrders": one(db, "SELECT count(*) FROM orders WHERE shippeddate IS NULL"),
        "customers": one(db, "SELECT count(*) FROM customers"),
        "sales30": one(db, f"""SELECT coalesce({TOTAL}, 0) FROM orders o JOIN orderdetails d USING (orderid)
                               WHERE o.orderdate > date('now', '-30 days')"""),
        "openPurchaseOrders": one(db, "SELECT count(*) FROM purchaseorders WHERE receiveddate IS NULL"),
        "toReorder": one(db, "SELECT count(*) FROM products WHERE NOT discontinued AND unitsinstock + unitsonorder <= reorderlevel"),
        "months": rows(db.execute(f"""
            WITH RECURSIVE m(day, n) AS (SELECT date('now', 'start of month', '-11 months'), 1
                                         UNION ALL SELECT date(day, '+1 month'), n + 1 FROM m WHERE n < 12)
            SELECT strftime('%Y-%m', m.day) AS month, coalesce({TOTAL}, 0) AS sales
              FROM m LEFT JOIN orders o ON strftime('%Y-%m', o.orderdate) = strftime('%Y-%m', m.day)
                     LEFT JOIN orderdetails d ON d.orderid = o.orderid
             GROUP BY month ORDER BY month""")),
        "best": rows(db.execute(f"""
            SELECT p.productname AS name, {TOTAL} AS sales
              FROM orderdetails d JOIN orders o USING (orderid) JOIN products p USING (productid)
             WHERE o.orderdate > date('now', '-1 year')
             GROUP BY p.productid ORDER BY sales DESC LIMIT 6""")),
    }


def orders(db, search: str, status: str, page: int) -> dict:
    where = """(o.orderid = :number OR c.companyname LIKE :like OR c.country LIKE :like)
               AND (:status = '' OR """ + STATUS + " = :status)"
    try:
        number = int(search)
    except ValueError:
        number = 0
    args = {"number": number, "like": f"%{search}%", "status": status}
    count = db.execute(f"SELECT count(*) FROM orders o JOIN customers c USING (customerid) WHERE {where}", args).fetchone()[0]
    found = rows(db.execute(f"""
        SELECT o.orderid, c.companyname, c.country, o.orderdate, o.requireddate, o.shippeddate, {STATUS} AS status,
               (SELECT {TOTAL} FROM orderdetails d WHERE d.orderid = o.orderid) AS total
          FROM orders o JOIN customers c USING (customerid)
         WHERE {where} ORDER BY o.orderdate DESC, o.orderid DESC LIMIT {PAGE} OFFSET :from""",
        {**args, "from": (page - 1) * PAGE}))
    return {"rows": found, "page": page, "pages": max(1, -(-count // PAGE)), "count": count}


def order(db, id_: int) -> dict:
    found = db.execute(f"""
        SELECT o.*, c.companyname, c.contactname, c.phone, {STATUS} AS status,
               e.firstname || ' ' || e.lastname AS employee
          FROM orders o JOIN customers c USING (customerid) LEFT JOIN employees e USING (employeeid)
         WHERE o.orderid = ?""", (id_,)).fetchone()
    if not found:
        raise NotAllowed("There is no such order.")
    lines = rows(db.execute("""
        SELECT p.productname, d.unitprice, d.quantity, d.discount,
               d.unitprice * d.quantity * (1 - d.discount) AS amount
          FROM orderdetails d JOIN products p USING (productid) WHERE d.orderid = ? ORDER BY p.productname""", (id_,)))
    return {**dict(found), "lines": lines}


def create(db, body: dict) -> dict:
    """The price comes from the product, and the stock goes down with the order. Both or nothing."""
    lines = body.get("lines") if isinstance(body.get("lines"), list) else []
    customer = db.execute("SELECT city, country FROM customers WHERE customerid = ?", (str(body.get("customerId") or ""),)).fetchone()
    if not customer:
        raise NotAllowed("Choose a customer.")
    if not lines:
        raise NotAllowed("Add at least one product.")
    db.execute("BEGIN")
    try:
        # The refill is a rule of the database (data/purchasing.sql): count the purchase orders that the order caused
        before = one(db, "SELECT coalesce(max(poid), 0) FROM purchaseorders")
        orderid = db.execute(
            """INSERT INTO orders (customerid, employeeid, orderdate, requireddate, shipvia, freight, shipcity, shipcountry)
               VALUES (?, 1, date('now'), date('now', '+28 days'), 1, 0, ?, ?)""",
            (str(body["customerId"]), customer["city"], customer["country"])).lastrowid
        for line in lines:
            product = db.execute("SELECT * FROM products WHERE productid = ?", (_number(line.get("productId")),)).fetchone()
            if not product:
                raise NotAllowed("Choose a product on every line.")
            quantity = _number(line.get("quantity"))
            if quantity < 1 or quantity != int(quantity):
                raise NotAllowed(f"Enter a whole number of {product['productname']}.")
            if product["discontinued"]:
                raise NotAllowed(f"{product['productname']} is no longer sold.")
            if quantity > product["unitsinstock"]:
                raise NotAllowed(f"Only {product['unitsinstock']} of {product['productname']} in stock.")
            if db.execute("SELECT 1 FROM orderdetails WHERE orderid = ? AND productid = ?", (orderid, product["productid"])).fetchone():
                raise NotAllowed(f"{product['productname']} is on the order twice.")
            db.execute("INSERT INTO orderdetails VALUES (?, ?, ?, ?, 0)", (orderid, product["productid"], product["unitprice"], int(quantity)))
            db.execute("UPDATE products SET unitsinstock = unitsinstock - ? WHERE productid = ?", (int(quantity), product["productid"]))
        refills = one(db, "SELECT count(*) FROM purchaseorders WHERE poid > ?", before)
        db.execute("COMMIT")
        return {"orderid": orderid, "refills": refills}
    except BaseException:
        db.execute("ROLLBACK")
        raise


def _number(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def ship(db, id_: int) -> dict:
    done = db.execute("UPDATE orders SET shippeddate = date('now') WHERE orderid = ? AND shippeddate IS NULL", (id_,))
    if done.rowcount == 0:
        raise NotAllowed("This order has been shipped already.")
    return order(db, id_)


def customers(db) -> list[dict]:
    return rows(db.execute(f"""
        SELECT c.*, count(DISTINCT o.orderid) AS orders, coalesce({TOTAL}, 0) AS sales
          FROM customers c LEFT JOIN orders o USING (customerid) LEFT JOIN orderdetails d USING (orderid)
         GROUP BY c.customerid ORDER BY c.companyname"""))


def products(db) -> list[dict]:
    return rows(db.execute("""
        SELECT p.*, c.categoryname,
               NOT p.discontinued AND p.unitsinstock + p.unitsonorder <= p.reorderlevel AS reorder
          FROM products p JOIN categories c USING (categoryid) ORDER BY p.productname"""))


def purchase_orders(db) -> list[dict]:
    """The purchase orders, the open ones first. Each says what it buys; the refills of the database say why."""
    return rows(db.execute("""
        SELECT po.poid, s.companyname AS supplier, po.orderdate, po.receiveddate, po.reason,
               CASE WHEN po.receiveddate IS NULL THEN 'Open' ELSE 'Received' END AS status,
               (SELECT group_concat(p.productname || ' x ' || d.quantity, ', ')
                  FROM purchaseorderdetails d JOIN products p USING (productid) WHERE d.poid = po.poid) AS items
          FROM purchaseorders po JOIN suppliers s USING (supplierid)
         ORDER BY po.receiveddate IS NOT NULL, po.orderdate DESC, po.poid DESC"""))


def receive(db, id_: int) -> dict:
    """Receiving is one update. The database puts the quantities into stock, and refuses a second time."""
    try:
        done = db.execute("UPDATE purchaseorders SET receiveddate = date('now') WHERE poid = ?", (id_,))
    except sqlite3.Error as error:
        if "received already" in str(error):
            raise NotAllowed(str(error)) from error
        raise
    if done.rowcount == 0:
        raise NotAllowed("There is no such purchase order.")
    return next(po for po in purchase_orders(db) if po["poid"] == id_)


# ── The web application ─────────────────────────────────────────────────────
app = Flask(__name__, static_folder=None)
open_database()


def db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_error):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


def text(value) -> str:
    return value.strip() if isinstance(value, str) else ""


@app.errorhandler(NotAllowed)
def not_allowed(error):
    return jsonify(error=str(error)), 400


@app.errorhandler(Exception)
def failed(error):
    from werkzeug.exceptions import HTTPException
    if isinstance(error, HTTPException) and error.code and error.code < 500:
        return jsonify(error="The request could not be read."), error.code
    app.logger.exception(error)
    return jsonify(error="Something went wrong."), 500


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.get("/api/summary")
def api_summary():
    return jsonify(summary(db()))


@app.get("/api/customers")
def api_customers():
    return jsonify(customers(db()))


@app.get("/api/products")
def api_products():
    return jsonify(products(db()))


@app.get("/api/orders")
def api_orders():
    try:
        page = max(1, int(float(request.args.get("page", 1))))
    except ValueError:
        page = 1
    return jsonify(orders(db(), text(request.args.get("search")), text(request.args.get("status")), page))


@app.get("/api/orders/<int:id_>")
def api_order(id_):
    return jsonify(order(db(), id_))


@app.post("/api/orders")
def api_create():
    return jsonify(create(db(), request.get_json(silent=True) or {})), 201


@app.post("/api/orders/<int:id_>/ship")
def api_ship(id_):
    return jsonify(ship(db(), id_))


@app.get("/api/purchase-orders")
def api_purchase_orders():
    return jsonify(purchase_orders(db()))


@app.post("/api/purchase-orders/<int:id_>/receive")
def api_receive(id_):
    return jsonify(receive(db(), id_))


@app.get("/bootstrap/<path:name>")
def bootstrap(name):
    return send_from_directory(HERE / "vendor" / "bootstrap", name)


@app.get("/")
def index():
    return send_from_directory(HERE / "public", "index.html")


@app.get("/<path:name>")
def page(name):
    return send_from_directory(HERE / "public", name)


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))

#!/usr/bin/env python3
# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
"""The same checks for every language version of Northwind: the API and the rules of the stock.

    python3 samples/northwind/conformance.py http://127.0.0.1:3000

Run it against a FRESH database (it takes orders and receives purchase orders): it changes the data.
Exit code 0 when every check passes.
"""
import json
import sys
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
failed = 0


def call(path, body=None):
    request = urllib.request.Request(f"{BASE}/{path}", None if body is None else json.dumps(body).encode(),
                                     {"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(request, timeout=20) as answer:
            return answer.status, json.load(answer)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)


def check(name, ok, detail=""):
    global failed
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else f"   {detail}"))
    failed += 0 if ok else 1


_, health = call("health")
check("health", health == {"status": "ok"}, health)
_, s = call("api/summary")
check("the dashboard counts 91 customers", s["customers"] == 91, s["customers"])
check("14 purchase orders are open at the start (what is on order)", s["openPurchaseOrders"] == 14, s["openPurchaseOrders"])
check("the months and the best products are there", len(s["months"]) == 12 and len(s["best"]) == 6)
_, products = call("api/products")
check("77 products", len(products) == 77, len(products))
_, customers = call("api/customers")
_, page = call("api/orders?page=1")
check("830 orders, 12 to a page", page["count"] == 830 and len(page["rows"]) == 12 and page["pages"] == 70, (page["count"], page["pages"]))
_, found = call("api/orders?search=10248")
check("search finds an order by its number", found["count"] == 1 and found["rows"][0]["orderid"] == 10248, found["count"])
_, late = call("api/orders?status=Shipped")
check("the filter by status", 0 < late["count"] < 830)
code, one_order = call("api/orders/10248")
check("an order has its lines", code == 200 and len(one_order["lines"]) >= 1)
code, error = call("api/orders/99999")
check("no such order is a 400 with a sentence", code == 400 and "no such order" in error["error"], (code, error))

# Rule 2: an order that takes a product exactly to its reorder level makes one purchase order, for what is missing to twice the level
near = sorted((p for p in products if not p["discontinued"] and p["reorderlevel"] > 0 and p["unitsonorder"] == 0
               and p["unitsinstock"] > p["reorderlevel"]), key=lambda p: p["unitsinstock"] - p["reorderlevel"])[0]
who = customers[0]["customerid"]
_, before = call("api/purchase-orders")
code, made = call("api/orders", {"customerId": who, "lines": [{"productId": near["productid"], "quantity": near["unitsinstock"] - near["reorderlevel"]}]})
check("taking the order is a 201 and says it caused one refill", code == 201 and made.get("refills") == 1, (code, made))
_, after = call("api/purchase-orders")
new = [po for po in after if po["poid"] not in {b["poid"] for b in before}]
target = max(near["reorderlevel"] * 2, 10)
check("one purchase order was made, open, for the product's supplier", len(new) == 1 and new[0]["status"] == "Open", new)
check("it buys what is missing to reach twice the level", new and new[0]["items"] == f"{near['productname']} x {target - near['reorderlevel']}", new)
code, received = call(f"api/purchase-orders/{new[0]['poid']}/receive", {})
check("receiving it is accepted", code == 200 and received["status"] == "Received", (code, received))
_, products2 = call("api/products")
now = next(p for p in products2 if p["productid"] == near["productid"])
check("the goods are in stock", now["unitsinstock"] == target and now["unitsonorder"] == 0, (now["unitsinstock"], now["unitsonorder"]))
code, error = call(f"api/purchase-orders/{new[0]['poid']}/receive", {})
check("receiving twice is refused by the database", code == 400 and "received already" in error["error"], (code, error))
code, error = call("api/purchase-orders/99999/receive", {})
check("no such purchase order", code == 400 and "no such purchase order" in error["error"], (code, error))

# An order that does not cross the level makes none
roomy = next(p for p in products2 if not p["discontinued"] and p["unitsinstock"] >= 50 and p["reorderlevel"] <= 10)
code, small = call("api/orders", {"customerId": who, "lines": [{"productId": roomy["productid"], "quantity": 1}]})
check("a small order causes no refill", code == 201 and small["refills"] == 0, (code, small))
check("and the stock went down by one", next(p for p in call("api/products")[1] if p["productid"] == roomy["productid"])["unitsinstock"] == roomy["unitsinstock"] - 1)

# The order desk's own checks
code, error = call("api/orders", {"customerId": who, "lines": [{"productId": roomy["productid"], "quantity": 100000}]})
check("more than in stock is refused with a sentence", code == 400 and "in stock" in error["error"], (code, error))
code, error = call("api/orders", {"customerId": who, "lines": []})
check("an order needs a product", code == 400 and "at least one product" in error["error"], (code, error))
code, error = call("api/orders", {"customerId": "NOBODY", "lines": [{"productId": roomy["productid"], "quantity": 1}]})
check("an order needs a customer", code == 400 and "customer" in error["error"], (code, error))
code, error = call("api/orders", {"customerId": who, "lines": [{"productId": roomy["productid"], "quantity": 1}, {"productId": roomy["productid"], "quantity": 1}]})
check("the same product twice is refused", code == 400 and "twice" in error["error"], (code, error))
_, products3 = call("api/products")
check("a refused order leaves the stock as it was",
      next(p for p in products3 if p["productid"] == roomy["productid"])["unitsinstock"] == roomy["unitsinstock"] - 1)
code, shipped = call(f"api/orders/{small['orderid']}/ship", {})
check("shipping an order", code == 200 and shipped["status"] == "Shipped", (code, shipped))
code, error = call(f"api/orders/{small['orderid']}/ship", {})
check("shipping twice is refused", code == 400 and "shipped already" in error["error"], (code, error))

print(f"\n{'ALL PASS' if not failed else str(failed) + ' FAILED'}")
sys.exit(1 if failed else 0)

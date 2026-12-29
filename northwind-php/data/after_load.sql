-- Copyright (c) 2026 Imagery Business Systems, LLC. SPDX-License-Identifier: MIT
-- Run once, after the Northwind data is loaded: what the products have "on order" gets a purchase order, so that every
-- quantity on order belongs to a purchase order that can be received.
INSERT INTO purchaseorders (supplierid, orderdate, reason)
     SELECT supplierid, date('now', '-3 days'), 'On order when Northwind opened'
       FROM products WHERE unitsonorder > 0 AND supplierid IS NOT NULL GROUP BY supplierid;
INSERT INTO purchaseorderdetails (poid, productid, quantity)
     SELECT po.poid, p.productid, p.unitsonorder
       FROM products p JOIN purchaseorders po ON po.supplierid = p.supplierid
      WHERE p.unitsonorder > 0;

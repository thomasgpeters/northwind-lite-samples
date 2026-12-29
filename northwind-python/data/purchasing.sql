-- Copyright (c) 2026 Imagery Business Systems, LLC. SPDX-License-Identifier: MIT
-- Purchasing: purchase orders and the rules of the stock.
-- Rule 2 (automatic refill)  when an order takes a product's stock to the reorder level or below, a purchase order for
--                            the product's supplier is made, and the quantity is "on order"
-- Rule 3 (receiving)         a purchase order that is received puts its quantities into stock, once
CREATE TABLE purchaseorders (poid INTEGER PRIMARY KEY, supplierid INTEGER NOT NULL REFERENCES suppliers,
                         orderdate TEXT NOT NULL, receiveddate TEXT, reason TEXT NOT NULL);
CREATE TABLE purchaseorderdetails (poid INTEGER NOT NULL REFERENCES purchaseorders, productid INTEGER NOT NULL REFERENCES products,
                         quantity INTEGER NOT NULL CHECK (quantity > 0), PRIMARY KEY (poid, productid));
CREATE INDEX po_by_supplier ON purchaseorders(supplierid);

-- Rule 2: the refill. The target is twice the reorder level (at least 10); the order is for what is missing to reach it.
CREATE TRIGGER refill_low_stock AFTER UPDATE OF unitsinstock ON products
WHEN new.discontinued = 0 AND new.supplierid IS NOT NULL AND new.unitsinstock < old.unitsinstock
     AND new.unitsinstock + new.unitsonorder <= new.reorderlevel
BEGIN
  INSERT INTO purchaseorders (supplierid, orderdate, reason)
       VALUES (new.supplierid, date('now'), 'Stock is at the reorder level');
  INSERT INTO purchaseorderdetails (poid, productid, quantity)
       VALUES (last_insert_rowid(), new.productid,
               max(new.reorderlevel * 2, 10) - new.unitsinstock - new.unitsonorder);
  UPDATE products SET unitsonorder = unitsonorder + (SELECT quantity FROM purchaseorderdetails
                                                      WHERE poid = (SELECT max(poid) FROM purchaseorders)
                                                        AND productid = new.productid)
   WHERE productid = new.productid;
END;

-- Rule 3: receiving. Once.
CREATE TRIGGER receive_only_once BEFORE UPDATE OF receiveddate ON purchaseorders
WHEN old.receiveddate IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'This purchase order has been received already.');
END;

CREATE TRIGGER receive_purchase_order AFTER UPDATE OF receiveddate ON purchaseorders
WHEN old.receiveddate IS NULL AND new.receiveddate IS NOT NULL
BEGIN
  UPDATE products
     SET unitsinstock = unitsinstock + (SELECT d.quantity FROM purchaseorderdetails d
                                         WHERE d.poid = new.poid AND d.productid = products.productid),
         unitsonorder = max(unitsonorder - (SELECT d.quantity FROM purchaseorderdetails d
                                             WHERE d.poid = new.poid AND d.productid = products.productid), 0)
   WHERE productid IN (SELECT productid FROM purchaseorderdetails WHERE poid = new.poid);
END;

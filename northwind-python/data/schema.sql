-- Copyright (c) 2026 Imagery Business Systems, LLC. SPDX-License-Identifier: MIT
-- Northwind Traders: the tables. Every language version of this sample (Node.js, Python, Java, ...) loads the files in this
-- folder, so the rules are the same in all of them and live in the database, not in the program:
--   schema.sql      the tables.  Rule 1: stock never below zero (CHECK on products.unitsinstock)
--   purchasing.sql  purchase orders, and Rules 2 and 3: the automatic refill and receiving
--   after_load.sql  run once after the Northwind data is loaded
CREATE TABLE categories (categoryid INTEGER PRIMARY KEY, categoryname TEXT NOT NULL, description TEXT);
CREATE TABLE suppliers  (supplierid INTEGER PRIMARY KEY, companyname TEXT NOT NULL, city TEXT, country TEXT);
CREATE TABLE shippers   (shipperid INTEGER PRIMARY KEY, companyname TEXT NOT NULL);
CREATE TABLE employees  (employeeid INTEGER PRIMARY KEY, lastname TEXT NOT NULL, firstname TEXT NOT NULL,
                         title TEXT, city TEXT, country TEXT);
CREATE TABLE customers  (customerid TEXT PRIMARY KEY, companyname TEXT NOT NULL, contactname TEXT, city TEXT,
                         country TEXT, phone TEXT);
CREATE TABLE products   (productid INTEGER PRIMARY KEY, productname TEXT NOT NULL,
                         supplierid INTEGER REFERENCES suppliers, categoryid INTEGER REFERENCES categories,
                         quantityperunit TEXT, unitprice REAL NOT NULL, unitsinstock INTEGER NOT NULL CHECK (unitsinstock >= 0),
                         unitsonorder INTEGER NOT NULL, reorderlevel INTEGER NOT NULL, discontinued INTEGER NOT NULL);
CREATE TABLE orders     (orderid INTEGER PRIMARY KEY, customerid TEXT NOT NULL REFERENCES customers,
                         employeeid INTEGER REFERENCES employees, orderdate TEXT NOT NULL, requireddate TEXT NOT NULL,
                         shippeddate TEXT, shipvia INTEGER REFERENCES shippers, freight REAL NOT NULL,
                         shipcity TEXT, shipcountry TEXT);
CREATE TABLE orderdetails (orderid INTEGER NOT NULL REFERENCES orders, productid INTEGER NOT NULL REFERENCES products,
                         unitprice REAL NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0), discount REAL NOT NULL,
                         PRIMARY KEY (orderid, productid));
CREATE INDEX orders_by_customer ON orders(customerid);
CREATE INDEX orders_by_date ON orders(orderdate);
CREATE INDEX details_by_product ON orderdetails(productid);

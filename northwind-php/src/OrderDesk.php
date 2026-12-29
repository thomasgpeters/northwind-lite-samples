<?php
// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
declare(strict_types=1);

namespace Northwind;

use PDO;
use PDOException;

/** What the order desk can do. The rules of the stock (the automatic refill, receiving once) are in the database. */
final class OrderDesk
{
    private const PAGE = 12;
    private const TOTAL = 'SUM(d.unitprice * d.quantity * (1 - d.discount))';
    private const STATUS = "CASE WHEN o.shippeddate IS NOT NULL THEN 'Shipped' WHEN o.requireddate < date('now') THEN 'Late' ELSE 'Open' END";

    public function __construct(private PDO $db)
    {
    }

    private function rows(string $sql, array $args = []): array
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($args);
        return $statement->fetchAll();
    }

    private function one(string $sql, array $args = []): mixed
    {
        $statement = $this->db->prepare($sql);
        $statement->execute($args);
        return $statement->fetchColumn();
    }

    public function summary(): array
    {
        $total = self::TOTAL;
        return [
            'openOrders' => $this->one('SELECT count(*) FROM orders WHERE shippeddate IS NULL'),
            'customers' => $this->one('SELECT count(*) FROM customers'),
            'sales30' => $this->one("SELECT coalesce({$total}, 0) FROM orders o JOIN orderdetails d USING (orderid)
                                     WHERE o.orderdate > date('now', '-30 days')"),
            'openPurchaseOrders' => $this->one('SELECT count(*) FROM purchaseorders WHERE receiveddate IS NULL'),
            'toReorder' => $this->one('SELECT count(*) FROM products WHERE NOT discontinued AND unitsinstock + unitsonorder <= reorderlevel'),
            'months' => $this->rows("
                WITH RECURSIVE m(day, n) AS (SELECT date('now', 'start of month', '-11 months'), 1
                                             UNION ALL SELECT date(day, '+1 month'), n + 1 FROM m WHERE n < 12)
                SELECT strftime('%Y-%m', m.day) AS month, coalesce({$total}, 0) AS sales
                  FROM m LEFT JOIN orders o ON strftime('%Y-%m', o.orderdate) = strftime('%Y-%m', m.day)
                         LEFT JOIN orderdetails d ON d.orderid = o.orderid
                 GROUP BY month ORDER BY month"),
            'best' => $this->rows("
                SELECT p.productname AS name, {$total} AS sales
                  FROM orderdetails d JOIN orders o USING (orderid) JOIN products p USING (productid)
                 WHERE o.orderdate > date('now', '-1 year')
                 GROUP BY p.productid ORDER BY sales DESC LIMIT 6"),
        ];
    }

    public function orders(string $search, string $status, int $page): array
    {
        $statusSql = self::STATUS;
        $total = self::TOTAL;
        $where = "(o.orderid = :number OR c.companyname LIKE :like OR c.country LIKE :like) AND (:status = '' OR {$statusSql} = :status)";
        $args = [':number' => is_numeric($search) ? (int) $search : 0, ':like' => "%{$search}%", ':status' => $status];
        $count = (int) $this->one("SELECT count(*) FROM orders o JOIN customers c USING (customerid) WHERE {$where}", $args);
        $found = $this->rows("
            SELECT o.orderid, c.companyname, c.country, o.orderdate, o.requireddate, o.shippeddate, {$statusSql} AS status,
                   (SELECT {$total} FROM orderdetails d WHERE d.orderid = o.orderid) AS total
              FROM orders o JOIN customers c USING (customerid)
             WHERE {$where} ORDER BY o.orderdate DESC, o.orderid DESC LIMIT " . self::PAGE . ' OFFSET :from',
            $args + [':from' => ($page - 1) * self::PAGE]);
        return ['rows' => $found, 'page' => $page, 'pages' => max(1, intdiv($count + self::PAGE - 1, self::PAGE)), 'count' => $count];
    }

    public function order(int $id): array
    {
        $statusSql = self::STATUS;
        $found = $this->rows("
            SELECT o.*, c.companyname, c.contactname, c.phone, {$statusSql} AS status,
                   e.firstname || ' ' || e.lastname AS employee
              FROM orders o JOIN customers c USING (customerid) LEFT JOIN employees e USING (employeeid)
             WHERE o.orderid = ?", [$id]);
        if (!$found) {
            throw new NotAllowed('There is no such order.');
        }
        $found[0]['lines'] = $this->rows('
            SELECT p.productname, d.unitprice, d.quantity, d.discount, d.unitprice * d.quantity * (1 - d.discount) AS amount
              FROM orderdetails d JOIN products p USING (productid) WHERE d.orderid = ? ORDER BY p.productname', [$id]);
        return $found[0];
    }

    /** The price comes from the product, and the stock goes down with the order. Both or nothing. */
    public function create(array $body): array
    {
        $lines = isset($body['lines']) && is_array($body['lines']) ? $body['lines'] : [];
        $customerId = isset($body['customerId']) ? (string) $body['customerId'] : '';
        $customer = $this->rows('SELECT city, country FROM customers WHERE customerid = ?', [$customerId])[0] ?? null;
        if (!$customer) {
            throw new NotAllowed('Choose a customer.');
        }
        if (!$lines) {
            throw new NotAllowed('Add at least one product.');
        }
        $this->db->beginTransaction();
        try {
            // The refill is a rule of the database (data/purchasing.sql): count the purchase orders that the order caused
            $before = (int) $this->one('SELECT coalesce(max(poid), 0) FROM purchaseorders');
            $this->db->prepare("INSERT INTO orders (customerid, employeeid, orderdate, requireddate, shipvia, freight, shipcity, shipcountry)
                                VALUES (?, 1, date('now'), date('now', '+28 days'), 1, 0, ?, ?)")
                ->execute([$customerId, $customer['city'], $customer['country']]);
            $orderId = (int) $this->db->lastInsertId();
            foreach ($lines as $line) {
                $line = is_array($line) ? $line : [];
                $product = $this->rows('SELECT * FROM products WHERE productid = ?', [(int) self::number($line['productId'] ?? null)])[0] ?? null;
                if (!$product) {
                    throw new NotAllowed('Choose a product on every line.');
                }
                $quantity = self::number($line['quantity'] ?? null);
                if ($quantity < 1 || $quantity != floor($quantity)) {
                    throw new NotAllowed("Enter a whole number of {$product['productname']}.");
                }
                if ($product['discontinued']) {
                    throw new NotAllowed("{$product['productname']} is no longer sold.");
                }
                if ($quantity > $product['unitsinstock']) {
                    throw new NotAllowed("Only {$product['unitsinstock']} of {$product['productname']} in stock.");
                }
                if ($this->one('SELECT 1 FROM orderdetails WHERE orderid = ? AND productid = ?', [$orderId, $product['productid']])) {
                    throw new NotAllowed("{$product['productname']} is on the order twice.");
                }
                $this->db->prepare('INSERT INTO orderdetails VALUES (?, ?, ?, ?, 0)')
                    ->execute([$orderId, $product['productid'], $product['unitprice'], (int) $quantity]);
                $this->db->prepare('UPDATE products SET unitsinstock = unitsinstock - ? WHERE productid = ?')
                    ->execute([(int) $quantity, $product['productid']]);
            }
            $refills = (int) $this->one('SELECT count(*) FROM purchaseorders WHERE poid > ?', [$before]);
            $this->db->commit();
            return ['orderid' => $orderId, 'refills' => $refills];
        } catch (\Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            throw $error;
        }
    }

    private static function number(mixed $value): float
    {
        return is_numeric($value) ? (float) $value : 0.0;
    }

    public function ship(int $id): array
    {
        $done = $this->db->prepare("UPDATE orders SET shippeddate = date('now') WHERE orderid = ? AND shippeddate IS NULL");
        $done->execute([$id]);
        if ($done->rowCount() === 0) {
            throw new NotAllowed('This order has been shipped already.');
        }
        return $this->order($id);
    }

    public function customers(): array
    {
        $total = self::TOTAL;
        return $this->rows("
            SELECT c.*, count(DISTINCT o.orderid) AS orders, coalesce({$total}, 0) AS sales
              FROM customers c LEFT JOIN orders o USING (customerid) LEFT JOIN orderdetails d USING (orderid)
             GROUP BY c.customerid ORDER BY c.companyname");
    }

    public function products(): array
    {
        return $this->rows('
            SELECT p.*, c.categoryname,
                   NOT p.discontinued AND p.unitsinstock + p.unitsonorder <= p.reorderlevel AS reorder
              FROM products p JOIN categories c USING (categoryid) ORDER BY p.productname');
    }

    /** The purchase orders, the open ones first. Each says what it buys; the refills of the database say why. */
    public function purchaseOrders(): array
    {
        return $this->rows("
            SELECT po.poid, s.companyname AS supplier, po.orderdate, po.receiveddate, po.reason,
                   CASE WHEN po.receiveddate IS NULL THEN 'Open' ELSE 'Received' END AS status,
                   (SELECT group_concat(p.productname || ' x ' || d.quantity, ', ')
                      FROM purchaseorderdetails d JOIN products p USING (productid) WHERE d.poid = po.poid) AS items
              FROM purchaseorders po JOIN suppliers s USING (supplierid)
             ORDER BY po.receiveddate IS NOT NULL, po.orderdate DESC, po.poid DESC");
    }

    /** Receiving is one update. The database puts the quantities into stock, and refuses a second time. */
    public function receive(int $id): array
    {
        try {
            $done = $this->db->prepare("UPDATE purchaseorders SET receiveddate = date('now') WHERE poid = ?");
            $done->execute([$id]);
        } catch (PDOException $error) {
            $message = (string) ($error->errorInfo[2] ?? $error->getMessage());
            if (str_contains($message, 'received already')) {
                throw new NotAllowed($message);
            }
            throw $error;
        }
        if ($done->rowCount() === 0) {
            throw new NotAllowed('There is no such purchase order.');
        }
        foreach ($this->purchaseOrders() as $po) {
            if ((int) $po['poid'] === $id) {
                return $po;
            }
        }
        throw new NotAllowed('There is no such purchase order.');
    }
}

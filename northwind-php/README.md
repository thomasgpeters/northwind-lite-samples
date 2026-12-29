# Northwind Traders (PHP)

The order desk of the VCP Lite samples, in plain PHP 8 with PDO and SQLite. It is the same application as the Node.js, Python
and Swift versions: the same pages (`public/`), the same JSON API and the same SQL files (`data/`), so the rules of the stock are
the same. They are triggers in the database (`data/purchasing.sql`), not code here: when an order takes a product to its reorder
level, the database makes a purchase order; receiving it puts the goods in stock, once.

Made to be deployed with **VCP Lite**: choose the type **PHP** (VCP picks it from `composer.json`).

## What VCP Lite expects of a PHP app

- `composer.json` at the top (or plain PHP with an `index.php`); packages are installed with Composer.
- The web root is `public/` when it exists. A request for a file that is not there comes to `public/index.php`.
- It runs on PHP's built-in web server, on the port in `PORT`, with several workers.
- It keeps what it stores in the folder in `DATA_DIR` (`/data` in the container, a Docker volume).
- The image holds PDO SQLite, mbstring, openssl and curl. An app that needs MySQL, GD or intl needs the Custom Dockerfile type.

## Run it by hand

```bash
PORT=8083 php -S 127.0.0.1:8083 -t public        # needs PHP 8.1 or later with pdo_sqlite; the database goes in ./data
python3 conformance.py http://127.0.0.1:8083     # 26 checks, on a fresh database
```

## API

`GET /api/summary|customers|products|orders|orders/:id|purchase-orders`, `POST /api/orders` (answers `{orderid, refills}`),
`POST /api/orders/:id/ship`, `POST /api/purchase-orders/:id/receive`, `GET /health`. A mistake of the person is a 400 with
`{"error": "…"}`.

The data is the Northwind sample database (see `data/LICENSE-northwind.txt`), with dates moved so that the orders end today.

## Licence

MIT (see `LICENSE`). Copyright (c) 2026 Imagery Business Systems, LLC.

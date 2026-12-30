# Northwind Traders (Python)

The order desk of [VCP Lite](https://github.com/thomasgpeters/Visual-Control-Plane)'s sample application, in **Python (Flask)**.
The same application as the Node.js version in VCP (`samples/northwind`): dashboard, orders, customers, products, **purchasing**,
four themes; 91 customers, 77 products, 830 orders. Made-up data (the Northwind sample database).

When an order takes a product to its reorder level, a purchase order for its supplier is made **by the database** (a trigger),
and **Purchasing** lets you receive it. The rules are SQL in `data/purchasing.sql`, the same file in every language version.

| | |
|---|---|
| Libraries | `requirements.txt` (Flask, gunicorn) |
| Start | the `web:` line of the `Procfile` (gunicorn on `$PORT`) |
| Port | `PORT` (VCP sets it to the port in step 2; 8000 by default) |
| Data | `DATA_DIR` (`/data` in VCP, a volume that is kept), the file `northwind.db` |

Deploy it with VCP Lite: **Deploy App**, repository `thomasgpeters/northwind-lite-samples`, folder `northwind-python`, branch `main`. VCP chooses **Python**.
Run it by hand: `pip install -r requirements.txt && python app.py` (port 8000).

| | |
|---|---|
| `app.py` | the order desk and the API (`/api/...`, `/health`) |
| `public/` | the pages: Bootstrap, four themes (the same as every version) |
| `data/` | `schema.sql`, `purchasing.sql`, `after_load.sql`, `northwind.json` (the same as every version) |
| `vendor/bootstrap/` | Bootstrap, served by the app itself |

The pages, `data/` and the API are the same in every language, so the same checks pass in each:
`python3 conformance.py http://127.0.0.1:8000` (on a fresh database; it changes the data).

Licence: MIT (`LICENSE`); the data: `data/LICENSE-northwind.txt`.

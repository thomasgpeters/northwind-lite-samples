# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
"""Fleet board (Python): a small Flask app that keeps made-up trucks in a SQLite file.

A test application for VCP Lite's Python type. It follows the Lite conventions:
  - it listens on the port in PORT (the Procfile passes it to gunicorn)
  - everything it keeps goes in the folder in DATA_DIR (VCP's volume: /data); default ./data
  - the sample trucks are loaded once, and the page shows how many times the program has started,
    so that "the data survived" is something a person can see
Run it by hand:  pip install -r requirements.txt && python app.py
"""
import os
import sqlite3
from pathlib import Path

from flask import Flask, g, redirect, render_template, request, url_for

DATA_DIR = Path(os.environ.get("DATA_DIR", "data"))
DB_FILE = DATA_DIR / "app.db"

SCHEMA = """
CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS trucks (
    id INTEGER PRIMARY KEY,
    unit TEXT NOT NULL UNIQUE CHECK (length(trim(unit)) > 0),
    model TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_service'))
);
"""
SAMPLE = [("T-101", "Freightliner Cascadia"), ("T-102", "Kenworth T680"), ("T-103", "Peterbilt 579"),
          ("T-104", "Volvo VNL 860"), ("T-105", "International LT"), ("T-106", "Mack Anthem")]


def connect():
    db = sqlite3.connect(DB_FILE)
    db.row_factory = sqlite3.Row
    return db


def start_up():
    """Make the folder and the tables, load the sample once, and count this start."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as db:
        db.executescript(SCHEMA)
        if db.execute("SELECT 1 FROM app_meta WHERE key = 'seeded'").fetchone() is None:
            db.executemany("INSERT INTO trucks (unit, model) VALUES (?, ?)", SAMPLE)
            db.execute("INSERT INTO app_meta VALUES ('seeded', datetime('now'))")
        db.execute("INSERT INTO app_meta VALUES ('starts', '1') "
                   "ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1")


app = Flask(__name__)
start_up()


def db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_error):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


@app.get("/")
def index():
    trucks = db().execute("SELECT unit, model, status FROM trucks ORDER BY unit").fetchall()
    starts = db().execute("SELECT value FROM app_meta WHERE key = 'starts'").fetchone()[0]
    return render_template("index.html", trucks=trucks, starts=starts, data_file=str(DB_FILE),
                           notice=request.args.get("notice", ""))


@app.post("/trucks")
def add_truck():
    unit, model = request.form.get("unit", "").strip(), request.form.get("model", "").strip()
    try:
        with db() as conn:
            conn.execute("INSERT INTO trucks (unit, model) VALUES (?, ?)", (unit, model))
        notice = f"Truck {unit} added"
    except sqlite3.IntegrityError:
        notice = "That unit is empty or already there"
    return redirect(url_for("index", notice=notice))


@app.get("/health")
def health():
    return "ok"


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", "8000")))

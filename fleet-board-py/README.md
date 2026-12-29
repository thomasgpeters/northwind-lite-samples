# Fleet board (Python)

A small Flask app that keeps made-up trucks in a SQLite file. It is a test application for the **Python** type of
[VCP Lite](https://github.com/thomasgpeters/Visual-Control-Plane): deploy it from GitHub, and check that what it
keeps survives a stop, a start and a new version.

| | |
|---|---|
| Libraries | `requirements.txt` (Flask, gunicorn) |
| Start | the `web:` line of the `Procfile` (gunicorn, on `$PORT`) |
| Port | `PORT` (VCP sets it to the port in step 2; 8000 by default) |
| Data | `DATA_DIR` (`/data` in VCP, a volume that is kept), the file `app.db`; `./data` when run by hand |

The page lists six sample trucks and lets you add one. Its last line shows the database file, how many times the program has
started and how many trucks there are: that is how you see that the data survived.

Run it by hand: `pip install -r requirements.txt && python app.py` (port 8000).

Licence: MIT (`LICENSE`). Made-up data only.

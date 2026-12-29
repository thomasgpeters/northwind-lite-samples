# Fleet board lite

A small fleet board for trying out **persistence**: trucks, drivers and loads, with made-up data, in one C++ program
(Wt for the page, SQLite for the data). There is no separate database and no middleware: the program opens one SQLite
file, `app.db`, in its data folder (SQLite's default journal mode, so that file alone holds everything between changes). That folder is `/data` in the container, so a volume keeps everything when the container
stops, restarts or is built again.

It is made to be a test application for [Visual Control Plane](https://github.com/thomasgpeters/Visual-Control-Plane)
and runs just as well on its own.

## What it does

| Tab | You can |
|---|---|
| **Trucks** | add a truck, set its status (available, in service, out of service) |
| **Drivers** | add a driver, give a driver a truck |
| **Loads** | add a load, assign it to a truck, deliver it |
| **Data** | see the database file, its size, when it was created, **how many times the program has started** and the row counts |

A theme picker (top right) switches between base, light, dark and colorful; the choice is kept in a cookie.

**The rules are in the database**, not in the page: a truck that is out of service takes no load; a truck with a load cannot go
out of service; a delivered load stays as it was; a unit and a load reference are unique. Whatever the page does, SQLite
refuses a change that breaks them, and the page shows SQLite's own message.

**What makes persistence visible:** the sample data is loaded once in the life of the file (a deleted row does not come
back), and the Data tab counts starts.

## Run it in Docker

```bash
docker build -t fleet-board-lite .
docker run -d --name board -p 8080:8080 -v board-data:/data fleet-board-lite
```

Open <http://localhost:8080>. **The first build compiles Wt and takes 15 to 30 minutes**; later builds reuse that layer.
With Compose: `docker compose up -d --build`. `docker compose down` keeps the data, `docker compose down -v` deletes it.

The program follows the conventions of VCP Lite: it listens on the port in `PORT` (default 8080) and keeps what it stores in
the folder named by `DATA_DIR` (`/data` in the container, `./data` otherwise).

## Build it yourself

Needs a C++17 compiler, CMake, SQLite's development files, Boost (thread, program_options, filesystem) and
[Wt](https://www.webtoolkit.eu/wt) 4.12 (the Dockerfile builds 4.12.5).

```bash
cmake -S . -B build -DCMAKE_PREFIX_PATH=/path/to/wt
cmake --build build -j
ctest --test-dir build                  # the database rules and persistence, without Wt
WT_PREFIX=/path/to/wt ./run.sh          # http://localhost:8080
```

Without Wt, `cmake -S . -B build -DBOARD_BUILD_WEB=OFF` builds and tests the database layer alone.

## Tests

| Test | What it checks |
|---|---|
| `ctest` (`tests/database_test.cpp`) | the rules, and that the data is there when the file is opened again |
| `tests/e2e/persistence.js` | the real page in a browser: use it, stop the program, start it again, check everything is still there (needs `npm install playwright`) |
| `tests/docker/uat.js` | the container: UAT-BOARD-01, 02, 04 and 05 with a named volume (first start, stop and start, the rules, delete the container, delete the volume) |
| [`docs/UAT.md`](docs/UAT.md) | acceptance scenarios for a person to run on the container: stop and start, a new version, delete with and without the volume |

## Layout

| Path | What it holds |
|---|---|
| `src/Database.*`, `src/Fleet.h` | the SQLite layer and the plain data types (no Wt) |
| `src/BoardApp.*`, `src/ThemePicker.*`, `src/main.cpp` | the page |
| `docroot/css/` | `board.css` (layout, no colors) and `themes/` (one file of colors per theme) |
| `wt_config.xml` | Wt settings. One process serves all sessions: keep it that way, they share one database connection |
| `Dockerfile`, `docker-compose.yml` | the container |

## Licence

Two licences apply, by file (see `NOTICE`): the files that include Wt are GPL-2.0-only (`LICENSE`); every other file is MIT
(`LICENSE-MIT`). Run `scripts/copyright.py --check` to see the notice of each file. The data in the sample is made up.

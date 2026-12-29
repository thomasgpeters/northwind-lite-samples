# User acceptance tests: the fleet board's persistence

Scenarios for a person, on the container. Each says what must be true first, the steps with what to see after each, and when
it passes. Fill in the result block. A scenario fails if any step does not give the expected result; write the failing step
number and a note.

**Environment.** Docker (Desktop or Engine), the image built with `docker build -t fleet-board-lite .`, a browser. Run the
scenarios in order, on the same container: 02 to 04 use what 01 starts.

**Automated run, 2026-12-29** (Claude, not the owner; Docker Engine 29.10.2 in a Linux sandbox, the image built from this repository, the program running as uid 1000, a named volume): scenarios 01, 02, 04 and 05 passed with `tests/docker/uat.js` (16 checks), and 03 passed by hand (a rebuilt image with a different page title, started on the volume of the old version, showed the old data and counted a second start). One difference: this sandbox's HTTPS proxy re-signs certificates, so the Wt tarball was copied into the build instead of downloaded by `curl`; everything else in the `Dockerfile` ran as written. **Still to do: a person runs the scenarios on a Mac with Docker Desktop and fills in the result blocks below.**

| ID | Scenario |
|---|---|
| UAT-BOARD-01 | First start: the sample data and a start count of 1 |
| UAT-BOARD-02 | The data survives a stop and a start |
| UAT-BOARD-03 | The data survives a new version of the program |
| UAT-BOARD-04 | The database refuses what breaks its rules |
| UAT-BOARD-05 | Deleting the container keeps the data; deleting the volume ends it |

---

## UAT-BOARD-01: First start

**As** a person trying the application, **I want** it to start with something to look at, **so that** I can see what is kept.

**Given** no container or volume called `board` / `board-data` exists (`docker rm -f board; docker volume rm board-data`).

| Step | Action | Expected result |
|---|---|---|
| 1 | `docker run -d --name board -p 8080:8080 -v board-data:/data fleet-board-lite` | A container id is printed |
| 2 | Open <http://localhost:8080> | The Fleet board opens on **Trucks**, with six trucks: T-101 to T-106 |
| 3 | Click **Drivers**, then **Loads** | Five drivers and six loads are listed |
| 4 | Click **Data** | The file is `/data/app.db`; **Started** says **1 time**; the rows say 6 trucks, 5 drivers, 6 loads |

**Passes when** steps 2 to 4 show these figures.

| Result | |
|---|---|
| Date / Tester | |
| Outcome | |

---

## UAT-BOARD-02: The data survives a stop and a start

**As** a person who uses the board, **I want** what I entered to be there after I stop and start it, **so that** I never lose work.

**Given** UAT-BOARD-01 has passed and the board is running.

| Step | Action | Expected result |
|---|---|---|
| 1 | On **Trucks**, enter unit `T-201`, make and model `Test Rig`, click **Add truck** | A green notice says **Truck added**; T-201 is listed |
| 2 | On **Loads**, set the truck of **L-2004** to **T-102**, then click **Deliver** | L-2004 is **Delivered** |
| 3 | Choose the **Dark** theme (top right) | The page turns dark |
| 4 | `docker stop board`, wait for it to finish, then `docker start board` | Both commands print `board` |
| 5 | Reload the page in the browser | The board opens, still dark (the theme is in a cookie) |
| 6 | Look at **Trucks** and **Loads** | T-201 is there (seven trucks); L-2004 is still **Delivered** on T-102 |
| 7 | Click **Data** | **Started** says **2 times**; the rows say 7 trucks, 5 drivers, 6 loads (the sample data did not load again) |

**Passes when** steps 6 and 7 show what was entered before the stop.

| Result | |
|---|---|
| Date / Tester | |
| Outcome | |

---

## UAT-BOARD-03: The data survives a new version of the program

**As** a person who changes the program, **I want** a new version to keep my data, **so that** an update is not a reset.

**Given** UAT-BOARD-02 has passed.

| Step | Action | Expected result |
|---|---|---|
| 1 | Change something visible, for example the name `Fleet board` in `src/BoardApp.cpp` (the `setTitle` and the brand text) | The file is saved |
| 2 | `docker build -t fleet-board-lite .` | The build finishes; Wt is not compiled again (the step is taken from the cache) and the database test passes |
| 3 | `docker rm -f board`, then run the command of UAT-BOARD-01 step 1 again, with the same volume | A container id is printed |
| 4 | Open <http://localhost:8080> | The page shows the new name |
| 5 | Look at **Trucks** and **Loads**, then **Data** | T-201 and the delivered L-2004 are there; **Started** says **3 times** |

**Passes when** step 4 shows the new version and step 5 shows the old data.

| Result | |
|---|---|
| Date / Tester | |
| Outcome | |

---

## UAT-BOARD-04: The database refuses what breaks its rules

**As** the owner of the data, **I want** the rules to hold whatever the page does, **so that** nobody can enter nonsense.

**Given** the board is running with the data of the scenarios above.

| Step | Action | Expected result |
|---|---|---|
| 1 | On **Trucks**, add unit `T-201` again | A red notice says that the unit is not unique (`UNIQUE constraint failed: trucks.unit`); nothing is added |
| 2 | On **Loads**, set the truck of **L-2005** to **T-105** (out of service) | A red notice says that truck is out of service and cannot take a load; L-2005 stays **Open** |
| 3 | On **Loads**, set the truck of **L-2005** to **T-103**, so it is assigned. On **Trucks**, set T-103 to **Out of service** | A red notice says the truck has a load on it: deliver the load first; T-103 stays as it was |
| 4 | Deliver L-2005. Then set T-103 to **Out of service** | It works: the load is delivered first |
| 5 | Switch to another tab | The notice is gone |

**Passes when** steps 1 to 3 are refused with those messages and step 4 works.

| Result | |
|---|---|
| Date / Tester | |
| Outcome | |

---

## UAT-BOARD-05: Deleting the container keeps the data; deleting the volume ends it

**As** a person who cleans up, **I want** to know what is kept, **so that** I delete only what I mean to.

**Given** the board is running with the data of the scenarios above.

| Step | Action | Expected result |
|---|---|---|
| 1 | `docker rm -f board` | The container is gone (`docker ps -a` does not list `board`); `docker volume ls` still lists `board-data` |
| 2 | Run the command of UAT-BOARD-01 step 1 again | A container id is printed |
| 3 | Open the board; click **Data** | T-201 is there; **Started** has gone up by one |
| 4 | `docker rm -f board && docker volume rm board-data` | Both are removed |
| 5 | Run the command of UAT-BOARD-01 step 1 again; open the board; click **Data** | The six sample trucks only; **Started** says **1 time**; T-201 is gone |

**Passes when** step 3 shows the old data and step 5 shows a fresh start.

| Result | |
|---|---|
| Date / Tester | |
| Outcome | |

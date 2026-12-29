# Fleet board (Java)

A small Spring Boot app that keeps made-up trucks in a SQLite file. It is a test application for the **Java** type of
[VCP Lite](https://github.com/thomasgpeters/Visual-Control-Plane): deploy it from GitHub, and check that what it keeps
survives a stop, a start and a new version.

| | |
|---|---|
| Build | Maven (`pom.xml`); `mvn package` makes one runnable jar |
| Start | `java -jar` (VCP does it) |
| Port | `PORT` (VCP sets it to the port in step 2; 8081 by default) |
| Data | `DATA_DIR` (`/data` in VCP, a volume that is kept), the file `app.db`; `./data` when run by hand |

The page lists six sample trucks and lets you add one. Its last line shows the database file, how many times the program has
started and how many trucks there are: that is how you see that the data survived.

Run it by hand: `mvn package && java -jar target/fleet-board-java-1.0.0.jar` (port 8081).

Licence: MIT (`LICENSE`). Made-up data only.

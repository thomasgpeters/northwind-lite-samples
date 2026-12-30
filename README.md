# Northwind Lite samples

The sample applications for [VCP Lite](https://github.com/thomasgpeters/Visual-Control-Plane), in one repository. Each folder is a small,
complete application with made-up data only; each has its own README and licence. Deploy one to see how its type is put together,
or copy it and start your own app from it.

| Folder | Stack | Port | What it shows |
|---|---|---|---|
| `northwind-python` | Python, Flask, SQLite | 8000 | The Northwind order desk: stock rules in the database, multi-page app |
| `northwind-swift` | Swift, Vapor, SQLite | 8082 | The same order desk in server-side Swift |
| `northwind-php` | PHP, SQLite | 8083 | The same order desk in plain PHP with Composer |
| `fleet-board-lite` | C++, Wt, SQLite | 8090 | Trucks, drivers and loads in one C++ program built with CMake |
| `fleet-board-py` | Python, Flask, SQLite | 8000 | A list of trucks; how a Python app is started and keeps its data |
| `fleet-board-java` | Java, Spring Boot, SQLite | 8081 | A list of trucks built by Maven into one jar |
| `fleet-map-demo` | Vite, React, TypeScript | 4173 | Made-up trucks on a map; a front end with no back end |

The three Northwind samples do the same job with the same pages, API and database rules (`conformance.py` in each checks 26 things),
so you can see what changes from one language to the next, and what does not.

## Deploying a sample from this repository

1. In VCP Lite, open **Deploy App** and enter the repository `thomasgpeters/northwind-lite-samples`.
2. VCP shows the samples as buttons. Click one: VCP fills in the folder and the name, and finds the type and the port.
3. Click **Deploy**, then **Open App**.

If your VCP Lite has no **Folder (optional)** field, it is an older version: update it first.

**Without GitHub:** click **Code**, **Download ZIP**, open the folder, and compress the folder of one sample. In **Deploy App**, choose
**App file** and that `.zip`. The ending `.vcpapp` works too: it is the same kind of file.

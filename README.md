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

A sample is a folder, and VCP Lite deploys from the root of a repository. Until the wizard has a "folder in the repository" field
(VCP backlog L27), deploy from the sample's own repository (`thomasgpeters/<folder>`), which stays until then. Or download this
repository, open the folder, and zip it to a `.vcpapp` file for **In an app file on this computer**.

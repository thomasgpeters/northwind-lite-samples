// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
// A test of the database layer on its own: no Wt, no web page. It checks what the board promises:
// the rules, and that the data is still there when the file is opened again.
#include "../src/Database.h"

#include <cstdlib>
#include <filesystem>
#include <iostream>

namespace {
int failures = 0;

void check(bool ok, const std::string& what) {
    std::cout << (ok ? "PASS  " : "FAIL  ") << what << "\n";
    if (!ok) ++failures;
}

Truck truckNamed(Database& db, const std::string& unit) {
    for (const auto& t : db.trucks()) if (t.unit == unit) return t;
    return {};
}
Load loadNamed(Database& db, const std::string& ref) {
    for (const auto& l : db.loads()) if (l.reference == ref) return l;
    return {};
}
} // namespace

int main() {
    namespace fs = std::filesystem;
    const fs::path dir = fs::temp_directory_path() / ("fleet-board-test-" + std::to_string(std::rand()));
    fs::remove_all(dir);

    {
        Database db(dir.string());
        const DatabaseInfo i = db.info();
        check(i.trucks == 6 && i.drivers == 5 && i.loads == 6, "the first start fills the made-up sample data");
        check(i.startCount == 1, "the first start is counted");
        check(fs::exists(dir / "app.db"), "the data is in a file called app.db in the data folder");

        check(db.addTruck("T-200", "Test Truck").empty(), "a truck can be added");
        check(!db.addTruck("T-200", "Again").empty(), "the same unit twice is refused");
        check(!db.addTruck("   ", "No unit").empty(), "a truck needs a unit");
        check(!db.setTruckStatus(truckNamed(db, "T-200").id, "broken").empty(), "an unknown status is refused");

        check(db.addLoad("L-3001", "Austin, TX", "Waco, TX").empty(), "a load can be added; it starts open");
        const Load fresh = loadNamed(db, "L-3001");
        check(fresh.status == "open" && fresh.truckId == 0, "a new load is open and has no truck");

        const Truck oos = truckNamed(db, "T-105");
        const std::string refused = db.assignLoad(fresh.id, oos.id);
        check(refused.find("out of service") != std::string::npos, "rule: a truck out of service takes no load (" + refused + ")");

        const Truck ok = truckNamed(db, "T-103");
        check(db.assignLoad(fresh.id, ok.id).empty(), "a load can be assigned to a truck that is available");
        check(loadNamed(db, "L-3001").status == "assigned", "...and then it is assigned");

        const std::string stop = db.setTruckStatus(ok.id, "out_of_service");
        check(stop.find("load on it") != std::string::npos, "rule: a truck with a load cannot go out of service (" + stop + ")");

        check(db.deliverLoad(fresh.id).empty(), "an assigned load can be delivered");
        const std::string again = db.assignLoad(fresh.id, truckNamed(db, "T-102").id);
        check(again.find("delivered") != std::string::npos, "rule: a delivered load cannot be changed (" + again + ")");
        check(!db.deliverLoad(loadNamed(db, "L-2004").id).empty(), "an open load cannot be delivered");

        check(db.setTruckStatus(ok.id, "out_of_service").empty(), "once its load is delivered the truck can go out of service");
        check(db.addDriver("Test Driver", "555-0199").empty(), "a driver can be added");
        const auto drivers = db.drivers();
        check(db.setDriverTruck(drivers.front().id, truckNamed(db, "T-106").id).empty(), "a driver can be given a truck");
        check(!db.setDriverTruck(drivers.front().id, 9999).empty(), "a truck that does not exist is refused");
    }

    {
        Database db(dir.string());   // the same folder, opened again: a restart
        const DatabaseInfo i = db.info();
        check(i.startCount == 2, "persistence: the second start is counted (" + std::to_string(i.startCount) + ")");
        check(i.trucks == 7 && i.loads == 7 && i.drivers == 6, "persistence: what was added is still there");
        check(truckNamed(db, "T-200").id != 0, "persistence: the truck added before the restart is there");
        check(loadNamed(db, "L-3001").status == "delivered", "persistence: the load is still delivered");
    }

    {
        // Deleting sample data must not bring it back at the next start.
        { Database db(dir.string()); }
        Database db(dir.string());
        check(db.info().trucks == 7, "the sample data goes in once: a third start adds nothing");
        check(db.info().startCount == 4, "the start count keeps counting (" + std::to_string(db.info().startCount) + ")");
    }

    fs::remove_all(dir);
    std::cout << (failures == 0 ? "All passed\n" : "Failures: " + std::to_string(failures) + "\n");
    return failures == 0 ? 0 : 1;
}

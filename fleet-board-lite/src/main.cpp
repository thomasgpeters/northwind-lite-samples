// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: GPL-2.0-only
// Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE).
#include "BoardApp.h"
#include "Database.h"

#include <Wt/WServer.h>

#include <cstdlib>
#include <iostream>
#include <memory>

// Reads DATA_DIR (default ./data; the container sets /data) and starts the web server with the
// usual Wt options, for example:  web --docroot docroot --http-address 0.0.0.0 --http-port 8080
int main(int argc, char** argv) {
    const char* dir = std::getenv("DATA_DIR");
    const std::string dataDir = (dir && *dir) ? dir : "./data";
    try {
        Database db(dataDir);
        std::cerr << "fleet-board: database " << db.path() << "\n";
        return Wt::WRun(argc, argv, [&db](const Wt::WEnvironment& env) {
            return std::make_unique<BoardApp>(env, db);
        });
    } catch (const std::exception& e) {
        std::cerr << "fleet-board: " << e.what() << "\n";
        return 1;
    }
}

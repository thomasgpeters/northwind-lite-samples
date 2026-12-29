// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
#pragma once

#include "Fleet.h"

#include <mutex>
#include <string>
#include <vector>

struct sqlite3;

// The fleet board's SQLite file, used directly (no middleware). One connection for the whole
// process, guarded by a mutex: the web sessions run on several threads.
//
// Every change returns an error text: empty means it worked. The rules live in the database itself
// (CHECK constraints and triggers), so no screen can break them; the text is SQLite's own message.
class Database {
public:
    // Opens (and, the first time, creates and fills) the file `dir`/app.db. Throws std::runtime_error
    // if the folder or the file cannot be used.
    explicit Database(const std::string& dir);
    ~Database();
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;

    DatabaseInfo info();

    std::vector<Truck> trucks();
    std::vector<Driver> drivers();
    std::vector<Load> loads();

    std::string addTruck(const std::string& unit, const std::string& makeModel);
    std::string setTruckStatus(int truckId, const std::string& status);
    std::string addDriver(const std::string& name, const std::string& phone);
    std::string setDriverTruck(int driverId, int truckId);   // truckId 0 = none
    std::string addLoad(const std::string& reference, const std::string& origin, const std::string& destination);
    std::string assignLoad(int loadId, int truckId);          // truckId 0 = back to open
    std::string deliverLoad(int loadId);

    const std::string& path() const { return path_; }

private:
    std::string exec(const std::string& sql);
    std::string run(const std::string& sql, const std::vector<std::string>& args);
    void migrate();
    void seed();
    void noteStart();
    std::string meta(const std::string& key);
    void setMeta(const std::string& key, const std::string& value);
    int count(const std::string& table);

    sqlite3* db_ = nullptr;
    std::string path_;
    std::mutex mutex_;
};

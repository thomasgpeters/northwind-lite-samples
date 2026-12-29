// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
#pragma once

#include <string>

// The things the board keeps. Plain data: no Wt, no SQLite.

struct Truck {
    int id = 0;
    std::string unit;
    std::string makeModel;
    std::string status;   // available | in_service | out_of_service
};

struct Driver {
    int id = 0;
    std::string name;
    std::string phone;
    int truckId = 0;      // 0 = no truck
};

struct Load {
    int id = 0;
    std::string reference;
    std::string origin;
    std::string destination;
    std::string status;   // open | assigned | delivered
    int truckId = 0;      // 0 = not assigned
};

// What the Data tab shows, to make persistence visible.
struct DatabaseInfo {
    std::string path;
    long long sizeBytes = 0;
    std::string createdAt;
    int startCount = 0;
    std::string lastStart;
    int trucks = 0;
    int drivers = 0;
    int loads = 0;
};

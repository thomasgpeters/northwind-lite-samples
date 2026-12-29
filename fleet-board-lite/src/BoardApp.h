// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: GPL-2.0-only
// Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE).
#pragma once

#include "Database.h"

#include <Wt/WApplication.h>

namespace Wt {
class WContainerWidget;
class WTable;
class WTabWidget;
class WText;
}

// The page. It shows what the database holds and sends changes to it; the rules are in the database.
class BoardApp : public Wt::WApplication {
public:
    BoardApp(const Wt::WEnvironment& env, Database& db);

private:
    void buildTrucks(Wt::WContainerWidget* page);
    void buildDrivers(Wt::WContainerWidget* page);
    void buildLoads(Wt::WContainerWidget* page);
    void buildData(Wt::WContainerWidget* page);

    void refreshAll();
    void refreshTrucks();
    void refreshDrivers();
    void refreshLoads();
    void refreshData();

    // Shows the text of a refused change, or clears the notice when `error` is empty.
    void report(const std::string& error, const std::string& done = "");

    Database& db_;
    Wt::WText* notice_ = nullptr;
    Wt::WTable* trucksTable_ = nullptr;
    Wt::WTable* driversTable_ = nullptr;
    Wt::WTable* loadsTable_ = nullptr;
    Wt::WContainerWidget* dataBox_ = nullptr;
};

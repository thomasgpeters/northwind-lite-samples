// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: GPL-2.0-only
// Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE).
#include "BoardApp.h"

#include "ThemePicker.h"

#include <Wt/WBootstrap5Theme.h>
#include <Wt/WComboBox.h>
#include <Wt/WContainerWidget.h>
#include <Wt/WLineEdit.h>
#include <Wt/WPushButton.h>
#include <Wt/WTable.h>
#include <Wt/WTabWidget.h>
#include <Wt/WText.h>

#include <string>
#include <vector>

namespace {

struct StatusName { const char* code; const char* label; };
const StatusName kTruckStatuses[] = {
    {"available", "Available"}, {"in_service", "In service"}, {"out_of_service", "Out of service"},
};

std::string statusLabel(const std::string& code) {
    if (code == "open") return "Open";
    if (code == "assigned") return "Assigned";
    if (code == "delivered") return "Delivered";
    return code;
}

void headerRow(Wt::WTable* table, const std::vector<std::string>& names) {
    table->setHeaderCount(1);
    for (std::size_t i = 0; i < names.size(); ++i)
        table->elementAt(0, static_cast<int>(i))->addNew<Wt::WText>(names[i]);
}

std::string formatSize(long long bytes) {
    if (bytes < 1024) return std::to_string(bytes) + " bytes";
    if (bytes < 1024 * 1024) return std::to_string(bytes / 1024) + " KB";
    return std::to_string(bytes / (1024 * 1024)) + " MB";
}

Wt::WLineEdit* field(Wt::WContainerWidget* row, const std::string& placeholder, const char* width) {
    auto* edit = row->addNew<Wt::WLineEdit>();
    edit->setPlaceholderText(placeholder);
    edit->addStyleClass("form-control form-control-sm board-field");
    edit->setWidth(Wt::WLength(width));
    return edit;
}

Wt::WPushButton* addButton(Wt::WContainerWidget* row, const std::string& label) {
    auto* button = row->addNew<Wt::WPushButton>(label);
    button->addStyleClass("btn btn-primary btn-sm");
    return button;
}

Wt::WTable* newTable(Wt::WContainerWidget* page) {
    auto* table = page->addNew<Wt::WTable>();
    table->addStyleClass("table table-sm board-table");
    return table;
}

Wt::WContainerWidget* newForm(Wt::WContainerWidget* page) {
    auto* form = page->addNew<Wt::WContainerWidget>();
    form->addStyleClass("board-form");
    return form;
}

// A drop-down of trucks, with a first entry for "none". Selects `current` (0 = none).
Wt::WComboBox* truckChooser(Wt::WTableCell* cell, const std::vector<Truck>& trucks, const std::string& none, int current) {
    auto* combo = cell->addNew<Wt::WComboBox>();
    combo->addStyleClass("form-select form-select-sm");
    combo->addItem(none);
    int selected = 0;
    int index = 1;
    for (const auto& t : trucks) {
        combo->addItem(t.unit);
        if (t.id == current) selected = index;
        ++index;
    }
    combo->setCurrentIndex(selected);
    return combo;
}

int truckAt(const std::vector<Truck>& trucks, int comboIndex) {
    return comboIndex <= 0 || comboIndex > static_cast<int>(trucks.size()) ? 0 : trucks[comboIndex - 1].id;
}

std::string unitOf(const std::vector<Truck>& trucks, int id) {
    for (const auto& t : trucks) if (t.id == id) return t.unit;
    return "";
}

} // namespace

BoardApp::BoardApp(const Wt::WEnvironment& env, Database& db) : Wt::WApplication(env), db_(db) {
    setTitle("Fleet board");
    setTheme(std::make_shared<Wt::WBootstrap5Theme>());
    useStyleSheet("css/board.css");

    auto* bar = root()->addNew<Wt::WContainerWidget>();
    bar->addStyleClass("board-bar");
    bar->addNew<Wt::WText>("Fleet board")->addStyleClass("board-brand");
    bar->addNew<Wt::WText>("made-up data")->addStyleClass("board-tag");
    bar->addNew<ThemePicker>();

    auto* page = root()->addNew<Wt::WContainerWidget>();
    page->addStyleClass("board-page");
    notice_ = page->addNew<Wt::WText>();
    notice_->hide();

    auto* tabs = page->addNew<Wt::WTabWidget>();
    auto addPage = [tabs](const std::string& label) {
        auto content = std::make_unique<Wt::WContainerWidget>();
        auto* raw = content.get();
        tabs->addTab(std::move(content), label);
        return raw;
    };
    buildTrucks(addPage("Trucks"));
    buildDrivers(addPage("Drivers"));
    buildLoads(addPage("Loads"));
    buildData(addPage("Data"));
    tabs->currentChanged().connect([this](int) {
        report("");   // a notice belongs to the tab where it was made
        refreshAll();
    });

    refreshAll();
}

void BoardApp::report(const std::string& error, const std::string& done) {
    if (!error.empty()) {
        notice_->setText(error);
        notice_->setStyleClass("board-notice board-notice-error alert alert-danger");
        notice_->show();
    } else if (!done.empty()) {
        notice_->setText(done);
        notice_->setStyleClass("board-notice board-notice-ok alert alert-success");
        notice_->show();
    } else {
        notice_->hide();
    }
}

void BoardApp::refreshAll() {
    refreshTrucks();
    refreshDrivers();
    refreshLoads();
    refreshData();
}

// ---- Trucks -------------------------------------------------------------------------------------

void BoardApp::buildTrucks(Wt::WContainerWidget* page) {
    trucksTable_ = newTable(page);
    auto* form = newForm(page);
    auto* unit = field(form, "Unit, e.g. T-201", "9em");
    auto* model = field(form, "Make and model", "14em");
    addButton(form, "Add truck")->clicked().connect([this, unit, model] {
        const std::string error = db_.addTruck(unit->text().toUTF8(), model->text().toUTF8());
        report(error, "Truck added");
        if (error.empty()) { unit->setText(""); model->setText(""); }
        refreshAll();
    });
}

void BoardApp::refreshTrucks() {
    trucksTable_->clear();
    headerRow(trucksTable_, {"Unit", "Make and model", "Status"});
    int row = 1;
    for (const auto& t : db_.trucks()) {
        trucksTable_->elementAt(row, 0)->addNew<Wt::WText>(t.unit);
        trucksTable_->elementAt(row, 1)->addNew<Wt::WText>(t.makeModel);
        auto* combo = trucksTable_->elementAt(row, 2)->addNew<Wt::WComboBox>();
        combo->addStyleClass("form-select form-select-sm");
        int index = 0;
        for (const auto& s : kTruckStatuses) {
            combo->addItem(s.label);
            if (t.status == s.code) combo->setCurrentIndex(index);
            ++index;
        }
        combo->changed().connect([this, id = t.id, combo] {
            report(db_.setTruckStatus(id, kTruckStatuses[combo->currentIndex()].code), "Status changed");
            refreshAll();
        });
        ++row;
    }
}

// ---- Drivers ------------------------------------------------------------------------------------

void BoardApp::buildDrivers(Wt::WContainerWidget* page) {
    driversTable_ = newTable(page);
    auto* form = newForm(page);
    auto* name = field(form, "Name", "12em");
    auto* phone = field(form, "Phone", "9em");
    addButton(form, "Add driver")->clicked().connect([this, name, phone] {
        const std::string error = db_.addDriver(name->text().toUTF8(), phone->text().toUTF8());
        report(error, "Driver added");
        if (error.empty()) { name->setText(""); phone->setText(""); }
        refreshAll();
    });
}

void BoardApp::refreshDrivers() {
    driversTable_->clear();
    headerRow(driversTable_, {"Name", "Phone", "Truck"});
    const auto trucks = db_.trucks();
    int row = 1;
    for (const auto& d : db_.drivers()) {
        driversTable_->elementAt(row, 0)->addNew<Wt::WText>(d.name);
        driversTable_->elementAt(row, 1)->addNew<Wt::WText>(d.phone);
        auto* combo = truckChooser(driversTable_->elementAt(row, 2), trucks, "No truck", d.truckId);
        combo->changed().connect([this, id = d.id, trucks, combo] {
            report(db_.setDriverTruck(id, truckAt(trucks, combo->currentIndex())), "Truck changed");
            refreshAll();
        });
        ++row;
    }
}

// ---- Loads --------------------------------------------------------------------------------------

void BoardApp::buildLoads(Wt::WContainerWidget* page) {
    loadsTable_ = newTable(page);
    auto* form = newForm(page);
    auto* reference = field(form, "Reference, e.g. L-3001", "10em");
    auto* origin = field(form, "From", "11em");
    auto* destination = field(form, "To", "11em");
    addButton(form, "Add load")->clicked().connect([this, reference, origin, destination] {
        const std::string error = db_.addLoad(reference->text().toUTF8(), origin->text().toUTF8(),
                                              destination->text().toUTF8());
        report(error, "Load added");
        if (error.empty()) { reference->setText(""); origin->setText(""); destination->setText(""); }
        refreshAll();
    });
}

void BoardApp::refreshLoads() {
    loadsTable_->clear();
    headerRow(loadsTable_, {"Reference", "From", "To", "Status", "Truck", ""});
    const auto trucks = db_.trucks();
    int row = 1;
    for (const auto& l : db_.loads()) {
        loadsTable_->elementAt(row, 0)->addNew<Wt::WText>(l.reference);
        loadsTable_->elementAt(row, 1)->addNew<Wt::WText>(l.origin);
        loadsTable_->elementAt(row, 2)->addNew<Wt::WText>(l.destination);
        loadsTable_->elementAt(row, 3)->addNew<Wt::WText>(statusLabel(l.status))
            ->addStyleClass("board-status board-status-" + l.status);
        if (l.status == "delivered") {
            loadsTable_->elementAt(row, 4)->addNew<Wt::WText>(unitOf(trucks, l.truckId));
        } else {
            auto* combo = truckChooser(loadsTable_->elementAt(row, 4), trucks, "Not assigned", l.truckId);
            combo->changed().connect([this, id = l.id, trucks, combo] {
                report(db_.assignLoad(id, truckAt(trucks, combo->currentIndex())), "Load updated");
                refreshAll();
            });
        }
        if (l.status == "assigned") {
            auto* deliver = loadsTable_->elementAt(row, 5)->addNew<Wt::WPushButton>("Deliver");
            deliver->addStyleClass("btn btn-outline-primary btn-sm");
            deliver->clicked().connect([this, id = l.id] {
                report(db_.deliverLoad(id), "Load delivered");
                refreshAll();
            });
        }
        ++row;
    }
}

// ---- Data ---------------------------------------------------------------------------------------

void BoardApp::buildData(Wt::WContainerWidget* page) {
    dataBox_ = page->addNew<Wt::WContainerWidget>();
    dataBox_->addStyleClass("board-data");
}

void BoardApp::refreshData() {
    dataBox_->clear();
    const DatabaseInfo i = db_.info();
    auto* table = dataBox_->addNew<Wt::WTable>();
    table->addStyleClass("table table-sm board-table");
    int row = 0;
    auto line = [&](const std::string& label, const std::string& value) {
        table->elementAt(row, 0)->addNew<Wt::WText>(label)->addStyleClass("board-label");
        table->elementAt(row, 1)->addNew<Wt::WText>(value);
        ++row;
    };
    line("Database file", i.path);
    line("Size", formatSize(i.sizeBytes));
    line("Created", i.createdAt + " (UTC)");
    line("Started", std::to_string(i.startCount) + (i.startCount == 1 ? " time" : " times"));
    line("Last start", i.lastStart + " (UTC)");
    line("Rows", std::to_string(i.trucks) + " trucks, " + std::to_string(i.drivers) + " drivers, " +
                     std::to_string(i.loads) + " loads");
    dataBox_->addNew<Wt::WText>(
        "The database is one SQLite file inside this program's container. If its folder is a volume, "
        "stopping, starting or deploying the application again keeps everything on this page. "
        "The start count goes up each time the program starts, and the sample data is loaded only once.")
        ->addStyleClass("board-hint");
}

// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
#include "Database.h"

#include <sqlite3.h>

#include <filesystem>
#include <stdexcept>

namespace {

// One statement, finalized when it goes out of scope.
class Statement {
public:
    Statement(sqlite3* db, const std::string& sql) : db_(db) {
        if (sqlite3_prepare_v2(db, sql.c_str(), -1, &stmt_, nullptr) != SQLITE_OK)
            error_ = sqlite3_errmsg(db);
    }
    ~Statement() { if (stmt_) sqlite3_finalize(stmt_); }
    Statement(const Statement&) = delete;
    Statement& operator=(const Statement&) = delete;

    bool ok() const { return stmt_ != nullptr; }
    const std::string& error() const { return error_; }

    void bind(int index, const std::string& text) {
        sqlite3_bind_text(stmt_, index, text.c_str(), -1, SQLITE_TRANSIENT);
    }

    bool row() { return sqlite3_step(stmt_) == SQLITE_ROW; }
    // Runs a statement that returns no rows. Returns SQLite's message, or "" when it worked.
    std::string done() {
        const int rc = sqlite3_step(stmt_);
        if (rc == SQLITE_DONE || rc == SQLITE_ROW) return "";
        return sqlite3_errmsg(db_);
    }

    std::string text(int col) const {
        const unsigned char* t = sqlite3_column_text(stmt_, col);
        return t ? reinterpret_cast<const char*>(t) : "";
    }
    int integer(int col) const { return sqlite3_column_int(stmt_, col); }
    long long integer64(int col) const { return sqlite3_column_int64(stmt_, col); }

private:
    sqlite3* db_;
    sqlite3_stmt* stmt_ = nullptr;
    std::string error_;
};

// The rules are here, in the database, so that every screen and every tool obeys them.
const char* kSchema = R"SQL(
CREATE TABLE IF NOT EXISTS app_meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trucks (
    id         INTEGER PRIMARY KEY,
    unit       TEXT NOT NULL UNIQUE CHECK (length(trim(unit)) > 0),
    make_model TEXT NOT NULL,
    status     TEXT NOT NULL DEFAULT 'available'
               CHECK (status IN ('available', 'in_service', 'out_of_service'))
);

CREATE TABLE IF NOT EXISTS drivers (
    id       INTEGER PRIMARY KEY,
    name     TEXT NOT NULL CHECK (length(trim(name)) > 0),
    phone    TEXT NOT NULL DEFAULT '',
    truck_id INTEGER REFERENCES trucks(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS loads (
    id          INTEGER PRIMARY KEY,
    reference   TEXT NOT NULL UNIQUE CHECK (length(trim(reference)) > 0),
    origin      TEXT NOT NULL,
    destination TEXT NOT NULL,
    status      TEXT NOT NULL DEFAULT 'open'
                CHECK (status IN ('open', 'assigned', 'delivered')),
    truck_id    INTEGER REFERENCES trucks(id),
    created_at  TEXT NOT NULL DEFAULT (datetime('now')),
    -- an open load has no truck; a load that is assigned or delivered has one
    CHECK ((status = 'open' AND truck_id IS NULL) OR (status <> 'open' AND truck_id IS NOT NULL))
);

-- Rule: a truck that is out of service takes no load.
CREATE TRIGGER IF NOT EXISTS loads_not_out_of_service_insert
BEFORE INSERT ON loads
WHEN NEW.truck_id IS NOT NULL
 AND (SELECT status FROM trucks WHERE id = NEW.truck_id) = 'out_of_service'
BEGIN
    SELECT RAISE(ABORT, 'That truck is out of service and cannot take a load');
END;

CREATE TRIGGER IF NOT EXISTS loads_not_out_of_service_update
BEFORE UPDATE OF truck_id ON loads
WHEN NEW.truck_id IS NOT NULL
 AND (SELECT status FROM trucks WHERE id = NEW.truck_id) = 'out_of_service'
BEGIN
    SELECT RAISE(ABORT, 'That truck is out of service and cannot take a load');
END;

-- Rule: a truck cannot go out of service while it has a load that is not yet delivered.
CREATE TRIGGER IF NOT EXISTS trucks_not_out_of_service_with_load
BEFORE UPDATE OF status ON trucks
WHEN NEW.status = 'out_of_service'
 AND EXISTS (SELECT 1 FROM loads WHERE truck_id = NEW.id AND status = 'assigned')
BEGIN
    SELECT RAISE(ABORT, 'That truck has a load on it: deliver the load first');
END;

-- Rule: a delivered load stays as it was.
CREATE TRIGGER IF NOT EXISTS loads_delivered_is_final
BEFORE UPDATE ON loads
WHEN OLD.status = 'delivered'
BEGIN
    SELECT RAISE(ABORT, 'A delivered load cannot be changed');
END;
)SQL";

// Made-up data: public city names, invented units, drivers and references.
const char* kSeed = R"SQL(
INSERT INTO trucks (unit, make_model, status) VALUES
    ('T-101', 'Freightliner Cascadia', 'in_service'),
    ('T-102', 'Kenworth T680',         'available'),
    ('T-103', 'Peterbilt 579',         'available'),
    ('T-104', 'Volvo VNL 860',         'in_service'),
    ('T-105', 'International LT',      'out_of_service'),
    ('T-106', 'Mack Anthem',           'available');
INSERT INTO drivers (name, phone, truck_id) VALUES
    ('Alex Rivera',   '555-0101', 1),
    ('Sam Okafor',    '555-0102', 4),
    ('Jordan Lee',    '555-0103', NULL),
    ('Casey Morgan',  '555-0104', 2),
    ('Riley Nguyen',  '555-0105', NULL);
INSERT INTO loads (reference, origin, destination, status, truck_id) VALUES
    ('L-2001', 'Houston, TX',     'Dallas, TX',        'assigned',  1),
    ('L-2002', 'San Antonio, TX', 'Laredo, TX',        'assigned',  4),
    ('L-2003', 'Corpus Christi, TX', 'Houston, TX',    'delivered', 2),
    ('L-2004', 'Dallas, TX',      'Oklahoma City, OK', 'open',      NULL),
    ('L-2005', 'Beaumont, TX',    'Lafayette, LA',     'open',      NULL),
    ('L-2006', 'Austin, TX',      'San Antonio, TX',   'open',      NULL);
)SQL";

std::string nullable(int id) { return id > 0 ? std::to_string(id) : ""; }

} // namespace

Database::Database(const std::string& dir) {
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    if (ec) throw std::runtime_error("The data folder " + dir + " cannot be used: " + ec.message());
    path_ = (std::filesystem::path(dir) / "app.db").string();

    if (sqlite3_open(path_.c_str(), &db_) != SQLITE_OK) {
        const std::string why = db_ ? sqlite3_errmsg(db_) : "out of memory";
        if (db_) sqlite3_close(db_);
        db_ = nullptr;
        throw std::runtime_error("The database " + path_ + " cannot be opened: " + why);
    }
    sqlite3_busy_timeout(db_, 5000);
    exec("PRAGMA foreign_keys = ON");
    // The default (rollback journal) mode, on purpose: after each change the data is in app.db alone, so a copy of
    // that one file is a complete backup. WAL mode keeps recent changes in app.db-wal beside it.
    migrate();
    seed();
    noteStart();
}

Database::~Database() {
    if (db_) sqlite3_close(db_);
}

std::string Database::exec(const std::string& sql) {
    char* error = nullptr;
    if (sqlite3_exec(db_, sql.c_str(), nullptr, nullptr, &error) != SQLITE_OK) {
        std::string message = error ? error : "unknown error";
        sqlite3_free(error);
        return message;
    }
    return "";
}

void Database::migrate() {
    const std::string error = exec(kSchema);
    if (!error.empty()) throw std::runtime_error("The database schema could not be set up: " + error);
}

std::string Database::meta(const std::string& key) {
    Statement s(db_, "SELECT value FROM app_meta WHERE key = ?");
    s.bind(1, key);
    return s.row() ? s.text(0) : "";
}

void Database::setMeta(const std::string& key, const std::string& value) {
    Statement s(db_, "INSERT INTO app_meta (key, value) VALUES (?, ?) "
                     "ON CONFLICT(key) DO UPDATE SET value = excluded.value");
    s.bind(1, key);
    s.bind(2, value);
    s.done();
}

// The sample data goes in once, in the life of the file. If someone deletes a row, the next start
// must not bring it back: that is what makes the persistence visible.
void Database::seed() {
    if (!meta("seeded_at").empty()) return;
    const std::string error = exec(std::string("BEGIN;") + kSeed + "COMMIT;");
    if (!error.empty()) {
        exec("ROLLBACK");
        throw std::runtime_error("The sample data could not be loaded: " + error);
    }
    Statement now(db_, "SELECT datetime('now')");
    now.row();
    const std::string stamp = now.text(0);
    setMeta("seeded_at", stamp);
    setMeta("created_at", stamp);
}

void Database::noteStart() {
    const int starts = meta("start_count").empty() ? 0 : std::stoi(meta("start_count"));
    setMeta("start_count", std::to_string(starts + 1));
    Statement now(db_, "SELECT datetime('now')");
    now.row();
    setMeta("last_start", now.text(0));
}

int Database::count(const std::string& table) {
    Statement s(db_, "SELECT count(*) FROM " + table);   // table names come from this file only
    return s.row() ? s.integer(0) : 0;
}

DatabaseInfo Database::info() {
    std::lock_guard<std::mutex> lock(mutex_);
    DatabaseInfo i;
    i.path = path_;
    std::error_code ec;
    const auto size = std::filesystem::file_size(path_, ec);
    i.sizeBytes = ec ? 0 : static_cast<long long>(size);
    i.createdAt = meta("created_at");
    i.startCount = meta("start_count").empty() ? 0 : std::stoi(meta("start_count"));
    i.lastStart = meta("last_start");
    i.trucks = count("trucks");
    i.drivers = count("drivers");
    i.loads = count("loads");
    return i;
}

std::vector<Truck> Database::trucks() {
    std::lock_guard<std::mutex> lock(mutex_);
    std::vector<Truck> out;
    Statement s(db_, "SELECT id, unit, make_model, status FROM trucks ORDER BY unit");
    while (s.row()) out.push_back({s.integer(0), s.text(1), s.text(2), s.text(3)});
    return out;
}

std::vector<Driver> Database::drivers() {
    std::lock_guard<std::mutex> lock(mutex_);
    std::vector<Driver> out;
    Statement s(db_, "SELECT id, name, phone, COALESCE(truck_id, 0) FROM drivers ORDER BY name");
    while (s.row()) out.push_back({s.integer(0), s.text(1), s.text(2), s.integer(3)});
    return out;
}

std::vector<Load> Database::loads() {
    std::lock_guard<std::mutex> lock(mutex_);
    std::vector<Load> out;
    Statement s(db_, "SELECT id, reference, origin, destination, status, COALESCE(truck_id, 0) "
                     "FROM loads ORDER BY reference");
    while (s.row()) out.push_back({s.integer(0), s.text(1), s.text(2), s.text(3), s.text(4), s.integer(5)});
    return out;
}

// Runs one change. An empty text means it worked; otherwise it is SQLite's own message, which for a rule
// is the sentence written in the trigger.
std::string Database::run(const std::string& sql, const std::vector<std::string>& args) {
    std::lock_guard<std::mutex> lock(mutex_);
    Statement s(db_, sql);
    if (!s.ok()) return s.error();
    int index = 1;
    for (const auto& arg : args) s.bind(index++, arg);
    const std::string error = s.done();
    if (!error.empty()) return error;
    // An UPDATE that matched no row (an id that is not there, a load that is not assigned) is not a success
    if (sql.compare(0, 6, "UPDATE") == 0 && sqlite3_changes(db_) == 0) return "Nothing was changed";
    return "";
}

std::string Database::addTruck(const std::string& unit, const std::string& makeModel) {
    return run("INSERT INTO trucks (unit, make_model) VALUES (trim(?), trim(?))", {unit, makeModel});
}

std::string Database::setTruckStatus(int truckId, const std::string& status) {
    return run("UPDATE trucks SET status = ? WHERE id = ?", {status, std::to_string(truckId)});
}

std::string Database::addDriver(const std::string& name, const std::string& phone) {
    return run("INSERT INTO drivers (name, phone) VALUES (trim(?), trim(?))", {name, phone});
}

std::string Database::setDriverTruck(int driverId, int truckId) {
    // NULLIF turns the empty text of "no truck" into NULL
    return run("UPDATE drivers SET truck_id = NULLIF(?, '') WHERE id = ?", {nullable(truckId), std::to_string(driverId)});
}

std::string Database::addLoad(const std::string& reference, const std::string& origin, const std::string& destination) {
    return run("INSERT INTO loads (reference, origin, destination) VALUES (trim(?), trim(?), trim(?))",
               {reference, origin, destination});
}

std::string Database::assignLoad(int loadId, int truckId) {
    return run("UPDATE loads SET truck_id = NULLIF(?, ''), status = CASE WHEN ? = '' THEN 'open' ELSE 'assigned' END "
               "WHERE id = ?",
               {nullable(truckId), nullable(truckId), std::to_string(loadId)});
}

std::string Database::deliverLoad(int loadId) {
    return run("UPDATE loads SET status = 'delivered' WHERE id = ? AND status = 'assigned'", {std::to_string(loadId)});
}

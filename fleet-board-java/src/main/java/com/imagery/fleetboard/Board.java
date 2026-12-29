// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
package com.imagery.fleetboard;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import javax.sql.DataSource;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

/** The trucks, the sample that is loaded once, and the count of starts. */
@Component
public class Board {
    private static final String[][] SAMPLE = {
        {"T-101", "Freightliner Cascadia"}, {"T-102", "Kenworth T680"}, {"T-103", "Peterbilt 579"},
        {"T-104", "Volvo VNL 860"}, {"T-105", "International LT"}, {"T-106", "Mack Anthem"}};

    private final JdbcTemplate db;
    private final Path file;

    public Board() throws Exception {
        final Path dir = Path.of(System.getenv().getOrDefault("DATA_DIR", "data"));
        Files.createDirectories(dir);
        file = dir.resolve("app.db");
        final DataSource source = new DriverManagerDataSource("jdbc:sqlite:" + file);
        db = new JdbcTemplate(source);
        db.execute("CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
        db.execute("CREATE TABLE IF NOT EXISTS trucks (id INTEGER PRIMARY KEY, "
                 + "unit TEXT NOT NULL UNIQUE CHECK (length(trim(unit)) > 0), model TEXT NOT NULL DEFAULT '', "
                 + "status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out_of_service')))");
        final Integer seeded = db.queryForObject("SELECT count(*) FROM app_meta WHERE key = 'seeded'", Integer.class);
        if (seeded != null && seeded == 0) {
            for (String[] t : SAMPLE) db.update("INSERT INTO trucks (unit, model) VALUES (?, ?)", t[0], t[1]);
            db.update("INSERT INTO app_meta VALUES ('seeded', datetime('now'))");
        }
        db.update("INSERT INTO app_meta VALUES ('starts', '1') "
                + "ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1");
    }

    /** True when the truck was added. */
    public boolean add(String unit, String model) {
        try {
            db.update("INSERT INTO trucks (unit, model) VALUES (?, ?)", unit.trim(), model.trim());
            return true;
        } catch (DataAccessException e) {
            return false;                                   // empty, or already there
        }
    }

    public String page(String notice) {
        final List<Map<String, Object>> trucks = db.queryForList("SELECT unit, model, status FROM trucks ORDER BY unit");
        final String starts = db.queryForObject("SELECT value FROM app_meta WHERE key = 'starts'", String.class);
        final StringBuilder h = new StringBuilder();
        h.append("<!doctype html><html lang='en'><head><meta charset='utf-8'>"
               + "<meta name='viewport' content='width=device-width, initial-scale=1'><title>Fleet board (Java)</title>"
               + "<link rel='stylesheet' href='/bootstrap.min.css'></head>"
               + "<body class='container py-4'><h1 class='h3'>Fleet board <small class='text-muted'>Java, Spring Boot and SQLite</small></h1>");
        if (!notice.isEmpty()) h.append("<div class='alert alert-info py-2' id='notice'>").append(HtmlUtils.htmlEscape(notice)).append("</div>");
        h.append("<table class='table table-sm' id='trucks'><thead><tr><th>Unit</th><th>Make and model</th><th>Status</th></tr></thead><tbody>");
        for (Map<String, Object> t : trucks)
            h.append("<tr><td>").append(HtmlUtils.htmlEscape(String.valueOf(t.get("unit")))).append("</td><td>")
             .append(HtmlUtils.htmlEscape(String.valueOf(t.get("model")))).append("</td><td>")
             .append(HtmlUtils.htmlEscape(String.valueOf(t.get("status")))).append("</td></tr>");
        h.append("</tbody></table><form method='post' action='/trucks' class='row g-2 mb-4'>"
               + "<div class='col-auto'><input name='unit' class='form-control' placeholder='Unit, e.g. T-201' required></div>"
               + "<div class='col-auto'><input name='model' class='form-control' placeholder='Make and model'></div>"
               + "<div class='col-auto'><button class='btn btn-primary'>Add truck</button></div></form>");
        h.append("<p class='text-muted small' id='data'>Database file ").append(HtmlUtils.htmlEscape(file.toString()))
         .append(" · started ").append(starts).append(" time").append("1".equals(starts) ? "" : "s")
         .append(" · ").append(trucks.size()).append(" trucks</p></body></html>");
        return h.toString();
    }
}

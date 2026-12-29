// Copyright (c) 2026 Imagery Business Systems, LLC.
// SPDX-License-Identifier: MIT
package com.imagery.fleetboard;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Fleet board (Java): a small Spring Boot app that keeps made-up trucks in a SQLite file.
 * A test application for VCP Lite's Java type. It follows the Lite conventions: it listens on PORT and keeps
 * everything in the folder DATA_DIR (VCP's volume: /data; ./data when run by hand).
 */
@SpringBootApplication
public class FleetBoardApplication {
    public static void main(String[] args) {
        SpringApplication.run(FleetBoardApplication.class, args);
    }
}

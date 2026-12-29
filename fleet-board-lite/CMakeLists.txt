# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
cmake_minimum_required(VERSION 3.16)
project(fleet-board-lite CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(SQLite3 REQUIRED)

# The database layer has no Wt in it: it builds and is tested on its own.
add_library(board_db STATIC src/Database.cpp)
target_link_libraries(board_db PUBLIC SQLite::SQLite3)
find_package(Threads REQUIRED)
target_link_libraries(board_db PUBLIC Threads::Threads)

enable_testing()
add_executable(database_test tests/database_test.cpp)
target_link_libraries(database_test PRIVATE board_db)
add_test(NAME database COMMAND database_test)

option(BOARD_BUILD_WEB "Build the web program (needs Wt)" ON)
if(BOARD_BUILD_WEB)
    find_package(Wt REQUIRED COMPONENTS Wt HTTP)
    add_executable(web src/main.cpp src/BoardApp.cpp src/ThemePicker.cpp)
    target_link_libraries(web PRIVATE board_db Wt::Wt Wt::HTTP)
endif()

#!/usr/bin/env bash
# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
# Runs the board from a build folder. Usage: ./run.sh [build-folder]   (default: build)
# Settings: PORT (default 8080), DATA_DIR (default ./data), WT_PREFIX (where Wt is installed).
set -euo pipefail
cd "$(dirname "$0")"
BUILD="${1:-build}"
WT_PREFIX="${WT_PREFIX:-/usr/local}"
# Wt's own files (its Bootstrap, scripts) have to be in the docroot, under resources/
[ -e docroot/resources ] || ln -s "${WT_PREFIX}/share/Wt/resources" docroot/resources
export LD_LIBRARY_PATH="${WT_PREFIX}/lib:${LD_LIBRARY_PATH:-}"
exec "${BUILD}/web" --docroot docroot --approot . -c wt_config.xml \
     --http-address 0.0.0.0 --http-port "${PORT:-8080}"

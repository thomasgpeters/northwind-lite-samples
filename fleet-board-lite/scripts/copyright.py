#!/usr/bin/env python3
# Copyright (c) 2026 Imagery Business Systems, LLC.
# SPDX-License-Identifier: MIT
"""Puts the right licence notice on every source file, and checks it is there.

    scripts/copyright.py --check     list files with a missing or wrong notice (exit 1 if any)
    scripts/copyright.py --apply     fix them

Two notices, by location (see NOTICE):
  * the web application, which is linked with Wt (src/main.cpp, src/app/, src/ui/): GPL-2.0-only;
  * everything else (engine, connectors, installer, scripts, schema, themes, browser scripts): MIT.

Only files git tracks are considered. A file whose first lines carry someone else's copyright is left exactly as it is.
Formats that cannot hold a comment (JSON, PDF) and prose (Markdown) are out of scope.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

HOLDER = "Imagery Business Systems, LLC"
YEAR = "2026"

GPL = [f"Copyright (c) {YEAR} {HOLDER}.", "SPDX-License-Identifier: GPL-2.0-only",
       "Linked with Wt: distributed under GPL-2.0-only with the OpenSSL exception (see LICENSE and NOTICE)."]
MIT = [f"Copyright (c) {YEAR} {HOLDER}.", "SPDX-License-Identifier: MIT"]

# Per-repository settings live in scripts/copyright.json (all keys optional):
#   gpl_prefixes / gpl_files   code that is GPL-2.0-only even though it does not include Wt itself
#   mit_prefixes / mit_files   code that is MIT even though it includes Wt (rare)
#   skip_prefixes / skip_files third-party or generated files this tool must not touch
# A source file that includes <Wt/...> is GPL-2.0-only; everything else is MIT.
CONFIG_PATH = Path(__file__).with_name("copyright.json")
CONFIG = json.loads(CONFIG_PATH.read_text()) if CONFIG_PATH.exists() else {}


def cfg(key):
    return tuple(CONFIG.get(key, []))


WT_INCLUDE = re.compile(r'^\s*#\s*include\s*[<"]Wt/', re.M)

SLASH = {".c", ".cpp", ".h", ".hpp", ".ts", ".tsx"}
HASH = {".py", ".sh", ".cmake", ".service"}
HASH_NAMES = {"CMakeLists.txt"}
DASH = {".sql"}
BLOCK = {".css"}


def notice_lines(path: Path, text: str = ""):
    posix = path.as_posix()
    if posix in cfg("mit_files") or posix.startswith(cfg("mit_prefixes")):
        return MIT
    if posix in cfg("gpl_files") or posix.startswith(cfg("gpl_prefixes")) or WT_INCLUDE.search(text):
        return GPL
    return MIT


def render(path: Path, text: str = ""):
    """The exact header text for this file, or None if it cannot hold a comment."""
    ext, name = path.suffix, path.name
    lines = notice_lines(path, text)
    if ext in SLASH or ext == ".js":
        return "".join(f"// {l}\n" for l in lines)
    if ext in HASH or name in HASH_NAMES:
        return "".join(f"# {l}\n" for l in lines)
    if ext in DASH:
        return "".join(f"-- {l}\n" for l in lines)
    if ext in BLOCK:
        return "".join(f"/* {l} */\n" for l in lines)
    return None


def tracked_files():
    out = subprocess.run(["git", "ls-files"], capture_output=True, text=True, check=True).stdout
    return [Path(p) for p in out.splitlines()]


def body_after_shebang(text: str):
    if text.startswith("#!"):
        first, _, rest = text.partition("\n")
        return first + "\n", rest
    return "", text


def classify(text: str, header: str) -> str:
    """'ok', 'missing', 'wrong' (ours, but not the header this file should have),
    or 'foreign' (someone else's notice: leave it alone)."""
    _, rest = body_after_shebang(text)
    if rest.startswith(header):
        return "ok"
    head = "\n".join(text.splitlines()[:30]).lower()
    if HOLDER.lower() in head:
        return "wrong"
    if "copyright" in head or "public domain" in head or "permission is hereby" in head:
        return "foreign"
    return "missing"


def fix(text: str, header: str, state: str) -> str:
    shebang, rest = body_after_shebang(text)
    if state == "wrong":
        # Drop the old header: the leading comment lines that carry our notice.
        lines = rest.splitlines(keepends=True)
        if lines and lines[0].lstrip().startswith("/*") and "copyright" in lines[0].lower() and "*/" not in lines[0]:
            # our notice was the first line of a longer block comment: keep the block, drop only the notice line
            lines[0] = "/*\n"
            if len(lines) > 1 and lines[1].strip() == "*":
                lines.pop(1)
            return shebang + header + "".join(lines)
        while lines and ("copyright" in lines[0].lower() or "spdx-license" in lines[0].lower()):
            lines.pop(0)
        rest = "".join(lines)
    return shebang + header + rest


def main(argv):
    if len(argv) != 2 or argv[1] not in ("--check", "--apply"):
        print(__doc__)
        return 2
    apply = argv[1] == "--apply"
    problems = []
    for path in tracked_files():
        posix = path.as_posix()
        if not path.is_file() or posix in cfg("skip_files") or posix.startswith(cfg("skip_prefixes")):
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        header = render(path, text)
        if header is None:
            continue
        state = classify(text, header)
        if state in ("ok", "foreign"):
            continue
        problems.append((state, path))
        if apply:
            path.write_text(fix(text, header, state), encoding="utf-8")
    verb = "fixed" if apply else "needs fixing"
    for state, path in problems:
        print(f"  {verb} ({state}): {path}")
    print(f"{len(problems)} file(s) {verb}.")
    return 0 if (apply or not problems) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))

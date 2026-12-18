#!/usr/bin/env python3
"""Assemble the static site into _site/ for Cloudflare Workers Static Assets.

This mirrors the published file set of .github/workflows/pages.yml:
only the portal pages, assets, data, i18n, LICENSE and NOTICE.md are copied.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

from build_journal import build as build_journal

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "_site"

PAGES = (
    "index.html",
    "clients.html",
    "w2in.html",
    "pads.html",
    "downloads.html",
    "developers.html",
    "about.html",
    "404.html",
    "418.html",
)
DIRECTORIES = ("assets", "i18n", "data")
ROOT_FILES = ("LICENSE", "NOTICE.md")


def main() -> int:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)

    for name in PAGES:
        shutil.copy2(ROOT / name, OUT / name)
    for name in DIRECTORIES:
        shutil.copytree(ROOT / name, OUT / name)
    for name in ROOT_FILES:
        shutil.copy2(ROOT / name, OUT / name)

    # Kept in the repository as the source vector, but not published.
    (OUT / "assets" / "icons" / "wingrdpass.xml").unlink(missing_ok=True)
    (OUT / ".nojekyll").touch()

    build_journal(ROOT / "journal", OUT)

    count = sum(1 for path in OUT.rglob("*") if path.is_file())
    print(f"assembled {OUT} ({count} files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

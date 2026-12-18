#!/usr/bin/env python3
"""Assemble the static site into _site/ for Cloudflare Workers Static Assets.

This mirrors the published file set of .github/workflows/pages.yml:
only the portal pages, assets, data, i18n, LICENSE and NOTICE.md are copied.
The Journal is generated from journal/; admin/ is included only with
--with-admin (after Cloudflare Access is configured).
"""
from __future__ import annotations

import argparse
import re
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
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--with-admin", action="store_true", help="include the Access-protected admin assets")
    parser.add_argument("--base-path", default="/", help="public base path used by the 404 page (default: /)")
    args = parser.parse_args()
    base_path = args.base_path.strip() or "/"
    if not base_path.startswith("/"):
        base_path = "/" + base_path
    if not base_path.endswith("/"):
        base_path += "/"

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

    not_found = OUT / "404.html"
    text = not_found.read_text(encoding="utf-8")

    def prefix_url(match: re.Match) -> str:
        attr, value = match.group(1), match.group(2)
        if value.startswith(("#", "/", "//", "http://", "https://", "mailto:", "data:")):
            return match.group(0)
        return f'{attr}="{base_path}{value}"'

    not_found.write_text(re.sub(r'(href|src)="([^"]+)"', prefix_url, text), encoding="utf-8")

    build_journal(ROOT / "journal", OUT)
    if args.with_admin:
        admin = ROOT / "admin"
        if not admin.is_dir():
            print("error: admin/ is missing", file=sys.stderr)
            return 1
        shutil.copytree(admin, OUT / "admin")

    count = sum(1 for path in OUT.rglob("*") if path.is_file())
    print(f"assembled {OUT} ({count} files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

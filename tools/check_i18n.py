#!/usr/bin/env python3
"""Check that every translatable key in the HTML and generated sources exists in i18n/en.json.

Japanese is written inline in the HTML; English lives in i18n/en.json.
This script reports missing translations and unused English entries.

Usage:
    python tools/check_i18n.py
"""
from __future__ import annotations

import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EN_FILE = ROOT / "i18n" / "en.json"
DYNAMIC_KEYS = {"release.stable", "release.prerelease"}
SCRIPT_PATTERNS = (
    (ROOT / "tools" / "build_journal.py", re.compile(r'["\']((?:journal|admin|meta)\.[A-Za-z0-9.]+)["\']')),
    (ROOT / "admin" / "admin.js", re.compile(r'\bt\(\s*["\']([^"\']+)["\']')),
)


class KeyCollector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.keys: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        for name in ("data-i18n", "data-i18n-html"):
            if values.get(name):
                self.keys.add(values[name])
        for pair in (values.get("data-i18n-attr") or "").split(";"):
            if ":" in pair:
                key = pair.split(":", 1)[1].strip()
                if key:
                    self.keys.add(key)


def main() -> int:
    if not EN_FILE.exists():
        print("error: i18n/en.json is missing", file=sys.stderr)
        return 1
    english = json.loads(EN_FILE.read_text(encoding="utf-8"))

    used: set[str] = set()
    html_files = sorted(ROOT.glob("*.html")) + sorted((ROOT / "admin").glob("*.html"))
    for path in html_files:
        collector = KeyCollector()
        collector.feed(path.read_text(encoding="utf-8"))
        used |= collector.keys
    for path, pattern in SCRIPT_PATTERNS:
        if path.exists():
            used |= set(pattern.findall(path.read_text(encoding="utf-8")))

    missing = sorted(used - set(english))
    unused = sorted(set(english) - used - DYNAMIC_KEYS)

    for key in missing:
        print(f"error: missing English translation for {key!r}")
    for key in unused:
        print(f"warning: unused English translation {key!r}")
    print(f"checked {len(used)} keys: {len(missing)} missing, {len(unused)} unused")
    return 1 if missing else 0


if __name__ == "__main__":
    raise SystemExit(main())

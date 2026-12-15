#!/usr/bin/env python3
"""Check internal links, fragments and referenced local files in the portal.

Usage:
    python tools/check_links.py
    python tools/check_links.py --external

Local checks always run. --external additionally checks http(s) links with a
short timeout; blocked or rate-limited hosts are reported as warnings.
"""
from __future__ import annotations

import argparse
import sys
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML_FILES = sorted(ROOT.glob("*.html"))
CHECKED_ATTRS = {"href", "src"}


class Collector(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.links: list[str] = []
        self.ids: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if values.get("id"):
            self.ids.add(values["id"])
        for attr in CHECKED_ATTRS:
            value = values.get(attr)
            if value:
                self.links.append(value)


def parse(path: Path) -> Collector:
    parser = Collector()
    parser.feed(path.read_text(encoding="utf-8"))
    return parser


def is_external(value: str) -> bool:
    return value.startswith(("http://", "https://"))


def skip(value: str) -> bool:
    return value.startswith(("mailto:", "tel:", "javascript:", "data:")) or value.strip() == ""


def check_external(url: str, cache: dict[str, str]) -> str | None:
    if url in cache:
        return cache[url]
    request = urllib.request.Request(
        url,
        method="HEAD",
        headers={"User-Agent": "Mozilla/5.0 (compatible; W2IN-Family-link-checker)"},
    )
    result = None
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            if response.status >= 400:
                result = f"HTTP {response.status}"
    except urllib.error.HTTPError as error:
        if error.code == 405:  # HEAD not allowed
            try:
                request = urllib.request.Request(
                    url, headers={"User-Agent": "Mozilla/5.0 (compatible; W2IN-Family-link-checker)"}
                )
                with urllib.request.urlopen(request, timeout=12) as response:
                    if response.status >= 400:
                        result = f"HTTP {response.status}"
            except Exception as inner:  # noqa: BLE001 - report, do not crash
                result = str(inner)
        elif error.code in (403, 429):
            result = f"blocked (HTTP {error.code}) - warning"
        else:
            result = f"HTTP {error.code}"
    except Exception as error:  # noqa: BLE001 - network errors are reported
        result = str(error)
    cache[url] = result
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--external", action="store_true", help="also check http(s) links")
    args = parser.parse_args()

    parsed = {path: parse(path) for path in HTML_FILES}
    errors: list[str] = []
    warnings: list[str] = []
    checked = 0
    external_cache: dict[str, str] = {}

    for path, collector in parsed.items():
        for raw in collector.links:
            if skip(raw):
                continue
            checked += 1
            link = urllib.parse.urlsplit(raw)
            if link.scheme in ("http", "https"):
                if not args.external:
                    continue
                message = check_external(raw, external_cache)
                if message:
                    (warnings if "warning" in message else errors).append(f"{path.name}: {raw} -> {message}")
                continue
            if link.scheme not in ("", "file"):
                warnings.append(f"{path.name}: unsupported link scheme in {raw!r}")
                continue
            target_path = (path.parent / urllib.parse.unquote(link.path)).resolve() if link.path else path
            if not target_path.exists():
                errors.append(f"{path.name}: missing target {raw!r}")
                continue
            if link.fragment and target_path.suffix.lower() == ".html":
                ids = parsed[target_path].ids if target_path in parsed else parse(target_path).ids
                if link.fragment not in ids:
                    errors.append(f"{path.name}: missing fragment #{link.fragment} in {raw!r}")

    for warning in sorted(set(warnings)):
        print(f"warning: {warning}")
    for error in sorted(set(errors)):
        print(f"error: {error}")
    print(f"checked {checked} links in {len(HTML_FILES)} HTML files: {len(errors)} errors, {len(warnings)} warnings")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())

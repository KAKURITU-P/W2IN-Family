#!/usr/bin/env python3
"""Refresh data/releases.json from the GitHub Releases API.

The portal itself never calls the GitHub API at runtime: this script is run
by a maintainer and the resulting JSON is committed. That keeps rate limits
and network failures out of the visitor's browser.

Usage:
    python tools/update_releases.py
    python tools/update_releases.py --dry-run

Optional:
    GITHUB_TOKEN   raises the API rate limit for this process only.
                   Never put a token in the site's JavaScript or HTML.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "releases.json"
OWNER = "KAKURITU-P"
REPOSITORIES = [
    "WingRDP",
    "SWingRDP",
    "W2In",
    "W2In-Pads",
    "WingRDPad-VN",
    "WingRDPad-FX",
    "WingRDPass",
]


def api_get(url: str) -> list[dict]:
    request = urllib.request.Request(
        url,
        headers={
            "Accept": "application/vnd.github+json",
            "User-Agent": "W2IN-Family-portal-updater",
            "X-GitHub-Api-Version": "2022-11-28",
        },
    )
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        request.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(request, timeout=20) as response:
        return json.load(response)


def summarize(release: dict) -> dict:
    return {
        "tag": release["tag_name"],
        "name": release.get("name") or release["tag_name"],
        "publishedAt": (release.get("published_at") or "")[:10],
        "assets": [asset["name"] for asset in release.get("assets", [])],
    }


def version_key(tag: str) -> tuple:
    """Sort simple release tags such as v1.1.5 or V1.0.1 without extra deps."""
    value = tag.strip().lstrip("vV")
    main, _, pre = value.partition("-")
    numbers = []
    for part in main.split("."):
        try:
            numbers.append(int(part))
        except ValueError:
            numbers.append(0)
    while len(numbers) < 3:
        numbers.append(0)
    return (tuple(numbers), 0 if pre else 1, pre)


def rate_limit_hint(error: urllib.error.HTTPError) -> str:
    reset = error.headers.get("X-RateLimit-Reset") if error.headers else None
    if reset and reset.isdigit():
        when = datetime.fromtimestamp(int(reset), tz=timezone.utc)
        return f"GitHub API rate limit reached; resets at {when.isoformat()}."
    return "GitHub API request was rejected (HTTP %s)." % error.code


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="print the result without writing")
    args = parser.parse_args()

    if DATA_FILE.exists():
        existing = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    else:
        existing = {"repositories": {}}

    repositories = dict(existing.get("repositories", {}))
    failures: list[str] = []

    for repo in REPOSITORIES:
        url = f"https://api.github.com/repos/{OWNER}/{repo}/releases?per_page=30"
        try:
            releases = api_get(url)
        except urllib.error.HTTPError as error:
            if error.code in (403, 429):
                print(f"warning: {repo}: {rate_limit_hint(error)}", file=sys.stderr)
            else:
                print(f"warning: {repo}: HTTP {error.code}; keeping previous data.", file=sys.stderr)
            failures.append(repo)
            continue
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            print(f"warning: {repo}: {error}; keeping previous data.", file=sys.stderr)
            failures.append(repo)
            continue

        published = [release for release in releases if not release.get("draft")]
        stable = next((release for release in published if not release.get("prerelease")), None)
        prerelease = next((release for release in published if release.get("prerelease")), None)
        if stable and prerelease and version_key(prerelease["tag_name"]) <= version_key(stable["tag_name"]):
            print(f"{repo}: pre-release {prerelease['tag_name']} is not newer than stable {stable['tag_name']}; keeping stable only")
            prerelease = None

        repositories[repo] = {
            "url": f"https://github.com/{OWNER}/{repo}",
            "releases": f"https://github.com/{OWNER}/{repo}/releases",
            "stable": summarize(stable) if stable else None,
            "prerelease": summarize(prerelease) if prerelease else None,
        }
        state = repositories[repo]["stable"] or repositories[repo]["prerelease"]
        print(f"{repo}: {state['tag'] if state else 'no releases'}")

    result = {
        "checkedAt": datetime.now(timezone.utc).date().isoformat(),
        "source": "GitHub Releases",
        "repositories": dict(sorted(repositories.items())),
    }
    text = json.dumps(result, ensure_ascii=False, indent=2) + "\n"

    if args.dry_run:
        print(text)
    else:
        DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
        DATA_FILE.write_text(text, encoding="utf-8")
        print(f"wrote {DATA_FILE.relative_to(ROOT)}")

    if failures:
        print("Some repositories kept their previous data: " + ", ".join(failures), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

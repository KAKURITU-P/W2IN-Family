#!/usr/bin/env python3
"""Refresh data/releases.json from the GitHub Releases API.

The portal never calls the GitHub API at runtime: GitHub Actions (or a
maintainer) runs this script and commits the resulting JSON. A failed API
request leaves the previous file untouched.

Usage:
    python tools/update_releases.py
    python tools/update_releases.py --dry-run

Environment:
    GITHUB_TOKEN   Optional. Raises the API rate limit for this process only.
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
API_ROOT = "https://api.github.com"
OWNER = "KAKURITU-P"

# Only products published on the portal. Do not add unlisted products
# automatically.
REPOSITORIES = (
    "WingRDP",
    "SWingRDP",
    "W2In",
    "W2In-Pads",
    "EasyW2IN",
    "WingRDPad-VN",
    "WingRDPad-FX",
    "WingRDPass",
)


def api_get(url: str) -> object:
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


def fetch_latest(repo: str) -> dict | None:
    """Return GitHub's designated latest stable release, or None if there is none."""
    url = f"{API_ROOT}/repos/{OWNER}/{repo}/releases/latest"
    try:
        release = api_get(url)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise
    if not isinstance(release, dict):
        raise ValueError("latest release response is not an object")
    return release


def fetch_releases(repo: str) -> list[dict]:
    url = f"{API_ROOT}/repos/{OWNER}/{repo}/releases?per_page=100"
    releases = api_get(url)
    if not isinstance(releases, list):
        raise ValueError("releases response is not a list")
    return releases


def release_date(value: object) -> str:
    if not isinstance(value, str) or not value:
        raise ValueError("published_at is missing")
    try:
        moment = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as error:
        raise ValueError(f"published_at is not ISO 8601: {value!r}") from error
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).date().isoformat()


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


def summarize(release: dict, *, prerelease: bool) -> dict:
    if not isinstance(release, dict):
        raise ValueError("release is not an object")
    if release.get("draft"):
        raise ValueError("draft release cannot be published")
    if bool(release.get("prerelease")) != prerelease:
        raise ValueError(f"expected prerelease={prerelease}")

    tag = release.get("tag_name")
    if not isinstance(tag, str) or not tag.strip():
        raise ValueError("tag_name is missing")
    tag = tag.strip()

    name = release.get("name")
    name = name.strip() if isinstance(name, str) and name.strip() else tag

    assets = set()
    raw_assets = release.get("assets") or []
    if not isinstance(raw_assets, list):
        raise ValueError("assets is not a list")
    for asset in raw_assets:
        if not isinstance(asset, dict):
            raise ValueError("asset is not an object")
        asset_name = asset.get("name")
        if not isinstance(asset_name, str) or not asset_name.strip():
            raise ValueError("asset name is missing")
        if asset.get("state") not in (None, "uploaded"):
            continue
        assets.add(asset_name.strip())

    return {
        "tag": tag,
        "name": name,
        "publishedAt": release_date(release.get("published_at")),
        "assets": sorted(assets, key=str.casefold),
    }


def select_prerelease(releases: list[dict]) -> dict | None:
    """Pick the newest published pre-release; drafts are ignored."""
    candidates = [
        release
        for release in releases
        if isinstance(release, dict)
        and not release.get("draft")
        and release.get("prerelease")
    ]
    if not candidates:
        return None

    def sort_key(release: dict) -> tuple:
        try:
            published = release_date(release.get("published_at"))
        except ValueError:
            published = ""
        tag = release.get("tag_name")
        return (published, version_key(tag if isinstance(tag, str) else ""))

    return max(candidates, key=sort_key)


def repository_entry(repo: str, latest: dict | None, releases: list[dict]) -> dict:
    stable = summarize(latest, prerelease=False) if latest is not None else None
    candidate = select_prerelease(releases)
    prerelease = summarize(candidate, prerelease=True) if candidate is not None else None
    if stable and prerelease and version_key(prerelease["tag"]) <= version_key(stable["tag"]):
        print(
            f"{repo}: pre-release {prerelease['tag']} is not newer than "
            f"stable {stable['tag']}; keeping stable only"
        )
        prerelease = None
    return {
        "url": f"https://github.com/{OWNER}/{repo}",
        "releases": f"https://github.com/{OWNER}/{repo}/releases",
        "stable": stable,
        "prerelease": prerelease,
    }


def validate_release(release: dict) -> None:
    if not isinstance(release, dict):
        raise ValueError("release is not an object")
    if set(release) != {"tag", "name", "publishedAt", "assets"}:
        raise ValueError("release has unexpected fields")
    if not isinstance(release["tag"], str) or not release["tag"]:
        raise ValueError("release tag is missing")
    if not isinstance(release["name"], str) or not release["name"]:
        raise ValueError(f"{release['tag']}: release name is missing")
    try:
        datetime.strptime(release["publishedAt"], "%Y-%m-%d")
    except (TypeError, ValueError) as error:
        raise ValueError(f"{release['tag']}: publishedAt is not a date") from error
    assets = release["assets"]
    if not isinstance(assets, list) or not all(isinstance(item, str) and item for item in assets):
        raise ValueError(f"{release['tag']}: assets are invalid")
    if len(set(assets)) != len(assets):
        raise ValueError(f"{release['tag']}: duplicate asset names")
    if assets != sorted(assets, key=str.casefold):
        raise ValueError(f"{release['tag']}: assets are not sorted")


def validate_result(result: dict, *, require_all: bool = True) -> None:
    """Reject malformed generated data before it replaces the published file."""
    if not isinstance(result, dict):
        raise ValueError("result is not an object")
    if set(result) != {"checkedAt", "source", "repositories"}:
        raise ValueError("result has unexpected fields")
    if result["source"] != "GitHub Releases":
        raise ValueError("unexpected source")
    try:
        datetime.strptime(result["checkedAt"], "%Y-%m-%d")
    except (TypeError, ValueError) as error:
        raise ValueError("checkedAt is not a date") from error

    repositories = result["repositories"]
    if not isinstance(repositories, dict):
        raise ValueError("repositories is not an object")
    if require_all:
        if set(repositories) != set(REPOSITORIES):
            raise ValueError("repositories do not match the published product list")
    elif not set(repositories) <= set(REPOSITORIES):
        raise ValueError("repositories contain an unlisted product")
    if list(repositories) != sorted(repositories):
        raise ValueError("repositories are not sorted")

    for repo in repositories:
        entry = repositories[repo]
        if not isinstance(entry, dict):
            raise ValueError(f"{repo}: entry is not an object")
        if set(entry) != {"url", "releases", "stable", "prerelease"}:
            raise ValueError(f"{repo}: entry has unexpected fields")
        expected_url = f"https://github.com/{OWNER}/{repo}"
        if entry["url"] != expected_url:
            raise ValueError(f"{repo}: unexpected repository URL")
        if entry["releases"] != expected_url + "/releases":
            raise ValueError(f"{repo}: unexpected releases URL")
        for channel in ("stable", "prerelease"):
            if entry[channel] is not None:
                validate_release(entry[channel])
        if entry["stable"] and entry["prerelease"]:
            if version_key(entry["prerelease"]["tag"]) <= version_key(entry["stable"]["tag"]):
                raise ValueError(f"{repo}: pre-release is not newer than stable")


def load_existing() -> dict | None:
    if not DATA_FILE.exists():
        return None
    try:
        data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
        validate_result(data, require_all=False)
    except (OSError, ValueError) as error:
        raise ValueError(f"{DATA_FILE}: {error}") from error
    return data


def rate_limit_hint(error: urllib.error.HTTPError) -> str:
    reset = error.headers.get("X-RateLimit-Reset") if error.headers else None
    if reset and reset.isdigit():
        when = datetime.fromtimestamp(int(reset), tz=timezone.utc)
        return f"GitHub API rate limit reached; resets at {when.isoformat()}."
    return f"GitHub API request was rejected (HTTP {error.code})."


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="print the result without writing")
    args = parser.parse_args()

    try:
        existing = load_existing()
    except ValueError as error:
        print(f"error: {error}; refusing to overwrite", file=sys.stderr)
        return 1

    fetched: dict[str, dict] = {}
    failures: list[str] = []

    for repo in REPOSITORIES:
        try:
            latest = fetch_latest(repo)
            releases = fetch_releases(repo)
            fetched[repo] = repository_entry(repo, latest, releases)
            state = fetched[repo]["stable"] or fetched[repo]["prerelease"]
            print(f"{repo}: {state['tag'] if state else 'no releases'}")
        except urllib.error.HTTPError as error:
            if error.code in (403, 429):
                print(f"warning: {repo}: {rate_limit_hint(error)} Keeping previous data.", file=sys.stderr)
            else:
                print(f"warning: {repo}: HTTP {error.code}; keeping previous data.", file=sys.stderr)
            failures.append(repo)
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as error:
            print(f"warning: {repo}: {error}; keeping previous data.", file=sys.stderr)
            failures.append(repo)

    if failures:
        print(
            "error: could not refresh " + ", ".join(failures) + "; nothing was written.",
            file=sys.stderr,
        )
        return 1

    if existing is not None and fetched == existing["repositories"]:
        print("no changes")
        return 0

    result = {
        "checkedAt": datetime.now(timezone.utc).date().isoformat(),
        "source": "GitHub Releases",
        "repositories": dict(sorted(fetched.items())),
    }
    try:
        validate_result(result)
    except ValueError as error:
        print(f"error: generated data is invalid ({error}); nothing was written.", file=sys.stderr)
        return 1

    text = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    if args.dry_run:
        print(text)
        return 0

    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    DATA_FILE.write_text(text, encoding="utf-8")
    try:
        shown = DATA_FILE.relative_to(ROOT)
    except ValueError:
        shown = DATA_FILE
    print(f"wrote {shown}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Tests for the GitHub Releases updater (tools/update_releases.py)."""
from __future__ import annotations

import contextlib
import io
import json
import sys
import tempfile
import unittest
import urllib.error
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import update_releases as updater  # noqa: E402


def release(
    tag: str,
    *,
    prerelease: bool = False,
    draft: bool = False,
    published: str = "2026-12-15T12:00:00Z",
    assets: tuple = ("app.apk",),
    name: str | None = None,
) -> dict:
    return {
        "tag_name": tag,
        "name": name if name is not None else f"{tag} release",
        "draft": draft,
        "prerelease": prerelease,
        "published_at": published,
        "assets": [{"name": asset, "state": "uploaded"} for asset in assets],
    }


def empty_repositories() -> dict:
    return {
        repo: {
            "url": f"https://github.com/KAKURITU-P/{repo}",
            "releases": f"https://github.com/KAKURITU-P/{repo}/releases",
            "stable": None,
            "prerelease": None,
        }
        for repo in updater.REPOSITORIES
    }


class UpdateReleasesTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.data_file = Path(self.temp.name) / "releases.json"
        patcher = mock.patch.object(updater, "DATA_FILE", self.data_file)
        patcher.start()
        self.addCleanup(patcher.stop)

    def write_data(self, repositories: dict | None = None, checked: str = "2026-12-01") -> str:
        data = {
            "checkedAt": checked,
            "source": "GitHub Releases",
            "repositories": dict(sorted((repositories or empty_repositories()).items())),
        }
        updater.validate_result(data)
        text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        self.data_file.write_text(text, encoding="utf-8")
        return text

    def run_main(self, latest: dict, releases: dict, argv: list[str] | None = None):
        def get_latest(repo: str):
            value = latest.get(repo)
            if isinstance(value, Exception):
                raise value
            return value

        def get_releases(repo: str):
            value = releases.get(repo, [])
            if isinstance(value, Exception):
                raise value
            return value

        stdout = io.StringIO()
        stderr = io.StringIO()
        with (
            mock.patch.object(updater, "fetch_latest", side_effect=get_latest),
            mock.patch.object(updater, "fetch_releases", side_effect=get_releases),
            mock.patch.object(sys, "argv", argv or ["update_releases.py"]),
            contextlib.redirect_stdout(stdout),
            contextlib.redirect_stderr(stderr),
        ):
            code = updater.main()
        return code, stdout.getvalue(), stderr.getvalue()

    def test_uses_latest_and_newest_newer_prerelease(self) -> None:
        self.write_data()
        latest = {"SWingRDP": release("v1.1.6")}
        releases = {
            "SWingRDP": [
                release("v9.9.9-draft", prerelease=True, draft=True),
                release("v1.2.0-beta", prerelease=True, published="2026-12-14T00:00:00Z"),
                release("v1.1.6", published="2026-12-15T00:00:00Z"),
                release("v1.1.5", prerelease=True, published="2026-12-13T00:00:00Z"),
            ]
        }

        code, _, _ = self.run_main(latest, releases)

        self.assertEqual(code, 0)
        data = json.loads(self.data_file.read_text(encoding="utf-8"))
        entry = data["repositories"]["SWingRDP"]
        self.assertEqual(entry["stable"]["tag"], "v1.1.6")
        self.assertEqual(entry["prerelease"]["tag"], "v1.2.0-beta")
        self.assertEqual(
            data["checkedAt"], datetime.now(timezone.utc).date().isoformat()
        )

    def test_stable_is_the_latest_endpoint_not_the_list(self) -> None:
        entry = updater.repository_entry(
            "WingRDP", release("v1.4.2"), [release("v1.5.4")]
        )
        self.assertEqual(entry["stable"]["tag"], "v1.4.2")

    def test_older_prerelease_is_dropped(self) -> None:
        self.write_data()
        latest = {"WingRDP": release("v1.5.4")}
        releases = {"WingRDP": [release("v1.5.3", prerelease=True)]}

        code, stdout, _ = self.run_main(latest, releases)

        self.assertEqual(code, 0)
        entry = json.loads(self.data_file.read_text(encoding="utf-8"))["repositories"]["WingRDP"]
        self.assertIsNone(entry["prerelease"])
        self.assertIn("keeping stable only", stdout)

    def test_no_releases_is_a_success(self) -> None:
        repositories = empty_repositories()
        repositories["WingRDP"]["stable"] = {
            "tag": "v0.0.1",
            "name": "WingRDP v0.0.1",
            "publishedAt": "2026-01-01",
            "assets": [],
        }
        self.write_data(repositories)

        code, stdout, _ = self.run_main({}, {})

        self.assertEqual(code, 0)
        data = json.loads(self.data_file.read_text(encoding="utf-8"))
        for entry in data["repositories"].values():
            self.assertIsNone(entry["stable"])
            self.assertIsNone(entry["prerelease"])
        self.assertIn("no releases", stdout)

    def test_failure_keeps_previous_file(self) -> None:
        before = self.write_data()
        error = urllib.error.HTTPError(
            "https://api.github.com",
            403,
            "Forbidden",
            {"X-RateLimit-Reset": "1766000000"},
            None,
        )
        latest = {"WingRDP": error}

        code, _, stderr = self.run_main(latest, {})

        self.assertEqual(code, 1)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), before)
        self.assertIn("rate limit", stderr.lower())
        self.assertIn("nothing was written", stderr)

    def test_prerelease_without_stable(self) -> None:
        entry = updater.repository_entry(
            "WingRDPass", None, [release("v0.1.0", prerelease=True)]
        )
        self.assertIsNone(entry["stable"])
        self.assertEqual(entry["prerelease"]["tag"], "v0.1.0")

    def test_network_error_keeps_previous_file(self) -> None:
        before = self.write_data()
        latest = {"WingRDP": urllib.error.URLError("offline")}

        code, _, stderr = self.run_main(latest, {})

        self.assertEqual(code, 1)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), before)
        self.assertIn("offline", stderr)
        self.assertIn("nothing was written", stderr)

    def test_invalid_release_keeps_previous_file(self) -> None:
        before = self.write_data()
        bad = release("v1.0.0")
        bad["tag_name"] = ""

        code, _, stderr = self.run_main({"W2In": bad}, {})

        self.assertEqual(code, 1)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), before)
        self.assertIn("tag_name", stderr)

    def test_no_change_does_not_rewrite_the_file(self) -> None:
        before = self.write_data(checked="2026-01-01")

        code, stdout, _ = self.run_main({}, {})

        self.assertEqual(code, 0)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), before)
        self.assertIn("no changes", stdout)

    def test_dry_run_does_not_write(self) -> None:
        before = self.write_data()
        latest = {"WingRDP": release("v1.5.4")}

        code, stdout, _ = self.run_main(
            latest, {}, argv=["update_releases.py", "--dry-run"]
        )

        self.assertEqual(code, 0)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), before)
        self.assertIn('"tag": "v1.5.4"', stdout)

    def test_corrupt_existing_file_is_not_overwritten(self) -> None:
        self.data_file.write_text("{not json", encoding="utf-8")

        code, _, stderr = self.run_main({}, {})

        self.assertEqual(code, 1)
        self.assertEqual(self.data_file.read_text(encoding="utf-8"), "{not json")
        self.assertIn("refusing to overwrite", stderr)

    def test_latest_404_means_no_stable(self) -> None:
        error = urllib.error.HTTPError(
            "https://api.github.com", 404, "Not Found", {}, None
        )
        with mock.patch.object(updater, "api_get", side_effect=error):
            self.assertIsNone(updater.fetch_latest("WingRDPass"))

    def test_latest_other_error_is_raised(self) -> None:
        error = urllib.error.HTTPError(
            "https://api.github.com", 500, "Server Error", {}, None
        )
        with mock.patch.object(updater, "api_get", side_effect=error):
            with self.assertRaises(urllib.error.HTTPError):
                updater.fetch_latest("WingRDP")

    def test_assets_are_sorted_and_unuploaded_are_skipped(self) -> None:
        item = release("v1.0.0", assets=("b.apk", "A.apk"))
        item["assets"].append({"name": "open.apk", "state": "open"})

        summary = updater.summarize(item, prerelease=False)

        self.assertEqual(summary["assets"], ["A.apk", "b.apk"])

    def test_unknown_repository_is_rejected(self) -> None:
        data = {
            "checkedAt": "2026-12-15",
            "source": "GitHub Releases",
            "repositories": dict(sorted(empty_repositories().items())),
        }
        updater.validate_result(data)
        data["repositories"]["UnlistedProduct"] = data["repositories"]["WingRDP"]

        with self.assertRaises(ValueError):
            updater.validate_result(data)
        with self.assertRaises(ValueError):
            updater.validate_result(data, require_all=False)

    def test_missing_repository_is_filled(self) -> None:
        repositories = empty_repositories()
        del repositories["EasyW2IN"]
        data = {
            "checkedAt": "2026-12-01",
            "source": "GitHub Releases",
            "repositories": dict(sorted(repositories.items())),
        }
        updater.validate_result(data, require_all=False)
        self.data_file.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )

        code, _, _ = self.run_main({}, {})

        self.assertEqual(code, 0)
        result = json.loads(self.data_file.read_text(encoding="utf-8"))
        self.assertIn("EasyW2IN", result["repositories"])
        self.assertIsNone(result["repositories"]["EasyW2IN"]["stable"])

    def test_version_key_orders_prerelease_before_stable(self) -> None:
        self.assertLess(updater.version_key("v1.0.0-rc.1"), updater.version_key("v1.0.0"))
        self.assertLess(updater.version_key("v1.0.0"), updater.version_key("v1.1.0-beta"))


if __name__ == "__main__":
    unittest.main()

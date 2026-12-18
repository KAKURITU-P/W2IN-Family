#!/usr/bin/env python3
"""Tests for the public W2IN Journal builder."""
from __future__ import annotations

import base64
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_journal  # noqa: E402

PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg=="
)


class JournalBuildTests(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.source = self.root / "journal"
        (self.source / "articles").mkdir(parents=True)
        self.out = self.root / "_site"
        self.write_authors(
            {
                "tester": {
                    "name": "Test Author",
                    "profileUrl": "https://example.com/tester",
                    "titles": ["maintainer", "contributor"],
                }
            }
        )

    def write_authors(self, authors: dict) -> None:
        (self.source / "authors.json").write_text(
            json.dumps({"authors": authors}, ensure_ascii=False), encoding="utf-8"
        )

    def add_article(
        self,
        slug: str,
        *,
        language: str = "ja",
        title: str | None = None,
        summary: str | None = None,
        authors: list[str] | None = None,
        body: str = "本文です。",
        draft: bool = False,
        translations: dict | None = None,
        images: list[dict] | None = None,
    ) -> None:
        directory = self.source / "articles" / slug
        directory.mkdir(parents=True)
        data = {
            "slug": slug,
            "language": language,
            "title": {language: title or f"Title {slug}"},
            "summary": {language: summary or f"Summary {slug}"},
            "authors": authors or ["tester"],
            "publishedAt": "2026-12-18",
            "body": {language: f"body.{language}.md"},
        }
        if draft:
            data["draft"] = True
        if translations:
            data["translations"] = translations
        if images:
            data["images"] = images
            (directory / "images").mkdir()
            for image in images:
                (directory / image["path"]).write_bytes(PNG)
        (directory / "article.json").write_text(
            json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        (directory / f"body.{language}.md").write_text(body, encoding="utf-8")

    def build(self) -> Path:
        with contextlib.redirect_stdout(io.StringIO()):
            return build_journal.build(self.source, self.out)

    def read(self, relative: str) -> str:
        return (self.out / relative).read_text(encoding="utf-8")

    def test_empty_state(self) -> None:
        self.build()
        index = self.read("journal/index.html")
        self.assertIn("まだ記事はありません", index)
        self.assertNotIn("journal-card", index)
        self.assertTrue((self.out / "journal/index.html").is_file())

    def test_article_cards_titles_and_translation(self) -> None:
        self.add_article("ja-article", title="日本語の記事", translations={"en": "en-article"})
        self.add_article("en-article", language="en", title="English article", translations={"ja": "ja-article"})
        self.build()
        index = self.read("journal/index.html")
        self.assertEqual(index.count('class="journal-card"'), 2)
        self.assertIn("日本語の記事", index)
        self.assertIn("English article", index)
        self.assertIn('data-i18n="journal.title.maintainer"', index)
        self.assertIn('data-i18n="journal.title.contributor"', index)
        article = self.read("journal/ja-article/index.html")
        self.assertIn("../en-article/", article)
        self.assertIn("EN: English article", article)

    def test_draft_is_not_published(self) -> None:
        self.add_article("draft-article", draft=True)
        self.build()
        index = self.read("journal/index.html")
        self.assertNotIn("draft-article", index)
        self.assertFalse((self.out / "journal/draft-article").exists())

    def test_markdown_features_and_raw_html_are_safe(self) -> None:
        body = """# Top heading

Paragraph with **bold** and [a link](https://example.com/).

| A | B |
| --- | --- |
| 1 | 2 |

> quote

```js
const x = 1;
```

![Pad](images/pad.png)

<script>alert(1)</script>

[bad](javascript:alert(1))
"""
        self.add_article(
            "features",
            body=body,
            images=[{"path": "images/pad.png"}],
        )
        self.build()
        article = self.read("journal/features/index.html")
        self.assertIn("<h2>Top heading</h2>", article)
        self.assertIn("<table>", article)
        self.assertIn("<blockquote>", article)
        self.assertIn("<pre><code", article)
        self.assertIn('src="images/pad.png"', article)
        self.assertIn("&lt;script&gt;", article)
        self.assertNotIn("<script>alert(1)</script>", article)
        self.assertNotIn('href="javascript:', article)
        self.assertTrue((self.out / "journal/features/images/pad.png").is_file())
        ogp = self.out / "journal/features/ogp.png"
        self.assertTrue(ogp.is_file())
        with Image.open(ogp) as image:
            self.assertEqual(image.size, (1200, 630))
        self.assertIn(
            'property="og:image" content="https://family.w2in.workers.dev/journal/features/ogp.png"',
            article,
        )
        self.assertIn('property="og:image:width" content="1200"', article)
        self.assertIn('property="og:image:height" content="630"', article)
        self.assertIn('name="twitter:card" content="summary_large_image"', article)

    def test_external_image_is_rejected(self) -> None:
        self.add_article("external-image", body="![x](https://example.com/x.png)")
        with self.assertRaises(ValueError):
            self.build()

    def test_missing_local_image_is_rejected(self) -> None:
        self.add_article("missing-image", body="![x](images/missing.png)")
        with self.assertRaises(ValueError):
            self.build()

    def test_draft_ogp_is_not_published(self) -> None:
        self.add_article("draft-ogp", draft=True)
        self.build()
        self.assertFalse((self.out / "journal/draft-ogp/ogp.png").exists())

    def test_ogp_handles_long_multilingual_and_multiple_authors(self) -> None:
        self.write_authors(
            {
                "tester": {
                    "name": "Test Author",
                    "titles": ["development-team", "maintainer", "contributor"],
                },
                "plain": {"name": "Plain Author"},
            }
        )
        self.add_article(
            "long-ogp",
            language="en",
            title=("A very long English title " * 12).strip(),
            summary=("A long summary with W2IN and mixed 日本語 text. " * 20).strip(),
            authors=["tester", "plain"],
            body="Body",
        )
        self.build()
        ogp = self.out / "journal/long-ogp/ogp.png"
        with Image.open(ogp) as image:
            self.assertEqual(image.size, (1200, 630))
        article = self.read("journal/long-ogp/index.html")
        self.assertIn("title-badge--development-team", article)
        self.assertIn("title-badge--maintainer", article)
        self.assertIn("title-badge--contributor", article)
        self.assertEqual(article.count("title-badge--"), 3)

    def test_unknown_author_title_is_rejected(self) -> None:
        self.write_authors({"tester": {"name": "Test Author", "titles": ["admin"]}})
        with self.assertRaises(ValueError):
            self.build()

    def test_unreferenced_disallowed_image_is_rejected(self) -> None:
        self.add_article("bad-extra")
        images = self.source / "articles" / "bad-extra" / "images"
        images.mkdir()
        (images / "evil.svg").write_bytes(PNG)
        with self.assertRaises(ValueError):
            self.build()

    def test_fake_png_is_rejected(self) -> None:
        self.add_article("fake-png", body="![x](images/fake.png)")
        images = self.source / "articles" / "fake-png" / "images"
        images.mkdir()
        (images / "fake.png").write_bytes(b"<html>not an image</html>")
        with self.assertRaises(ValueError):
            self.build()

    def test_oversized_image_is_rejected(self) -> None:
        self.add_article("huge-image", body="![x](images/huge.png)")
        images = self.source / "articles" / "huge-image" / "images"
        images.mkdir()
        (images / "huge.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * build_journal.MAX_IMAGE_BYTES)
        with self.assertRaises(ValueError):
            self.build()

    def test_directory_in_images_is_rejected(self) -> None:
        self.add_article("image-dir")
        (self.source / "articles" / "image-dir" / "images").mkdir()
        (self.source / "articles" / "image-dir" / "images" / "nested").mkdir()
        with self.assertRaises(ValueError):
            self.build()

    def test_symlink_image_is_rejected(self) -> None:
        self.add_article("image-link")
        images = self.source / "articles" / "image-link" / "images"
        images.mkdir()
        target = images / "real.png"
        target.write_bytes(PNG)
        link = images / "link.png"
        try:
            link.symlink_to(target)
        except OSError:
            self.skipTest("symlink creation is not permitted")
        with self.assertRaises(ValueError):
            self.build()


if __name__ == "__main__":
    unittest.main()

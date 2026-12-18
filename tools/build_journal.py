#!/usr/bin/env python3
"""Build the public W2IN Journal into _site/journal.

Articles are Markdown plus a JSON metadata file under journal/articles/<slug>/.
Only articles that are not drafts are written. Raw HTML and external images
are rejected; links are limited to http(s), mailto and relative URLs.
"""
from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import sys
from dataclasses import dataclass, field
from datetime import datetime
from functools import lru_cache
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

from markdown_it import MarkdownIt
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
JOURNAL = ROOT / "journal"
SITE = "https://family.w2in.workers.dev"
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
AUTHOR_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,31}$")
IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
MAX_IMAGE_BYTES = 1024 * 1024

TITLE_KEYS = {
    "development-team": ("journal.title.developmentTeam", "開発チーム"),
    "maintainer": ("journal.title.maintainer", "メンテナー"),
    "contributor": ("journal.title.contributor", "コントリビューター"),
}
TITLE_ORDER = ("development-team", "maintainer", "contributor")
LANG_LABEL = {"ja": "JA", "en": "EN"}

OGP_WIDTH = 1200
OGP_HEIGHT = 630
OGP_BG = "#0d141b"
OGP_LINE = "#24313d"
OGP_TEXT = "#f2f6fa"
OGP_MUTED = "#a3b2c0"
OGP_ACCENT = "#74acd8"
OGP_MARK2 = "#63b9ca"
OGP_MARK3 = "#c79ab8"
TITLE_STYLE = {
    "maintainer": ("#be67f0", "#ffffff"),
    "development-team": ("#0092fa", "#ffffff"),
    "contributor": ("#02c24f", "#000000"),
}
TITLE_LABEL = {
    "maintainer": {"ja": "メンテナー", "en": "Maintainer"},
    "development-team": {"ja": "開発チーム", "en": "Development Team"},
    "contributor": {"ja": "コントリビューター", "en": "Contributor"},
}
FONT_PATH = ROOT / "tools" / "fonts" / "NotoSansJP-VF.ttf"


def fail(message: str) -> None:
    raise ValueError(message)


def load_authors(path: Path) -> dict:
    if not path.is_file():
        fail(f"{path}: authors file is missing")
    data = json.loads(path.read_text(encoding="utf-8"))
    authors = data.get("authors")
    if not isinstance(authors, dict):
        fail(f"{path}: authors must be an object")
    for author_id, author in authors.items():
        if not AUTHOR_RE.fullmatch(author_id):
            fail(f"{path}: invalid author id {author_id!r}")
        if not isinstance(author, dict) or not isinstance(author.get("name"), str) or not author["name"].strip():
            fail(f"{path}: author {author_id!r} needs a name")
        titles = author.get("titles", [])
        if not isinstance(titles, list) or any(title not in TITLE_KEYS for title in titles):
            fail(f"{path}: author {author_id!r} has an unknown title")
        profile = author.get("profileUrl")
        if profile is not None and not (isinstance(profile, str) and profile.startswith("https://")):
            fail(f"{path}: author {author_id!r} profileUrl must start with https://")
    return authors


def localized(value, language: str, field_name: str) -> str:
    if not isinstance(value, dict):
        fail(f"{field_name} must be an object with ja/en")
    text = value.get(language) or value.get("ja") or value.get("en")
    if not isinstance(text, str) or not text.strip():
        fail(f"{field_name} is empty")
    return text.strip()


def parse_date(value, field_name: str) -> str:
    if not isinstance(value, str):
        fail(f"{field_name} must be a date")
    try:
        datetime.strptime(value, "%Y-%m-%d")
    except ValueError as error:
        raise ValueError(f"{field_name} must be YYYY-MM-DD") from error
    return value


def image_kind(path: Path) -> str | None:
    head = path.read_bytes()[:12]
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if head.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if head.startswith(b"GIF87a") or head.startswith(b"GIF89a"):
        return "gif"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "webp"
    return None


def validate_image(path: Path, article_dir: Path) -> None:
    if path.is_symlink():
        fail(f"image must not be a symlink: {path.name}")
    if not path.is_file():
        fail(f"image is not a file: {path.name}")
    resolved = path.resolve()
    if article_dir.resolve() not in resolved.parents:
        fail(f"image escapes the article: {path.name}")
    if path.suffix.lower() not in IMAGE_EXTENSIONS:
        fail(f"image type is not allowed: {path.name}")
    if path.stat().st_size > MAX_IMAGE_BYTES:
        fail(f"image is too large: {path.name}")
    if image_kind(path) is None:
        fail(f"image data is not a supported raster format: {path.name}")


def safe_article_path(article_dir: Path, value: str, *, image: bool) -> Path:
    if not isinstance(value, str) or not value:
        fail("asset path is missing")
    parts = urlsplit(value)
    if parts.scheme or parts.netloc or value.startswith("/") or value.startswith("//"):
        fail(f"asset path must be relative: {value!r}")
    path = PurePosixPath(value)
    if path.is_absolute() or ".." in path.parts:
        fail(f"asset path escapes the article: {value!r}")
    target = (article_dir / Path(*path.parts)).resolve()
    if article_dir.resolve() not in target.parents:
        fail(f"asset path escapes the article: {value!r}")
    if not target.is_file():
        fail(f"asset does not exist: {value!r}")
    if image:
        validate_image(target, article_dir)
    return target


def copy_article_images(article_dir: Path, target: Path) -> None:
    images_dir = article_dir / "images"
    if not images_dir.exists():
        return
    if images_dir.is_symlink() or not images_dir.is_dir():
        fail(f"images must be a directory: {article_dir.name}")
    output = target / "images"
    output.mkdir(parents=True, exist_ok=True)
    for entry in sorted(images_dir.iterdir()):
        if entry.is_dir() or entry.is_symlink():
            fail(f"images must contain plain files only: {entry.name}")
        validate_image(entry, article_dir)
        shutil.copy2(entry, output / entry.name)


def validate_link(href: str) -> None:
    parts = urlsplit(href)
    if parts.scheme and parts.scheme.lower() not in {"http", "https", "mailto"}:
        fail(f"link scheme is not allowed: {href!r}")


def render_markdown(text: str, article_dir: Path, *, demote_headings: bool = True) -> str:
    md = MarkdownIt("commonmark", {"html": False, "linkify": False}).enable("table")
    tokens = md.parse(text)
    heading_stack: list[int] = []
    for token in tokens:
        if token.type == "heading_open":
            level = int(token.tag[1])
            if demote_headings:
                level = min(level + 1, 6)
            heading_stack.append(level)
            token.tag = f"h{level}"
        elif token.type == "heading_close":
            level = heading_stack.pop() if heading_stack else 2
            token.tag = f"h{level}"
        if token.type != "inline":
            continue
        for child in token.children or []:
            if child.type == "link_open":
                href = child.attrGet("href")
                if href:
                    validate_link(href)
                    if urlsplit(href).scheme in {"http", "https"}:
                        child.attrSet("rel", "noopener noreferrer")
            elif child.type == "image":
                src = child.attrGet("src")
                if not src:
                    fail("image has no source")
                safe_article_path(article_dir, src, image=True)
    return md.renderer.render(tokens, md.options, {})


@dataclass
class Article:
    slug: str
    directory: Path
    language: str
    title: dict
    summary: dict
    authors: list[str]
    co_authors: list[str]
    profile_url: str | None
    published_at: str
    updated_at: str | None
    categories: list[str]
    tags: list[str]
    translations: dict
    body_file: str
    images: list[dict] = field(default_factory=list)
    body_html: str = ""

    @property
    def display_title(self) -> str:
        return localized(self.title, self.language, f"{self.slug}.title")

    @property
    def display_summary(self) -> str:
        return localized(self.summary, self.language, f"{self.slug}.summary")


def load_articles(articles_dir: Path, authors: dict) -> list[Article]:
    articles: list[Article] = []
    seen: set[str] = set()
    if not articles_dir.exists():
        return articles
    for meta_path in sorted(articles_dir.glob("*/article.json")):
        directory = meta_path.parent
        slug = directory.name
        if not SLUG_RE.fullmatch(slug):
            fail(f"{meta_path}: invalid slug directory")
        if slug in seen:
            fail(f"{meta_path}: duplicate slug")
        seen.add(slug)
        data = json.loads(meta_path.read_text(encoding="utf-8"))
        if data.get("draft") is True:
            continue
        if data.get("draft") not in (None, False):
            fail(f"{meta_path}: draft must be a boolean")
        language = data.get("language")
        if language not in LANG_LABEL:
            fail(f"{meta_path}: language must be ja or en")
        title = data.get("title")
        summary = data.get("summary")
        localized(title, language, f"{slug}.title")
        localized(summary, language, f"{slug}.summary")
        author_ids = data.get("authors")
        if not isinstance(author_ids, list) or not author_ids:
            fail(f"{meta_path}: authors must be a non-empty list")
        co_authors = data.get("coAuthors", [])
        if not isinstance(co_authors, list):
            fail(f"{meta_path}: coAuthors must be a list")
        for author_id in author_ids + co_authors:
            if author_id not in authors:
                fail(f"{meta_path}: unknown author {author_id!r}")
        profile = data.get("profileUrl")
        if profile is not None and not (isinstance(profile, str) and profile.startswith("https://")):
            fail(f"{meta_path}: profileUrl must start with https://")
        published = parse_date(data.get("publishedAt"), f"{slug}.publishedAt")
        updated = data.get("updatedAt")
        if updated is not None:
            updated = parse_date(updated, f"{slug}.updatedAt")
        categories = data.get("categories", [])
        tags = data.get("tags", [])
        for label, values in (("categories", categories), ("tags", tags)):
            if not isinstance(values, list) or any(not isinstance(v, str) or not v.strip() for v in values):
                fail(f"{meta_path}: {label} must be a list of strings")
        translations = data.get("translations", {})
        if not isinstance(translations, dict):
            fail(f"{meta_path}: translations must be an object")
        for lang, target in translations.items():
            if lang not in LANG_LABEL or not isinstance(target, str) or not SLUG_RE.fullmatch(target):
                fail(f"{meta_path}: invalid translation entry")
        body = data.get("body")
        if not isinstance(body, dict) or set(body) != {language}:
            fail(f"{meta_path}: body must contain exactly the article language ({language})")
        body_file = body[language]
        if not isinstance(body_file, str) or "/" in body_file or not body_file.endswith(".md"):
            fail(f"{meta_path}: body must be a .md file name")
        body_path = directory / body_file
        if not body_path.is_file():
            fail(f"{meta_path}: body file is missing: {body_file}")
        images = data.get("images", [])
        if not isinstance(images, list):
            fail(f"{meta_path}: images must be a list")
        for image in images:
            if not isinstance(image, dict) or "path" not in image:
                fail(f"{meta_path}: each image needs a path")
            safe_article_path(directory, image["path"], image=True)
        article = Article(
            slug=slug,
            directory=directory,
            language=language,
            title=title,
            summary=summary,
            authors=author_ids,
            co_authors=co_authors,
            profile_url=profile,
            published_at=published,
            updated_at=updated,
            categories=categories,
            tags=tags,
            translations=translations,
            body_file=body_file,
            images=images,
        )
        article.body_html = render_markdown(body_path.read_text(encoding="utf-8"), directory)
        articles.append(article)
    by_slug = {article.slug: article for article in articles}
    for article in articles:
        for target in article.translations.values():
            if target not in by_slug:
                fail(f"{article.slug}: translation target {target!r} is not published")
    articles.sort(key=lambda item: (item.published_at, item.slug), reverse=True)
    return articles


def author_html(author_id: str, authors: dict) -> str:
    author = authors[author_id]
    name = html.escape(author["name"])
    if author.get("profileUrl"):
        name = f'<a href="{html.escape(author["profileUrl"], quote=True)}">{name}</a>'
    titles = [title for title in TITLE_ORDER if title in author.get("titles", [])]
    badges = "".join(
        f'<span class="title-badge title-badge--{title}" data-i18n="{TITLE_KEYS[title][0]}">{TITLE_KEYS[title][1]}</span>'
        for title in titles
    )
    return f'<span class="journal-author">{name}{badges}</span>'


def authors_html(article: Article, authors: dict) -> str:
    people = [author_html(item, authors) for item in article.authors]
    people += [author_html(item, authors) for item in article.co_authors]
    return '<span class="journal-author-sep" aria-hidden="true"> · </span>'.join(people)


def language_badge(language: str) -> str:
    return f'<span class="tag tag-neutral">{LANG_LABEL[language]}</span>'


def tags_html(article: Article) -> str:
    labels = article.categories + article.tags
    if not labels:
        return ""
    return '<ul class="journal-tags">' + "".join(f"<li>{html.escape(label)}</li>" for label in labels) + "</ul>"


def translation_html(article: Article, by_slug: dict) -> str:
    links = []
    for language, slug in article.translations.items():
        target = by_slug[slug]
        links.append(
            f'<a href="../{html.escape(slug, quote=True)}/">{LANG_LABEL[language]}: {html.escape(target.display_title)}</a>'
        )
    if not links:
        return ""
    return f'<p class="journal-translation"><span data-i18n="journal.translation">翻訳</span>: {" / ".join(links)}</p>'


@lru_cache(maxsize=64)
def ogp_font(size: int, weight: int) -> ImageFont.FreeTypeFont:
    if not FONT_PATH.is_file():
        fail(f"OGP font is missing: {FONT_PATH}")
    font = ImageFont.truetype(str(FONT_PATH), size)
    if font.get_variation_axes():
        font.set_variation_by_axes([weight])
    return font


def text_size(draw: ImageDraw.ImageDraw, text: str, font) -> tuple[int, int, tuple]:
    box = draw.textbbox((0, 0), text, font=font)
    return box[2] - box[0], box[3] - box[1], box


def wrap_text(draw: ImageDraw.ImageDraw, text: str, font, max_width: int, max_lines: int) -> list[str]:
    tokens = [token for token in re.findall(r"\s+|[A-Za-z0-9_./:%#@+-]+|.", " ".join(str(text).split())) if token]
    lines: list[str] = []
    current = ""
    index = 0
    while index < len(tokens) and len(lines) < max_lines:
        token = tokens[index]
        if token.isspace():
            if current:
                current += " "
            index += 1
            continue
        candidate = current + token
        if text_size(draw, candidate, font)[0] <= max_width or not current:
            if not current and text_size(draw, token, font)[0] > max_width:
                chunk = ""
                for char in token:
                    if text_size(draw, chunk + char, font)[0] <= max_width:
                        chunk += char
                    else:
                        lines.append(chunk)
                        chunk = char
                        if len(lines) == max_lines:
                            break
                current = chunk
                index += 1
                continue
            current = candidate
            index += 1
        else:
            lines.append(current.rstrip())
            current = ""
    if current and len(lines) < max_lines:
        lines.append(current.rstrip())
    if index < len(tokens) and lines:
        last = lines[-1]
        while last and text_size(draw, last + "…", font)[0] > max_width:
            last = last[:-1]
        lines[-1] = last.rstrip() + "…"
    return lines


def draw_brand(draw: ImageDraw.ImageDraw, x: int, y: int, size: int) -> None:
    scale = size / 32
    draw.rounded_rectangle(
        [x + 1 * scale, y + 1 * scale, x + 14.5 * scale, y + 31 * scale],
        radius=1.75 * scale,
        fill=OGP_TEXT,
    )
    draw.rounded_rectangle(
        [x + 17.5 * scale, y + 1 * scale, x + 31 * scale, y + 13.9 * scale],
        radius=1.75 * scale,
        fill=OGP_MARK2,
    )
    draw.rounded_rectangle(
        [x + 17.5 * scale, y + 17.5 * scale, x + 31 * scale, y + 31 * scale],
        radius=1.75 * scale,
        outline=OGP_MARK3,
        width=max(1, int(1.65 * scale)),
    )


def badge_metrics(draw: ImageDraw.ImageDraw, title: str, language: str, font) -> dict:
    label = TITLE_LABEL[title][language]
    width, height, box = text_size(draw, label, font)
    return {"title": title, "label": label, "width": width + 14, "height": height, "box": box}


def draw_badge_at(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    badge: dict,
    font,
    height: int,
) -> None:
    background, foreground = TITLE_STYLE[badge["title"]]
    draw.rounded_rectangle([x, y, x + badge["width"], y + height], radius=4, fill=background)
    draw.text(
        (x + 7 - badge["box"][0], y + (height - badge["height"]) / 2 - badge["box"][1]),
        badge["label"],
        font=font,
        fill=foreground,
    )


def ellipsize(draw: ImageDraw.ImageDraw, text: str, font, max_width: int) -> str:
    if text_size(draw, text, font)[0] <= max_width:
        return text
    value = text
    while value and text_size(draw, value + "…", font)[0] > max_width:
        value = value[:-1]
    return value.rstrip() + "…"


def draw_authors(
    draw: ImageDraw.ImageDraw,
    article: Article,
    authors: dict,
    language: str,
    x: int,
    y: int,
    max_width: int,
    max_lines: int,
) -> int:
    name_font = ogp_font(19, 600)
    badge_font = ogp_font(15, 700)
    line_gap = 6

    units = []
    max_badge_text_height = 0
    for author_id in article.authors + article.co_authors:
        author = authors[author_id]
        titles = [title for title in TITLE_ORDER if title in author.get("titles", [])]
        name = author["name"]
        _, name_height, name_box = text_size(draw, name, name_font)
        badges = [badge_metrics(draw, title, language, badge_font) for title in titles]
        for badge in badges:
            max_badge_text_height = max(max_badge_text_height, badge["height"])
        units.append({"name": name, "name_height": name_height, "name_box": name_box, "badges": badges})

    badge_height = max_badge_text_height + 6 if max_badge_text_height else 0
    for unit in units:
        unit["name_width"] = unit["name_box"][2] - unit["name_box"][0]
        unit["width"] = (
            unit["name_width"]
            + sum(badge["width"] + 5 for badge in unit["badges"])
            + (6 if unit["badges"] else 0)
            + 12
        )
        if unit["width"] > max_width:
            badges_width = sum(badge["width"] + 5 for badge in unit["badges"]) + (6 if unit["badges"] else 0)
            available = max_width - badges_width - 12
            if available < 24:
                available = 24
            unit["name"] = ellipsize(draw, unit["name"], name_font, available)
            _, unit["name_height"], unit["name_box"] = text_size(draw, unit["name"], name_font)
            unit["name_width"] = unit["name_box"][2] - unit["name_box"][0]
            unit["width"] = (
                unit["name_width"]
                + badges_width
                + 12
            )
        unit["height"] = max(unit["name_height"], badge_height if unit["badges"] else 0)

    lines = []
    current = []
    current_width = 0
    for unit in units:
        if current and current_width + unit["width"] > max_width:
            lines.append(current)
            current = []
            current_width = 0
        current.append(unit)
        current_width += unit["width"]
    if current:
        lines.append(current)

    truncated = len(lines) > max_lines
    lines = lines[:max_lines]
    cursor_y = y
    last_end = x
    last_center = y
    for line in lines:
        row_height = max(unit["height"] for unit in line)
        center = cursor_y + row_height / 2
        cursor_x = x
        for unit in line:
            name_y = center - unit["name_height"] / 2 - unit["name_box"][1]
            draw.text((cursor_x, name_y), unit["name"], font=name_font, fill=OGP_TEXT)
            cursor_x += unit["name_width"] + 6
            badge_y = center - badge_height / 2
            for badge in unit["badges"]:
                draw_badge_at(draw, cursor_x, badge_y, badge, badge_font, badge_height)
                cursor_x += badge["width"] + 5
            last_end = cursor_x
            cursor_x += 12
        last_center = center
        cursor_y += row_height + line_gap
    if truncated:
        _, mark_height, mark_box = text_size(draw, "…", name_font)
        mark_x = min(last_end + 6, x + max_width - (mark_box[2] - mark_box[0]))
        draw.text(
            (mark_x - mark_box[0], last_center - mark_height / 2 - mark_box[1]),
            "…",
            font=name_font,
            fill=OGP_MUTED,
        )
    return cursor_y


def generate_ogp(article: Article, authors: dict, target: Path) -> None:
    image = Image.new("RGB", (OGP_WIDTH, OGP_HEIGHT), OGP_BG)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([48, 36, 1152, 594], radius=18, outline=OGP_LINE, width=2)
    draw_brand(draw, 84, 64, 40)

    header_font = ogp_font(22, 600)
    draw.text((136, 70), "W2IN Family", font=header_font, fill=OGP_TEXT)
    family_width = text_size(draw, "W2IN Family", header_font)[0]
    draw.text((136 + family_width, 70), " / Journal", font=header_font, fill=OGP_ACCENT)
    draw.line([84, 116, 1116, 116], fill=OGP_LINE, width=2)

    title_font = ogp_font(46, 700)
    y = 142
    for line in wrap_text(draw, article.display_title, title_font, 1032, 3):
        draw.text((84, y), line, font=title_font, fill=OGP_TEXT)
        y += 56

    summary_font = ogp_font(24, 400)
    y += 24
    for line in wrap_text(draw, article.display_summary, summary_font, 1032, 3):
        draw.text((84, y), line, font=summary_font, fill=OGP_MUTED)
        y += 33

    draw_authors(draw, article, authors, article.language, 84, max(y + 20, 445), 1032, 3)
    draw.text((84, 552), article.published_at, font=ogp_font(17, 400), fill=OGP_MUTED)
    draw.text((1116, 552), "family.w2in.workers.dev", font=ogp_font(15, 400), fill=OGP_MUTED, anchor="ra")
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, "PNG", optimize=True)


def chrome() -> tuple[str, str]:
    index = (ROOT / "index.html").read_text(encoding="utf-8")
    header_match = re.search(r'<header class="site-header">.*?</header>', index, re.S)
    footer_match = re.search(r'<footer class="site-footer">.*?</footer>', index, re.S)
    if not header_match or not footer_match:
        fail("could not extract the portal header/footer")
    header = re.sub(r'\s+aria-current="page"', "", header_match.group(0))
    return header, footer_match.group(0)


def prefix_relative(markup: str, depth: int) -> str:
    prefix = "../" * depth
    def replace(match: re.Match) -> str:
        attr, value = match.group(1), match.group(2)
        if re.match(r'^(?:[a-z][a-z0-9+.-]*:|//|#)', value, re.I) or value.startswith("/"):
            return match.group(0)
        return f'{attr}="{prefix}{value}"'
    return re.sub(r'(href|src)="([^"]+)"', replace, markup)


THEME_BOOT = """<script>
    (function () {
      var root = document.documentElement;
      root.classList.replace('no-js', 'js');
      try {
        var stored = localStorage.getItem('w2in.theme');
        root.setAttribute('data-theme', stored || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
      } catch (error) {
        root.setAttribute('data-theme', 'light');
      }
    })();
  </script>"""


def page(
    *,
    title: str,
    description: str,
    depth: int,
    canonical: str,
    content: str,
    title_key: str | None = None,
    description_key: str | None = None,
    og_title: str | None = None,
    og_description: str | None = None,
    og_image: str | None = None,
    og_image_width: int | None = None,
    og_image_height: int | None = None,
    og_image_alt: str | None = None,
    twitter_card: str = "summary",
    og_locale: str = "ja_JP",
    article: bool = False,
) -> str:
    prefix = "../" * depth
    header, footer = chrome()
    header = prefix_relative(header, depth)
    footer = prefix_relative(footer, depth)
    title_attr = f' data-i18n="{title_key}"' if title_key else ""
    desc_attr = f' data-i18n-attr="content:{description_key}"' if description_key else ""
    og_title = og_title or title
    og_description = og_description or description
    og_image = og_image or f"{SITE}/assets/img/ogp.png"
    escaped_title = html.escape(title)
    escaped_desc = html.escape(description, quote=True)
    og_image_extra = ""
    if og_image_width and og_image_height:
        og_image_extra += f'\n  <meta property="og:image:type" content="image/png">'
        og_image_extra += f'\n  <meta property="og:image:width" content="{int(og_image_width)}">'
        og_image_extra += f'\n  <meta property="og:image:height" content="{int(og_image_height)}">'
    if og_image_alt:
        og_image_extra += f'\n  <meta property="og:image:alt" content="{html.escape(og_image_alt, quote=True)}">'
        og_image_extra += f'\n  <meta name="twitter:image:alt" content="{html.escape(og_image_alt, quote=True)}">'
    return f"""<!doctype html>
<html lang="ja" class="no-js">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title{title_attr}>{escaped_title}</title>
  <meta name="description" content="{escaped_desc}"{desc_attr}>
  <meta name="theme-color" content="#f4f7fa">
  <link rel="canonical" href="{html.escape(canonical, quote=True)}">
  <meta property="og:type" content="{'article' if article else 'website'}">
  <meta property="og:site_name" content="W2IN Family">
  <meta property="og:title" content="{html.escape(og_title, quote=True)}">
  <meta property="og:description" content="{html.escape(og_description, quote=True)}">
  <meta property="og:url" content="{html.escape(canonical, quote=True)}">
  <meta property="og:image" content="{html.escape(og_image, quote=True)}">{og_image_extra}
  <meta property="og:locale" content="{og_locale}">
  <meta name="twitter:card" content="{html.escape(twitter_card, quote=True)}">
  <meta name="twitter:title" content="{html.escape(og_title, quote=True)}">
  <meta name="twitter:description" content="{html.escape(og_description, quote=True)}">
  <meta name="twitter:image" content="{html.escape(og_image, quote=True)}">
  <link rel="icon" href="{prefix}assets/icons/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="{prefix}assets/css/site.css">
  <link rel="stylesheet" href="{prefix}assets/css/journal.css">
  {THEME_BOOT}
  <script src="{prefix}assets/js/i18n.js" defer></script>
  <script src="{prefix}assets/js/site.js" defer></script>
</head>
<body>
  <a class="skip-link" href="#main" data-i18n="skip.link">本文へスキップ</a>
  {header}
  <main id="main">
{content}
  </main>
  {footer}
</body>
</html>
"""


def article_card(article: Article, authors: dict) -> str:
    return f"""<li class="journal-card">
  <p class="journal-meta"><time datetime="{article.published_at}">{article.published_at}</time> {language_badge(article.language)}</p>
  <h2 class="journal-title"><a href="{article.slug}/">{html.escape(article.display_title)}</a></h2>
  <p class="journal-summary">{html.escape(article.display_summary)}</p>
  <p class="journal-authors">{authors_html(article, authors)}</p>
  {tags_html(article)}
</li>"""


def build_index(articles: list[Article], authors: dict, by_slug: dict, out: Path) -> None:
    if articles:
        body = '<ul class="journal-list">' + "".join(article_card(article, authors) for article in articles) + "</ul>"
    else:
        body = """<div class="empty-state">
  <p data-i18n="journal.empty">まだ記事はありません。最初の記事を募集しています。</p>
</div>"""
    content = f"""    <div class="page-head">
      <div class="shell">
        <span class="kicker">Journal</span>
        <h1 data-i18n="journal.title">W2IN通信</h1>
        <p class="lead" data-i18n="journal.lead">W2IN と関連製品について、開発者・利用者・第三者が書く記事のコーナーです。公式の Release Notes や規格文書とは別に、開発の記録、技術解説、実機検証、所感を掲載します。</p>
        <div class="page-head-meta">
          <span data-i18n="journal.meta.community">コミュニティ参加型</span>
          <span data-i18n="journal.meta.markdown">Markdown</span>
          <span>W2IN</span>
        </div>
      </div>
    </div>

    <section class="section" aria-labelledby="journal-list-title">
      <div class="shell">
        <div class="section-head">
          <div>
            <span class="kicker" data-i18n="journal.articles.kicker">Articles</span>
            <h2 id="journal-list-title" data-i18n="journal.articles.title">記事</h2>
          </div>
        </div>
        {body}

        <div class="callout callout-note" style="margin-top: 1.6rem;">
          <span class="callout-title" data-i18n="journal.policy.title">掲載方針</span>
          <p data-i18n="journal.policy.text">記事は著者個人または執筆主体の見解・報告です。W2IN の正式規格、公式サポート方針、互換性保証を構成するものではありません。</p>
        </div>

        <div class="with-aside" style="margin-top: 2rem;">
          <div class="prose">
            <h2 data-i18n="journal.contribute.title">寄稿する</h2>
            <p data-i18n="journal.contribute.text">原則として誰でも寄稿できます。GitHub Issue で掲載を相談し、Pull Request で原稿を提出してください。掲載前にメンテナーが関連性、正確性、著作権、個人情報、宣伝目的、誤解を招く表現を確認します。</p>
            <p class="fine" data-i18n="journal.contribute.note">寄稿は自由ですが、掲載を無条件に保証するものではありません。修正依頼や差し戻しを行うことがあります。運営側と異なる意見であることだけを理由に拒否しません。</p>
            <ul class="link-list">
              <li><a href="contribute/" data-i18n="journal.contribute.guide">寄稿案内</a></li>
              <li><a href="https://github.com/KAKURITU-P/W2IN-Family/issues" data-i18n="journal.contribute.issues">GitHub Issues</a></li>
              <li><a href="https://github.com/KAKURITU-P/W2IN-Family/pulls" data-i18n="journal.contribute.pulls">Pull Requests</a></li>
            </ul>
          </div>
        </div>
      </div>
    </section>"""
    text = page(
        title="W2IN通信 - W2IN Family",
        description="W2IN と関連製品についてのコミュニティ記事。開発記録、技術解説、実機検証、所感。",
        depth=1,
        canonical=f"{SITE}/journal/",
        content=content,
        title_key="meta.title.journal",
        description_key="meta.journal",
    )
    (out / "journal" / "index.html").write_text(text, encoding="utf-8")


def build_article(article: Article, authors: dict, by_slug: dict, out: Path) -> None:
    target = out / "journal" / article.slug
    target.mkdir(parents=True, exist_ok=True)
    copy_article_images(article.directory, target)

    generate_ogp(article, authors, target / "ogp.png")
    og_image = f"{SITE}/journal/{article.slug}/ogp.png"
    updated = (
        f'<div><dt data-i18n="journal.updated">更新日</dt><dd><time datetime="{article.updated_at}">{article.updated_at}</time></dd></div>'
        if article.updated_at
        else ""
    )
    profile = (
        f'<div><dt data-i18n="journal.profile">プロフィール</dt><dd><a href="{html.escape(article.profile_url, quote=True)}">{html.escape(article.profile_url)}</a></dd></div>'
        if article.profile_url
        else ""
    )
    content = f"""    <div class="shell journal-article-shell">
      <article class="journal-article" lang="{article.language}">
        <header class="journal-article-head">
          <p class="journal-meta"><time datetime="{article.published_at}">{article.published_at}</time> {language_badge(article.language)}</p>
          <h1>{html.escape(article.display_title)}</h1>
          <p class="lead">{html.escape(article.display_summary)}</p>
          <p class="journal-authors">{authors_html(article, authors)}</p>
          {tags_html(article)}
          {translation_html(article, by_slug)}
        </header>
        <div class="journal-body prose">
{article.body_html}
        </div>
        <footer class="journal-article-foot">
          <dl class="spec-list">
            <div><dt data-i18n="journal.published">公開日</dt><dd><time datetime="{article.published_at}">{article.published_at}</time></dd></div>
            {updated}
            {profile}
          </dl>
          <p><a href="../" data-i18n="journal.back">W2IN通信へ戻る</a></p>
        </footer>
      </article>
    </div>"""
    text = page(
        title=f"{article.display_title} - W2IN Journal",
        description=article.display_summary,
        depth=2,
        canonical=f"{SITE}/journal/{article.slug}/",
        content=content,
        og_title=article.display_title,
        og_description=article.display_summary,
        og_image=og_image,
        og_image_width=OGP_WIDTH,
        og_image_height=OGP_HEIGHT,
        og_image_alt=f"{article.display_title} - W2IN Journal",
        twitter_card="summary_large_image",
        og_locale="ja_JP" if article.language == "ja" else "en_US",
        article=True,
    )
    (target / "index.html").write_text(text, encoding="utf-8")


def build_contribute(source: Path, out: Path) -> None:
    path = source / "CONTRIBUTING.md"
    if not path.is_file():
        return
    body = render_markdown(path.read_text(encoding="utf-8"), source, demote_headings=False)
    content = f"""    <div class="shell journal-article-shell">
      <article class="journal-article">
        <header class="journal-article-head">
          <p class="kicker">Journal / Contribute</p>
          <h1 data-i18n="journal.contribute.title">寄稿する</h1>
        </header>
        <div class="journal-body prose">
{body}
        </div>
        <footer class="journal-article-foot">
          <p><a href="../" data-i18n="journal.back">W2IN通信へ戻る</a></p>
        </footer>
      </article>
    </div>"""
    text = page(
        title="寄稿案内 - W2IN通信",
        description="W2IN通信への寄稿方法と掲載方針。",
        depth=2,
        canonical=f"{SITE}/journal/contribute/",
        content=content,
        title_key="meta.title.journalContribute",
        description_key="meta.journalContribute",
    )
    target = out / "journal" / "contribute"
    target.mkdir(parents=True, exist_ok=True)
    (target / "index.html").write_text(text, encoding="utf-8")


def build(source: Path = JOURNAL, out: Path | None = None) -> Path:
    out = out or ROOT / "_site"
    authors = load_authors(source / "authors.json")
    articles = load_articles(source / "articles", authors)
    by_slug = {article.slug: article for article in articles}
    (out / "journal").mkdir(parents=True, exist_ok=True)
    build_index(articles, authors, by_slug, out)
    for article in articles:
        build_article(article, authors, by_slug, out)
    build_contribute(source, out)
    print(f"journal: {len(articles)} article(s), {len(authors)} author(s) -> {out / 'journal'}")
    return out / "journal"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=JOURNAL)
    parser.add_argument("--out", type=Path, default=ROOT / "_site")
    args = parser.parse_args()
    try:
        build(args.source, args.out)
    except (OSError, ValueError, json.JSONDecodeError) as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

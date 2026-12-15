#!/usr/bin/env python3
"""Generate the 1200x630 social preview image for the W2IN Family portal.

Requires Pillow and the Windows Japanese fonts (Yu Gothic, Consolas).
Usage:
    python tools/make_ogp.py
"""
from __future__ import annotations

import os
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "assets" / "img" / "ogp.png"
FONT_DIR = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts"

W, H = 1200, 630
BG = "#f4f7fa"
INK = "#0d141b"
TEXT = "#1a2027"
MUTED = "#51626f"
LINE = "#d7e1ea"
ACCENT = "#2e6fa0"
TEAL = "#1d7e93"
PLUM = "#805b78"


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_DIR / name), size)


def main() -> None:
    mono = lambda size: font("consola.ttf", size)
    mono_bold = lambda size: font("consolab.ttf", size)
    gothic = lambda size: font("YuGothR.ttc", size)
    gothic_bold = lambda size: font("YuGothB.ttc", size)

    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Structural divider between the identity block and the layer summary.
    draw.line([(880, 80), (880, 550)], fill=LINE, width=1)

    # Brand mark: two panes, one split like the portal favicon.
    mx, my, size = 940, 100, 150
    left_w = int(size * 0.45)
    gap = int(size * 0.10)
    draw.rounded_rectangle([mx, my, mx + left_w, my + size], radius=8, fill=ACCENT)
    draw.rounded_rectangle([mx + left_w + gap, my, mx + size, my + int(size * 0.42)], radius=8, fill=TEAL)
    draw.rounded_rectangle(
        [mx + left_w + gap, my + int(size * 0.52), mx + size, my + size],
        radius=8,
        outline=PLUM,
        width=10,
    )

    draw.text((80, 76), "W2IN FAMILY / OFFICIAL PORTAL", font=mono_bold(20), fill=ACCENT)
    draw.text((78, 150), "W2IN", font=mono_bold(104), fill=INK)
    word_width = draw.textlength("W2IN", font=mono_bold(104))
    draw.text((78 + word_width + 18, 152), "Family", font=mono(100), fill=MUTED)

    draw.text((80, 322), "二画面RDPクライアントと公開Input規格", font=gothic_bold(36), fill=TEXT)
    draw.text((80, 376), "Inputパッケージをまとめたポータル", font=gothic(36), fill=TEXT)

    rows = [
        (ACCENT, "RDP", "WingRDP / SWingRDP"),
        (PLUM, "SPEC", "W2IN / W2IN Box"),
        (TEAL, "INPUT", "W2In-Pads / WingRDPad"),
    ]
    y = 310
    for color, label, value in rows:
        draw.rectangle([(940, y + 4), (952, y + 16)], fill=color)
        draw.text((966, y - 2), label, font=mono_bold(18), fill=MUTED)
        draw.text((966, y + 22), value, font=mono(22), fill=TEXT)
        y += 74

    draw.text((80, 522), "kakuritu-p.github.io/W2IN-Family", font=mono(26), fill=ACCENT)
    draw.text((80, 562), "KAKURITU-P", font=mono_bold(22), fill=MUTED)
    draw.text((1010, 562), "W2IN", font=mono_bold(22), fill=MUTED)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUTPUT, optimize=True)
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({img.width}x{img.height})")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Generate the 1200x630 social preview image for the W2IN Family portal.

Requires Pillow and the Windows fonts (Segoe UI, Consolas).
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
BG = "#ffffff"
INK = "#111111"
TEXT = "#222222"
MUTED = "#666666"
ACCENT = "#2e6fa0"
TEAL = "#1d7e93"
PLUM = "#805b78"


def font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONT_DIR / name), size)


def draw_mark(draw: ImageDraw.ImageDraw, x: int, y: int, size: int) -> None:
    left = int(size * 0.45)
    gap = int(size * 0.10)
    radius = max(6, int(size * 0.055))
    stroke = max(4, int(size * 0.055))
    draw.rounded_rectangle([x, y, x + left, y + size], radius=radius, fill=ACCENT)
    draw.rounded_rectangle(
        [x + left + gap, y, x + size, y + int(size * 0.43)], radius=radius, fill=TEAL
    )
    draw.rounded_rectangle(
        [x + left + gap, y + int(size * 0.55), x + size, y + size],
        radius=radius,
        outline=PLUM,
        width=stroke,
    )


def draw_gradient_bar(img: Image.Image) -> None:
    stops = [(0.0, (46, 111, 160)), (0.55, (29, 126, 147)), (1.0, (128, 91, 120))]
    bar_h = 8
    bar = Image.new("RGB", (W, bar_h))
    pixels = bar.load()
    for x in range(W):
        t = x / (W - 1)
        color = stops[-1][1]
        for i in range(len(stops) - 1):
            if stops[i][0] <= t <= stops[i + 1][0]:
                span = stops[i + 1][0] - stops[i][0]
                f = (t - stops[i][0]) / span if span else 0
                color = tuple(
                    round(a + (b - a) * f) for a, b in zip(stops[i][1], stops[i + 1][1])
                )
                break
        for y in range(bar_h):
            pixels[x, y] = color
    img.paste(bar, (0, H - bar_h))


def main() -> None:
    sans = lambda size: font("segoeui.ttf", size)
    sans_bold = lambda size: font("segoeuib.ttf", size)

    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    draw.text((72, 52), "Official Portal", font=sans(24), fill=MUTED)
    draw.text((70, 88), "W2IN Family", font=sans_bold(82), fill=INK)
    draw.text((72, 198), "RDP Clients + Input Packages", font=sans(33), fill=MUTED)
    draw.text((72, 242), "Open Input Specification", font=sans(33), fill=MUTED)

    draw_mark(draw, 890, 62, 238)

    products = [
        (72, 480, ACCENT, "WingRDP"),
        (355, 480, TEAL, "SWingRDP"),
        (655, 480, PLUM, "W2IN"),
        (72, 528, ACCENT, "WingRDPad"),
        (355, 528, TEAL, "W2IN Box"),
        (655, 528, PLUM, "W2In-Pads"),
    ]
    for x, y, color, name in products:
        draw.rectangle([(x, y + 7), (x + 17, y + 24)], fill=color)
        draw.text((x + 29, y), name, font=sans(27), fill=TEXT)

    draw_gradient_bar(img)

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    img.save(OUTPUT, optimize=True)
    print(f"wrote {OUTPUT.relative_to(ROOT)} ({img.width}x{img.height})")


if __name__ == "__main__":
    main()

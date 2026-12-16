#!/usr/bin/env python3
"""Capture the portal's documentation screenshots through Chrome DevTools.

Requires Google Chrome (or a compatible Chromium) and websocket-client.
No extra Python package is needed on the site itself; this is a developer tool.

Usage:
    python tools/capture_screenshots.py
    python tools/capture_screenshots.py --chrome "C:/Program Files/Google/Chrome/Application/chrome.exe"

Screenshots are written to docs/screenshots/.
"""
from __future__ import annotations

import argparse
import base64
import json
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

try:
    import websocket  # type: ignore
except ImportError:  # pragma: no cover
    print("error: websocket-client is required for screenshots", file=sys.stderr)
    raise SystemExit(1)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots"
BASE = "http://127.0.0.1:8000"
CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
]

SHOTS = [
    {"file": "desktop-light-ja.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "desktop-dark-en.png", "page": "index.html", "lang": "en", "theme": "dark", "width": 1440, "height": 900, "mobile": False},
    {"file": "mobile-light-ja.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True},
    {"file": "mobile-dark-en.png", "page": "w2in.html", "lang": "en", "theme": "dark", "width": 390, "height": 844, "mobile": True},
    {"file": "teapot-418.png", "page": "418.html", "lang": "ja", "theme": "light", "width": 1000, "height": 760, "mobile": False},
]

# Layout checks for the readability pass: PC, tablet (portrait and landscape)
# and phone widths on the main document pages.
READABILITY_SHOTS = [
    {"file": "readability/pc-1440-index.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/pc-1440-w2in.png", "page": "w2in.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/pc-1440-downloads.png", "page": "downloads.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/pc-1440-developers.png", "page": "developers.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/pc-1440-404.png", "page": "404.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/pc-1440-418.png", "page": "418.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False},
    {"file": "readability/tablet-1024-w2in.png", "page": "w2in.html", "lang": "ja", "theme": "light", "width": 1024, "height": 768, "mobile": False},
    {"file": "readability/tablet-834-w2in.png", "page": "w2in.html", "lang": "ja", "theme": "light", "width": 834, "height": 1112, "mobile": True},
    {"file": "readability/tablet-834-clients.png", "page": "clients.html", "lang": "ja", "theme": "light", "width": 834, "height": 1112, "mobile": True},
    {"file": "readability/tablet-834-developers.png", "page": "developers.html", "lang": "ja", "theme": "light", "width": 834, "height": 1112, "mobile": True},
    {"file": "readability/mobile-390-index.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True},
    {"file": "readability/mobile-390-downloads.png", "page": "downloads.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True},
    {"file": "readability/mobile-390-404.png", "page": "404.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True},
    {"file": "readability/mobile-390-418.png", "page": "418.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True},
]


EASYW2IN_SHOTS = [
    {"file": "easyw2in/index-products-desktop-ja.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False, "hash": "index-title"},
    {"file": "easyw2in/index-relations-desktop-ja.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False, "hash": "relations-title"},
    {"file": "easyw2in/index-products-mobile-ja.png", "page": "index.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True, "hash": "index-title"},
    {"file": "easyw2in/pads-desktop-ja.png", "page": "pads.html", "lang": "ja", "theme": "light", "width": 1440, "height": 900, "mobile": False, "hash": "easyw2in"},
    {"file": "easyw2in/pads-desktop-en-dark.png", "page": "pads.html", "lang": "en", "theme": "dark", "width": 1440, "height": 900, "mobile": False, "hash": "easyw2in"},
    {"file": "easyw2in/pads-mobile-ja.png", "page": "pads.html", "lang": "ja", "theme": "light", "width": 390, "height": 844, "mobile": True, "hash": "easyw2in"},
]


def find_chrome(explicit: str | None) -> str:
    if explicit:
        return explicit
    for candidate in CHROME_CANDIDATES:
        if Path(candidate).exists():
            return candidate
    raise SystemExit("error: Chrome/Chromium not found; pass --chrome")


def free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for_devtools(port: int, timeout: float = 15) -> None:
    deadline = time.time() + timeout
    url = f"http://127.0.0.1:{port}/json/version"
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status == 200:
                    return
        except OSError:
            time.sleep(0.2)
    raise SystemExit("error: Chrome DevTools endpoint did not start")


class CDP:
    def __init__(self, ws_url: str) -> None:
        self.ws = websocket.create_connection(ws_url, timeout=20)
        self.next_id = 0

    def send(self, method: str, params: dict | None = None) -> dict:
        self.next_id += 1
        message_id = self.next_id
        self.ws.send(json.dumps({"id": message_id, "method": method, "params": params or {}}))
        while True:
            message = json.loads(self.ws.recv())
            if message.get("id") == message_id:
                if "error" in message:
                    raise RuntimeError(f"{method}: {message['error']}")
                return message.get("result", {})

    def evaluate(self, expression: str):
        result = self.send(
            "Runtime.evaluate",
            {"expression": expression, "returnByValue": True, "awaitPromise": True},
        )
        return result.get("result", {}).get("value")

    def close(self) -> None:
        self.ws.close()


def capture(chrome: str, shot: dict, base: str) -> dict:
    port = free_port()
    (ROOT / "build").mkdir(exist_ok=True)
    profile = Path(tempfile.mkdtemp(prefix="w2in-cdp-", dir=ROOT / "build"))
    process = subprocess.Popen(
        [
            chrome,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-first-run",
            "--no-default-browser-check",
            "--disable-extensions",
            "--remote-allow-origins=*",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={profile}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    cdp = None
    try:
        wait_for_devtools(port)
        request = urllib.request.Request(
            f"http://127.0.0.1:{port}/json/new?{urllib.parse.quote('about:blank')}", method="PUT"
        )
        with urllib.request.urlopen(request, timeout=5) as response:
            target = json.load(response)

        cdp = CDP(target["webSocketDebuggerUrl"])
        cdp.send("Page.enable")
        cdp.send("Runtime.enable")
        cdp.send(
            "Emulation.setDeviceMetricsOverride",
            {
                "width": shot["width"],
                "height": shot["height"],
                "deviceScaleFactor": 1,
                "mobile": shot["mobile"],
            },
        )
        url = f"{base.rstrip('/')}/{shot['page']}?lang={shot['lang']}&theme={shot['theme']}"
        if shot.get("hash"):
            url += f"#{shot['hash']}"
        cdp.send("Page.navigate", {"url": url})

        # Wait for the document, the theme override and the language switch.
        deadline = time.time() + 15
        state = None
        while time.time() < deadline:
            time.sleep(0.25)
            state = cdp.evaluate(
                "({ready: document.readyState, lang: document.documentElement.lang,"
                " theme: document.documentElement.dataset.theme,"
                " i18n: !!window.SiteI18n})"
            )
            if state and state.get("ready") == "complete" and state.get("lang") == shot["lang"] and state.get("theme") == shot["theme"]:
                break
        time.sleep(0.5)

        diagnostics = cdp.evaluate(
            "(() => { const nav = document.querySelector('.site-nav');"
            " const r = nav ? nav.getBoundingClientRect() : null;"
            " const s = nav ? getComputedStyle(nav) : null;"
            " return { title: document.title, lang: document.documentElement.lang,"
            " theme: document.documentElement.dataset.theme,"
            " innerWidth: innerWidth, innerHeight: innerHeight,"
            " nav: r ? { display: s.display, left: Math.round(r.left), top: Math.round(r.top),"
            " width: Math.round(r.width), height: Math.round(r.height) } : null,"
            " toggle: (() => { const t = document.querySelector('.nav-toggle'); if (!t) return null;"
            " const tr = t.getBoundingClientRect(); const ts = getComputedStyle(t);"
            " return { display: ts.display, visibility: ts.visibility, opacity: ts.opacity,"
            " left: Math.round(tr.left), top: Math.round(tr.top), width: Math.round(tr.width), height: Math.round(tr.height) }; })(),"
            " bodyBg: getComputedStyle(document.body).backgroundColor,"
            " release: document.querySelector('[data-release]')?.textContent.trim() || null }; })()"
        )

        image = cdp.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        OUT.mkdir(parents=True, exist_ok=True)
        target = OUT / shot["file"]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(base64.b64decode(image["data"]))
        return {"file": shot["file"], **diagnostics}
    finally:
        if cdp:
            cdp.close()
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
        shutil.rmtree(profile, ignore_errors=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chrome", help="path to Chrome or Chromium")
    parser.add_argument(
        "--group",
        choices=("default", "readability", "easyw2in", "all"),
        default="default",
        help="which screenshot set to capture",
    )
    parser.add_argument(
        "--base",
        default=BASE,
        help="site base URL (default: http://127.0.0.1:8000)",
    )
    args = parser.parse_args()
    chrome = find_chrome(args.chrome)
    shots = {
        "default": SHOTS,
        "readability": READABILITY_SHOTS,
        "easyw2in": EASYW2IN_SHOTS,
        "all": SHOTS + READABILITY_SHOTS + EASYW2IN_SHOTS,
    }[args.group]
    results = [capture(chrome, shot, args.base) for shot in shots]
    print(json.dumps(results, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

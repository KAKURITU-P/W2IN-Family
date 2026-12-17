# W2IN Family Portal

[???](README.ja.md) | [Portal](https://kakuritu-p.github.io/W2IN-Family/)

This repository contains the public portal site for the W2IN Family. It introduces RDP clients, the W2IN open Input spec, Input packages, and native tools for users and developers.

- Owner: KAKURITU-P
- Public URL: <https://kakuritu-p.github.io/W2IN-Family/>
- Public branch: `main`
- Deployment: GitHub Pages / GitHub Actions

## Screenshots

| Desktop / Light / Japanese | Desktop / Dark / English |
| --- | --- |
| ![Desktop light Japanese](docs/screenshots/desktop-light-ja.png) | ![Desktop dark English](docs/screenshots/desktop-dark-en.png) |

| Mobile / Light / Japanese | Mobile / Dark / English |
| --- | --- |
| ![Mobile light Japanese](docs/screenshots/mobile-light-ja.png) | ![Mobile dark English](docs/screenshots/mobile-dark-en.png) |

## Overview

The portal is a static site (HTML/CSS/JavaScript) published with GitHub Pages. Product data is managed in `data/` and rendered by `index.html` + `app.js`.

## Contents

- Product introductions and links (WingRDP, SWingRDP, W2In, W2In-Pads, WingRDPad VN/FX, EasyW2IN, WingRDPass)
- Download links (stable / pre-release / no release are distinguished in the source data)
- Third-party Input notices and source references
- Portal screenshots in `docs/screenshots/`

## Update and verification

- Update guide: [docs/UPDATE-PRODUCTS.md](docs/UPDATE-PRODUCTS.md)
- Verification notes: [docs/VERIFICATION.md](docs/VERIFICATION.md)
- Local check: `python -m http.server 8000` then open `http://localhost:8000/`

Release metadata is updated via `tools/update_releases.py` (uses `data/releases.json`). Follow the update guide before publishing.

## Security and notes

- This is a public portal repository; do not commit secrets or personal data.
- Product-specific compatibility, security, and limitations are documented in each product repository/release.

## Related projects

- [W2In](https://github.com/KAKURITU-P/W2In)
- [SWingRDP](https://github.com/KAKURITU-P/SWingRDP)
- [WingRDP](https://github.com/KAKURITU-P/WingRDP)

## License

Apache License 2.0. See [LICENSE](LICENSE).

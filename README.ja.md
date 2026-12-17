# W2IN Family Portal

[English](README.md) | [ポータル](https://kakuritu-p.github.io/W2IN-Family/)

W2IN Family の公開ポータルサイトです。RDP クライアント、公開 Input 規格 W2IN、Input パッケージ、ネイティブツールを、一般利用者と開発者の両方に向けて紹介しています。

- 主体: KAKURITU-P
- 公開 URL: <https://kakuritu-p.github.io/W2IN-Family/>
- 公開ブランチ: `main`
- デプロイ: GitHub Pages / GitHub Actions

## スクリーンショット

| PC・ライト・日本語 | PC・ダーク・英語 |
| --- | --- |
| ![PC ライト 日本語](docs/screenshots/desktop-light-ja.png) | ![PC ダーク 英語](docs/screenshots/desktop-dark-en.png) |

| スマートフォン・ライト・日本語 | スマートフォン・ダーク・英語 |
| --- | --- |
| ![スマートフォン ライト 日本語](docs/screenshots/mobile-light-ja.png) | ![スマートフォン ダーク 英語](docs/screenshots/mobile-dark-en.png) |

## 概要

ポータルは GitHub Pages で公開される静的サイト（HTML/CSS/JavaScript）です。製品データは `data/` で管理し、`index.html` と `app.js` で表示します。

## 内容

- 製品紹介とリンク（WingRDP、SWingRDP、W2In、W2In-Pads、WingRDPad VN/FX、EasyW2IN、WingRDPass）
- ダウンロード導線（安定版 / プレリリース / 未リリースは元データで区別）
- サードパーティ Input の notices / source 参照
- ポータルのスクリーンショット（`docs/screenshots/`）

## 更新と確認

- 更新手順: [docs/UPDATE-PRODUCTS.md](docs/UPDATE-PRODUCTS.md)
- 確認メモ: [docs/VERIFICATION.md](docs/VERIFICATION.md)
- ローカル確認: `python -m http.server 8000` を実行し `http://localhost:8000/` を開く

リリース情報は `tools/update_releases.py`（`data/releases.json` 使用）で更新します。公開前に更新手順を確認してください。

## セキュリティと注意

- 公開ポータルのリポジトリです。秘密情報や個人情報はコミットしないでください。
- 製品ごとの互換性・セキュリティ・制限は各製品リポジトリ/リリースを参照してください。

## 関連プロジェクト

- [W2In](https://github.com/KAKURITU-P/W2In)
- [SWingRDP](https://github.com/KAKURITU-P/SWingRDP)
- [WingRDP](https://github.com/KAKURITU-P/WingRDP)

## ライセンス

Apache License 2.0。[LICENSE](LICENSE) を参照してください。

# W2IN Family Portal

[English](README.md) | [ポータル](https://kakuritu-p.github.io/W2IN-Family/)

用途に合った W2IN Family 製品を見つけるためのポータルです。RDP クライアント、公開 Input 仕様 W2IN、すぐ使える Input パッケージ、制作ツールを比較し、ダウンロードやドキュメントへ移動できます。

- **こんな用途に**: どの W2IN Family 製品/ツールを使うか比較したい利用者、仕様やパッケージの入り口を探す開発者。
- **できること**: 製品概要の比較、ダウンロード/状態リンクの確認、サードパーティ notices 参照、ポータル更新情報の確認。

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

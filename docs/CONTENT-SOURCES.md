# コンテンツの参照元一覧

最終確認: 2026-12-16

このサイトの記述は、以下の一次情報から作成した。数値・機能・制限は出典に書かれている範囲だけを掲載し、利用者数・評価・受賞などの実績は追加していない。

## 製品とプロジェクト

| 対象 | 主な出典 | 用途 |
| --- | --- | --- |
| WingRDP | `H:\AIcoder\WingRDP\README.md`、<https://github.com/KAKURITU-P/WingRDP>、GitHub Releases API（v1.5.4） | 対応端末、画面構成、機能、署名鍵の注意 |
| SWingRDP | `H:\AIcoder\SWingRDP\README.md`、`docs/known-limitations.md`、<https://github.com/KAKURITU-P/SWingRDP>、Releases API（v1.3.0） | v1.3.0 の構成、対応端末、未検証事項、Legacy TCP |
| W2IN 公式 Wiki | <https://github.com/KAKURITU-P/W2In/wiki>（日本語）、<https://github.com/KAKURITU-P/W2In/wiki/Home-EN>（英語） | 規格解説・Input 開発・Runtime 実装の公式技術文書 |
| W2IN 規格 | <https://github.com/KAKURITU-P/W2In> の `README.md`、`spec/`（`01-overview.md`、`02-protocol.md`、`03-package-format.md`）、`docs/10-limitations.md`、`docs/17-input-developer-guide.md`、`spec-v1.0` タグ（制定コミット `e1abd50`、2026-12-15） | 名称、読み、設計思想、権限、セキュリティ、制限、1.0 制定 |
| W2IN のローカル参照 | `H:\AIcoder\SWingRDP\third-party\w2in`（上流 `2b0fed6` = v0.1.0-beta.9 のスナップショット） | SDK、スキーマ、参照実装の構成確認 |
| W2IN Box | W2In リポジトリの `README.md`、Releases API（v1.0.0） | 参照 Runtime、検証端末、v1.0.0 の位置付け |
| W2In-Pads | <https://github.com/KAKURITU-P/W2In-Pads> の `README.md`、Releases API（v1.0.1） | VN / FX パッケージ、署名、忠実性、未確認事項 |
| EasyW2IN | <https://github.com/KAKURITU-P/EasyW2IN> の `README.md`、`LICENSE`、`assets/favicon.svg`、`assets/ogp.png`、<https://easy.w2in.workers.dev/> | Web 制作ツール、Apache-2.0、Web公開中（Release は `data/releases.json` を参照）、Runtime ではない位置付け |
| 分割GODAN | <https://github.com/AoneSenbongi/SplitGODAN> の `README.md`、`LICENSE`、`docs/images/letters.png`、`docs/images/symbols.png`、`SplitGODAN-0.1.9.w2in` の manifest | 第三者 W2IN Input、MIT、v0.1.9、未署名の試作版、実機・実 RDP は未検証 |
| Journal OGP フォント | Google Fonts の Noto Sans JP、`tools/fonts/OFL.txt` | OGP 画像の日英描画（OFL-1.1、ビルド時のみ） |
| 418 Teapot | `D:\windows\Download\418-Teapot-1913.8.16.w2in` の `manifest.json`、`META-INF/publisher.json`、`META-INF/publisher.sig` | 418ページ限定の署名済み Input。作者 BC-KONGO、監修 KAKURITU-P、SHA-256 `961880ac03afeb4ba32c3c77b6679dbe394017cb2966dbc5c8902e54e4217af5` |
| WingRDPad VN | <https://github.com/KAKURITU-P/WingRDPad-VN> の `README.md`、Releases API（V1.0.1） | 機能、操作方法、TCP 接続 |
| WingRDPad FX | <https://github.com/KAKURITU-P/WingRDPad-FX> の `README.md`、Releases API（V1.0.1） | グリッド、プリセット、JSON |
| WingRDPass | <https://github.com/KAKURITU-P/WingRDPass> の `README.md`、Releases API（v0.1.0） | 暫定 RFCOMM リレー、未実装機能 |

## ライセンスと帰属

| 対象 | 出典 |
| --- | --- |
| WingRDP | リポジトリの `LICENSE`（Apache-2.0） |
| SWingRDP | リポジトリの `LICENSE`（Apache-2.0） |
| W2In / W2IN Box | リポジトリの `LICENSE` と `WOSP.md`（Apache-2.0 + W2IN Open Specification Policy） |
| W2In-Pads | リポジトリの `LICENSE`（Apache-2.0） |
| WingRDPad VN / FX | 各リポジトリの `LICENSE`（Apache-2.0） |
| WingRDPass | リポジトリの `LICENSE`（Apache-2.0） |
| アイコン | 各製品リポジトリの launcher icon。詳細は `NOTICE.md` |

## バージョン情報

- `data/releases.json` は 2026-12-15 時点の GitHub Releases のキャッシュ。
- 安定版は GitHub で `prerelease=false` の最新リリース、プレリリースは `prerelease=true` の最新リリース。
- 正式な情報は各リポジトリの GitHub Releases を参照する。更新は `python tools/update_releases.py`。

## 方針

- 未検証の機能を動作保証済みとして扱わない。
- W2IN のセキュリティを過大評価しない。
- 旧 Input Runtime APK を現行 SWingRDP の機能として紹介しない。
- 製品ごとのライセンスを一括りにしない。
- 存在しない実績・企業情報・連絡先を生成しない。
- 実際のアプリ画面ではない画像をスクリーンショットとして扱わない。

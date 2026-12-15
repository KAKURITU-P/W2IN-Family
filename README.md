# W2IN Family Portal

W2IN Family の公式総合ポータルサイト。RDP クライアント、公開 Input 規格 W2IN、Input パッケージ、ネイティブツールを、一般利用者と開発者の両方に向けて整理しています。

- 制作: KAKURITU-P
- 公開 URL: <https://kakuritu-p.github.io/W2IN-Family/>
- 公開ブランチ: `main`
- 状態: **公開済み（GitHub Pages / GitHub Actions）。**

> GitHub Pages で公開中です。デプロイは `.github/workflows/pages.yml` が行います。

## スクリーンショット

| PC・ライト・日本語 | PC・ダーク・英語 |
| --- | --- |
| ![PC ライト 日本語](docs/screenshots/desktop-light-ja.png) | ![PC ダーク 英語](docs/screenshots/desktop-dark-en.png) |

| スマートフォン・ライト・日本語 | スマートフォン・ダーク・英語 |
| --- | --- |
| ![スマートフォン ライト 日本語](docs/screenshots/mobile-light-ja.png) | ![スマートフォン ダーク 英語](docs/screenshots/mobile-dark-en.png) |

418 のイースターエッグ: [teapot-418.png](docs/screenshots/teapot-418.png)

可読性レビュー用の追加スクリーンショット（PC / タブレット / スマートフォン）は [docs/screenshots/readability/](docs/screenshots/readability/) にあります。

## 構成

```
W2IN-Family/
├── index.html              トップ（製品選択、一覧、関係図）
├── clients.html            WingRDP / SWingRDP と比較
├── w2in.html               W2IN 規格と W2IN Box
├── pads.html               W2In-Pads、ネイティブ Input、WingRDPass、第三者 Input
├── downloads.html          配布元、安定版 / プレリリース、導入手順
├── developers.html         Input 開発、権限、ホスト連携、開発資料、ポータル更新
├── about.html              開発者、ブランドの層、理念、ライセンス、連絡先
├── 404.html
├── 418.html                イースターエッグ（フッターの「418」から）
├── assets/
│   ├── css/site.css        デザインシステム（フレームワークなし）
│   ├── js/i18n.js          日本語 HTML → 英語辞書の切替
│   ├── js/site.js          ナビ、テーマ、Releases 表示、第三者 Input 表示
│   └── icons/              製品アイコン（帰属は NOTICE.md）
├── i18n/en.json            英語コンテンツ
├── data/releases.json      GitHub Releases のキャッシュ
├── data/third-party-inputs.json
├── tools/                  更新・検査・スクリーンショット用
├── docs/                   制作記録、デプロイ、更新手順、検証
└── .github/workflows/      Pages 公開と Release データの定期更新
```

## ローカルプレビュー

```powershell
cd H:\AIcoder\W2IN-Family
python -m http.server 8000
```

<http://localhost:8000/> を開く。英語表示は `i18n/en.json` を fetch するため、`file://` ではなく HTTP で表示してください。`?lang=en`、`?lang=ja` で言語を、`?theme=dark`、`?theme=light` でテーマを一時的に指定できます（スクリーンショット用。通常の切替はヘッダーの JA / EN とテーマボタン）。

## 検査

```powershell
python tools/check_links.py              # 内部リンク・アンカー
python tools/check_links.py --external   # 外部リンクも（ネットワーク必要）
python tools/check_i18n.py               # 英語キーの不足・未使用
python -m unittest discover -s tools -p "test_*.py"  # Release 更新のテスト
```

直近の確認結果:

| 検査 | 結果 |
| --- | --- |
| 内部リンク | 351 links / 9 HTML files、0 errors、0 warnings（2026-12-16） |
| 外部リンク | 0 errors、0 warnings |
| 英語キー | 640 keys、0 missing、0 unused（2026-12-16） |
| Lighthouse（Chromium、index / w2in / clients） | Accessibility 100、Best Practices 100、SEO 100 |
| ブラウザコンソール | 全9ページでエラーなし |
| 可読性レイアウト | 全9ページで横スクロールなし。表・コードは内部スクロール |
| GitHub Pages 公開 | 9ページ 200、404 / 418 / アセット / モバイル確認済み（2026-12-15） |

詳細は [docs/VERIFICATION.md](docs/VERIFICATION.md)。

## バージョン情報の更新

各製品の配布元は GitHub Releases です。ポータルは実行時に GitHub API を呼びません。

`.github/workflows/update-releases.yml` が1時間ごと（および手動実行）に `data/releases.json` を更新します。変更があるときだけコミットし、GitHub Pages のワークフローを dispatch します。

```powershell
python -m unittest discover -s tools -p "test_*.py"
python tools/update_releases.py
```

Stable は GitHub の Latest 指定を尊重し、Pre-release は draft を除いた最新版を使います。取得・検証に1つでも失敗した場合は既存データを一切書き換えません。`GITHUB_TOKEN` は環境変数からのみ読み、サイトには含めません。手順の詳細は [docs/UPDATE-PRODUCTS.md](docs/UPDATE-PRODUCTS.md)。

## GitHub Pages へのデプロイ

`.github/workflows/pages.yml` を同梱しています。リポジトリの **Settings → Pages → Source: GitHub Actions** を選び、`main` へ push すると、サイトに必要なファイルだけを `_site/` に集めて公開します。手動実行にも対応。

Release データの更新ワークフローが `data/releases.json` をコミットした場合も、`pages.yml` を明示的に dispatch して再デプロイします（`GITHUB_TOKEN` による push は別ワークフローを起動しないため）。

ブランチ配信（`main` / root）でも動きますが、その場合は `docs/` や `tools/` も公開物に含まれます。手順と注意は [docs/DEPLOY.md](docs/DEPLOY.md)。

## 編集

- 日本語は各 HTML に直接、英語は `i18n/en.json` に置く。
- 要素に `data-i18n="key"` を付け、同じキーを英語辞書に追加する。属性は `data-i18n-attr="aria-label:key"`。
- バージョンは HTML に直書きせず、`data-release="Repo"` で `data/releases.json` から表示する。
- 製品追加、第三者 Input の掲載、アイコンの扱いは [docs/UPDATE-PRODUCTS.md](docs/UPDATE-PRODUCTS.md)。

## 方針

- 広告・アクセス解析・追跡スクリプトなし。
- 外部 CDN、Web フォント、外部フレームワークへの依存なし。
- バックエンド不要の静的サイト。GitHub Pages のサブディレクトリ配信に対応。
- 未検証の機能を動作保証済みとして扱わない。W2IN のセキュリティを過大評価しない。
- 製品ごとのライセンスを一括して扱わない。

## ライセンス

- このサイトのオリジナルコードと文章: Apache License 2.0（[LICENSE](LICENSE)）。
- 各製品: それぞれのリポジトリのライセンス（[about.html#licenses](about.html#licenses)）。
- 製品アイコンの帰属と第三者表示: [NOTICE.md](NOTICE.md)。

サイトのライセンスは、紹介する製品や素材のすべてに適用されるわけではありません。

## 参照元

製品情報の出典は [docs/CONTENT-SOURCES.md](docs/CONTENT-SOURCES.md) にまとめています。バージョン情報は 2026-12-15 時点の GitHub Releases のキャッシュで、正式な情報は各リポジトリの Releases です。

## 未確認事項と今後の改善候補

- Safari、Firefox、実 Android / iOS 端末での表示。確認は Chromium（1440×900、390×844、1000×760）のみ。
- スクリーンリーダー実機による読み上げ確認（Lighthouse の自動監査のみ）。
- 英語表示は JavaScript が必要。JS 無効時は日本語のまま。
- 印刷 / PDF 出力の最終確認。
- `data/releases.json` はスナップショット。自動更新は開発者がスクリプトを実行する。
- 第三者 W2IN Input の掲載は仕組みのみで、掲載件数は 0。
- WingRDP / SWingRDP / W2IN の一部機能は upstream でも未検証。ポータルはそれを「未検証」と明記している。
- 418 ページは遊びのページで、通常のナビゲーションやエラー処理には影響しない。

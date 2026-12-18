# 検証記録

実施日: 2026-12-15

環境: Windows / Google Chrome 159.0.8154.59（ヘッドレス、CDP）/ Python 3.11.9 / git 2.49.0

## 1. リンク検査

```text
python tools/check_links.py
checked 327 links in 9 HTML files: 0 errors, 0 warnings

python tools/check_links.py --external
checked 327 links in 11 HTML files: 0 errors, 0 warnings
```

- 外部検査は作業中の一時 HTML 2 件が残っている時点で実行したが、それらに外部リンクはないため、最終 9 ファイルと同じ 327 リンクが対象。
- 内部リンクは `#fragment` の存在まで検査。
- 外部リンクは 2026-12-15 時点で到達可能だった。GitHub の将来の変更で無効になる可能性はある。

## 2. バイリンガル検査

```text
python tools/check_i18n.py
checked 617 keys: 0 missing, 0 unused
```

日本語は HTML、英語は `i18n/en.json`。キーの不足と未使用を検査した。

## 3. ブラウザ検査

Chrome 159 で 9 HTML ページ（index, clients, w2in, pads, downloads, developers, about, 404, 418）を順に開いた。

- コンソールエラー: 全ページ 0。
- 壊れた画像: 0。
- `data-release` の表示: clients / pads / downloads / w2in / home の該当箇所で GitHub Releases のタグに置換されることを確認（例: `v1.4.2 Stable`, `v0.1.0-beta.9 Pre-release`）。
- `data-release-assets`: downloads で配布ファイル名を表示。
- 言語切替（JA → EN）: `html lang="en"`、タイトル、ナビ、本文が英語になる。`clients.choose.a4` の内部リンクも英語版で保持される。
- テーマ切替: `data-theme` が dark ↔ light になり、`localStorage` に保存される。背景色の切替も確認。
- モバイルナビ（390×844 のエミュレーション）:
  - 初期: `aria-expanded=false`、nav は `display:none`。
  - 開く: `aria-expanded=true`、nav は高さ 369 px で表示。
  - Escape: 閉じ、フォーカスはトグルへ戻る。
  - 再び開く → 先頭リンクで `index.html` へ遷移。
- 横スクロール（390×844、全9ページ）: `scrollWidth` が 390 と一致。`developers.html` は最初 617 px に広がった（長いコードブロックがグリッドのトラックを押し広げた）ため、グリッド子要素に `min-width: 0` を追加して修正し、再確認した。

## 4. Lighthouse（Chromium）

| ページ | Accessibility | Best Practices | SEO |
| --- | --- | --- | --- |
| `index.html` | 100 | 100 | 100 |
| `w2in.html` | 100 | 100 | 100 |
| `clients.html` | 100 | 100 | 100 |

初回はフッターの「418」リンクのコントラスト比が 3.31:1 で減点された（Accessibility 96–97）。色を `--muted` に変更し、再計測で 100 になった。レイアウト修正後の最終 CSS でも `index.html` を再計測し、100 / 100 / 100 を確認。

## 5. スクリーンショット

`python tools/capture_screenshots.py` で 1440×900（PC、ライト / ダーク）、390×844（スマートフォン、ライト / ダーク）、1000×760（418）を撮影。詳細は [SCREENSHOTS.md](SCREENSHOTS.md)。

## 6. 公開後の検証（2026-12-15）

公開 URL: <https://kakuritu-p.github.io/W2IN-Family/>

デプロイ: GitHub Actions `Deploy portal to GitHub Pages`、run `49463115866`（3回目の試行で成功）、公開コミット `2a2f511`。Pages の Source は GitHub Actions（`build_type=workflow`）。

| 項目 | 結果 |
| --- | --- |
| 全9ページ | HTTP 200（index, clients, w2in, pads, downloads, developers, about, 404, 418） |
| CSS / JS / 画像 / JSON | HTTP 200。内部リンク巡回 271 件、エラー 0 |
| 404 | 存在しないパスで HTTP 404 + 独自 `404.html` |
| 418 | HTTP 200、タイトル `418 I'm a Teapot`、h1「私はティーポットです。」 |
| 日本語 / 英語 | EN 切替で `lang=en`、タイトル・本文が英語。JA に戻ることも確認 |
| ライト / ダーク | テーマ切替と `aria-pressed` を確認 |
| ダウンロード / Release リンク | 15 件すべて HTTP 200 |
| モバイル（390×844） | 全9ページで `scrollWidth=390`（横スクロールなし）。メニュー開閉可 |
| ブラウザコンソール | エラーなし |

初回の deploy ジョブは、`github-pages` 環境のブランチポリシーが `feature/portal-site` のみを許可していたため失敗した。既定ブランチを `main` に変更し、環境に `main` のポリシーを追加して再実行し、成功した。

## 7. 可読性レイアウトの再検証（2026-12-15）

目的: 中程度の横幅で右サイド列に本文が圧迫される問題の解消。

### 変更
- `.with-aside`: 2カラムは 1000px 以上。999px 以下は1カラムにし、サイド列を本文の下へ移動。
- 本文の行長: テキストは 72ch まで。表・コード・図はカラム幅をそのまま使う。
- 広い表（`.table-wide`）: 700px 以下で最小幅 42rem。`.table-wrap` 内で横スクロール。
- `pre`: `overflow-x: auto`、折り返しなし、`overscroll-behavior-x: contain`。

### 計測（Chrome 159 ヘッドレス、390 / 768 / 834 / 900 / 1024 / 1440）
- W2IN ページの本文幅: 1024px で 704px（2カラム）、900px で 860px、834px で 794px（1カラム）。
- 全9ページでページ全体の横スクロールなし（`scrollWidth = innerWidth`）。
- downloads の表（390px）: 表示領域 362px、内容 672px → 表内スクロール。
- developers のコードブロック（834px）: 最長 1145px の内容を 790px の枠内でスクロール。ページは広がらない。

### スクリーンショット
`docs/screenshots/readability/` の14点（[SCREENSHOTS.md](SCREENSHOTS.md)）。

### 未検証
- Safari / Firefox での折り返しとスクロールバーの見え方。
- 実機のタッチスクロール。

## 8. Release データの自動更新（2026-12-16）

- `tools/test_update_releases.py`: 16 tests、OK。Latest の尊重、draft 除外、Pre-release の選定、Release なし、HTTP 403 / 通信失敗時のデータ保全、不正データの拒否、未知リポジトリの拒否、無変更時の非更新を確認。
- 実 API との照合: 7リポジトリすべて取得。SWingRDP は `v1.1.7` が Latest だったため `data/releases.json` を v1.1.6 から更新。他の6リポジトリは既存値と一致。
- `python tools/check_links.py`: 351 links in 9 HTML files、0 errors、0 warnings。
- `python tools/check_i18n.py`: 640 keys、0 missing、0 unused。
- ブラウザ（Chrome、ローカル HTTP）: clients / downloads / w2in / pads を JA / EN で確認。SWingRDP `v1.1.7`、APK / SHA256SUMS の v1.1.7 リンク、未検証事項、W2IN Box v1.0.0 を表示し、コンソールエラー 0。
- レスポンシブ: 390 / 834 / 1440 px の clients / downloads / index / w2in / pads で横スクロールなし。
- GitHub Actions の定期実行と変更時のコミット・Pages dispatch は、ワークフロー定義とユニットテストで確認。実運用の実行結果は公開後に確認する。

## 9. EasyW2IN 掲載準備（2026-12-16）

作業ブランチ `feature/easyw2in-listing`。本番（`main` / GitHub Pages）への反映はまだ行っていない。

- 一次情報: <https://github.com/KAKURITU-P/EasyW2IN>（README、LICENSE: Apache-2.0）、<https://easy.w2in.workers.dev/>（HTTP 200、title `EasyW2IN`）。
- Release: GitHub Releases API で Release なし（`/releases/latest` は 404）。バージョン・ダウンロードリンクは表示せず、`data/releases.json` は `stable: null` / `prerelease: null`。Web アプリは公開中として扱う。
- 掲載: index の製品一覧と関係図、pads のページ内ナビと EasyW2IN 節、developers の開発資料、about のライセンス一覧。
- 公式素材: EasyW2IN の favicon を製品アイコン、1200×630 の OGP 画像を節内の公式イメージとして使用（どちらも原本を変更せず Apache-2.0 の帰属を `NOTICE.md` に記載）。製品スクリーンショットは未掲載。`docs/screenshots/easyw2in/` にはポータル画面の検証画像だけを置く。
- 検査: `check_links` 363 / 0 errors、`check_i18n` 663 / 0 missing / 0 unused、`update_releases` 17 tests OK。
- ブラウザ: JA / EN、ライト / ダーク。EasyW2IN の Web リンクと GitHub リンク、Release 未定表示、既存製品の表示、コンソールエラー 0。
- レスポンシブ: 390 / 834 / 1440 px で index / pads / developers / about / downloads に横スクロールなし。
- 未検証: GitHub Pages への本番反映（代表者の承認待ち）。EasyW2IN の実 Runtime 検証は製品側でも未完了。

## 10. 監査指摘の修正（2026-12-16）

作業ブランチ `audit/fixes-2026-12-16`。main への反映は代表者の承認待ち。

修正: A1、A3、A4、B1、B2、B3、B4、B5、B6、B7、B8、B9、B10、B11、B12、B13、B15、B16。A2（静的 OGP は日本語のまま）と B14（英語 kicker）は指示どおり変更していない。

- レスポンシブ: 9ページ × 日英 × 明暗 × 390 / 834 / 1440px = 108ケース、横スクロール 0。
- コンソール: 英語9ページでエラー 0、警告 0。
- Lighthouse: pads の Accessibility 97 → 100（target-size 解消）。index / clients / w2in / downloads は 100 / 100 / 100。
- リンク: 364件、0 errors。英語キー: 660件、0 missing、0 unused。
- 言語切替: JA → EN → JA で 129 個の平文要素が一致して復元。`data-i18n-html` のリンクも維持。
- Release 更新: 17 tests OK。無効トークンで exit 1・`data/releases.json` の SHA-256 不変。通常実行は `no changes`。
- 通信: about / 404 / 418 は `releases.json` と `third-party-inputs.json` を取得しない。index は `releases.json` のみ。pads は両方。
- 保存: localStorage の `w2in.lang` / `w2in.theme` のみ。Cookie / sessionStorage / IndexedDB なし。
- 公開物: 29ファイル。`wingrdpass.xml` は公開物から分離。内部パス・秘密情報なし。
- Actions: 権限は変更なし。checkout v4.4.0、setup-python v5.6.0、configure-pages v5.0.0、upload-pages-artifact v3.0.1、deploy-pages v4.0.5 を完全 SHA で固定。

## 11. 開発者ページの EasyW2IN 導線（2026-12-16）

作業ブランチ `feature/dev-easyw2in-entry`。本番反映は代表者の承認待ち。

- `developers.html` の上部に「Input の作り方」を追加し、EasyW2IN のビジュアル制作と、HTML / CSS / JavaScript によるコード制作を並列に表示した。
- ページ内ナビ、EasyW2IN の Web アプリ、`pads.html#easyw2in`、W2IN 規格、SDK、開発資料へのリンクを追加した。
- EasyW2IN が必須の開発環境ではないこと、公式 SDK の利用も必須ではないことを明記した。
- 検査: `check_links` 372 / 0 errors、`check_i18n` 680 / 0 missing / 0 unused、`update_releases` 17 tests OK。
- Lighthouse `developers.html`: Accessibility 100、Best Practices 100、SEO 100。
- レスポンシブ: 9ページ × 日英 × 明暗 × 390 / 834 / 1440px = 108ケース、横スクロール 0。
- ブラウザ: JA / EN、ライト / ダークで表示確認。コンソールエラー 0。
- 検証画像: `docs/screenshots/dev-easyw2in/`（desktop JA / EN dark、mobile JA）。

## 12. 418ページのお土産（2026-12-16）

作業ブランチ `feature/418-teapot-1913`。418ページ限定で `418 Teapot` 1913.8.16 を配布する。旧 1912.8.16 は Git 履歴に保全し、現行の配布対象から外した。

- 配布原本: `D:\windows\Download\418-Teapot-1913.8.16.w2in`（15,991 bytes）
- SHA-256: `961880ac03afeb4ba32c3c77b6679dbe394017cb2966dbc5c8902e54e4217af5`
- manifest: `dev.example.teapot418`、version `1913.8.16`、publisher `ddg173.bc-kongo`、specVersion `0.1`、protocol `1`
- Ed25519: `manifest.json` の生バイトに対して `META-INF/publisher.sig` を検証し、有効。公開鍵は旧版と同一（32 bytes）
- integrity: `content/` の全6ファイルが SHA-256 一致。manifest に未記載のコンテンツファイルなし
- 権限: `input.keyboard`、`input.text`（必須）、`display.info`（任意）
- 動作: Input のボタンで Win+S → 固定 MDN URL の文字入力 → Enter。入力マクロと紅茶の演出は旧版から変更なし
- 言語: Runtime の `uiLanguage`（`display.info` 承認時）。未承認時は端末言語（日本語 / 英語）
- 公開物: `assets/w2in/418-Teapot-1913.8.16.w2in`（原本を再圧縮・編集せずコピー）
- 検査: `check_links` 374 / 0 errors、`check_i18n` 692 / 0 missing / 0 unused、`update_releases` 17 tests OK
- Lighthouse `418.html`: Accessibility 100、Best Practices 100、SEO 100
- レスポンシブ: 9ページ × 日英 × 明暗 × 390 / 834 / 1440px = 108ケース、横スクロール 0
- ブラウザ: JA / EN、ライト / ダークで表示確認。コンソールエラー 0
- 検証画像: `docs/screenshots/418-souvenir/`（desktop JA / EN dark、mobile JA）

## 13. 謝辞への BC-KONGO 追加（2026-12-17）

- `w2in.html#credits` の Special Thanks に BC-KONGO を追加した。既存の2名の掲載内容は変更していない。
- 記載: Input の実用試験を通じた W2IN Box / SWingRDP のパッケージ情報表示改善への貢献、開発チームへの紅茶の差し入れ。
- 418 Teapot の製品名・418ページへのリンクは謝辞に含めていない。
- 日英切替、ライト / ダーク、390 / 834 / 1440px（9ページ × 108ケース）で横スクロールなし。
- Lighthouse `w2in.html`: Accessibility 100、Best Practices 100、SEO 100。
- リンク 374 / 0 errors、翻訳キー 692 / 0 missing / 0 unused、`update_releases` 17 tests OK。

## 14. Cloudflare Workers Static Assets 移行（2026-12-18）

作業ブランチ `feature/cloudflare-workers-assets`。Wrangler 4.173.1 の OAuth Device Authorization で Cloudflare Workers へ手動デプロイした。

- Worker: `family`、公開 URL: <https://family.w2in.workers.dev/>、Version ID `2accbc98-0e2f-4c54-b275-50bc1b7f8993`
- 配信: `_site` のみ（`wrangler.jsonc`、`tools/assemble_site.py`）
- 418: `/418` と `/418.html` は `run_worker_first` で Worker が処理し、HTTP 418 と `X-Robots-Tag: noindex` を返す。`418.html` に `<meta name="robots" content="noindex">` も追加
- 実測: `/` 200、`/clients` 200、`/missing-page` 404、`/418` 418、`/418.html` 418、`/assets/w2in/418-Teapot-1913.8.16.w2in` 200（SHA-256 `961880ac...7af5` 一致）
- `/clients.html` は Cloudflare の HTML 正規化で `/clients` へ 307（最終 URL は 200）。GitHub Pages は両方 200
- 108ケース（9ページ × 日英 × 明暗 × 390 / 834 / 1440px）で横スクロール 0
- 英語9ページのコンソール: 418 の document status 以外はエラーなし。418 の1件は 418 応答自体によるブラウザの記録で、スクリプトエラーではない
- 公開物: `_site` 31ファイル。`wrangler.jsonc`、`README.md`、`docs/` は 404
- 418 の内部取得: CSS、JavaScript、英語辞書は 200、リダイレクト 0。画像はインライン SVG のみ。紅茶 Input は 200 で SHA-256 一致
- EasyW2IN の Web アプリリンク（<https://easy.w2in.workers.dev/>）は HTTP 200
- 自動デプロイ: Workers Builds の Git 連携は未設定。API トークンを置く Actions デプロイは二重デプロイを避けるため撤去した

## 15. 分割GODAN の掲載（2026-12-18）

作業ブランチ `feature/split-godan-listing`。作者 AoneSenbongi の確認済みで、第三者 Input として `pads.html#third-party` に掲載した。

- 出典: <https://github.com/AoneSenbongi/SplitGODAN> の `README.md`、`LICENSE`（MIT）、`docs/images/letters.png`、`docs/images/symbols.png`、`SplitGODAN-0.1.9.w2in` の manifest
- バージョン: 0.1.9（リポジトリのパッケージ名）。専用 Release はなし
- 画像: `assets/img/third-party/split-godan/letters.png`（824×834、SHA-256 `06e98d47ad39d34dc29924123f993c0b1e1888ef1f3e2721b5c9767a19d45f2d`）、`symbols.png`（824×834、`f17c2d2928818eb9e629c3e5e07358ee418db64507f0b6edb287de06515aed93`）。原本を変更せず保存し、外部画像リクエストは行わない
- 表示: PC・タブレットは左に紹介文、右にプレビュー。スマートフォンは紹介文の下にプレビュー。画像は縦横比を維持
- 作者 README: 0.1.9 は自動テストと模擬接続で SDK 呼び出しを確認済み。Android 実機・実 RDP 表示は未検証。W2IN 適合性試験は未実施。未署名の試作版
- データ構造: `images`（任意）と `verification`（任意）を `data/third-party-inputs.json` に追加。画像なし Input も同じ renderer で表示
- 検証: 9ページ × 日英 × 明暗 × 390 / 834 / 1440px = 108ケース、横スクロール 0。pads の Lighthouse は 100 / 100 / 100。リンク 381 / 0 errors、翻訳キー 692 / 0 missing / 0 unused、`update_releases` 17 tests OK。コンソールエラー 0
- 画像なし経路: JSON を一時的に変更して確認し、原本へバイト単位で復元
- 公式 Input・W2IN 適合認証済みとしては扱っていない

## 16. 分割GODAN 掲載レイアウトと SWingRDP 1.3.0（2026-12-18）

作業ブランチ `feature/split-godan-layout`。Journal の WIP は `feature/w2in-journal`（`5b708dc`）に保持したまま、別ブランチで修正した。

- コミュニティ Input 一覧を `.prose` の外へ出し、shell 全幅にした。
- 製品名を独立した `h3`、作者・バージョン・ライセンスを `.product-meta` に整理し、リポジトリは `github.com/AoneSenbongi/SplitGODAN` の small-link に統一した。
- プレビュー画像は 1100px 以上で2列、それ未満は1列。最大 360px で縦横比を維持する。
- 作者 README の検証状況と、メンテナーによる追加確認（Android 実機・実 RDP 接続環境での拡大操作）を別項目にした。全機能の動作や W2IN 適合性は保証しない。
- `data/releases.json` を更新し、SWingRDP v1.3.0 と W2IN Box v1.1.1 を反映。`clients.html` の SWingRDP 記述を v1.3.0（ローカル Display ズーム、実験的な Runtime 拡張 API）に合わせ、未検証事項を更新した。
- 検証: 108ケースで横スクロール 0。pads の Lighthouse は 100 / 100 / 100。リンク 381 / 0 errors、翻訳キー 693 / 0 missing / 0 unused、`update_releases` 17 tests OK。ブラウザコンソールエラー 0。
- 表示: PC（1440px）は画像2列の左右配置、タブレット（834px）は画像1列の左右配置、スマートフォン（390px）は縦積み。
- 検証画像: `docs/screenshots/split-godan-layout/`。

## 17. 404ページ・称号バッジ・記事OGP（2026-12-18）

作業ブランチ `feature/notfound-and-title-badges`。

### 404ページ

- 418ページと共通のヒーロー構成（大きな `404`、見出し、説明、移動ボタン、右側の線画）。
- SVG は通常の矢印カーソルがコーヒーカップをドラッグする線画。選択枠、点線の移動軌跡、日英対応の吹き出しを含む。
- 小さな「ここかも？ / Maybe here?」から `418.html` へ遷移する。自動リダイレクトは行わない。
- `<base>` をビルド時に設定する。Cloudflare は `/`、GitHub Pages は `/W2IN-Family/`（`assemble_site.py --base-path`）。
- 深い階層 `/a/b/c` で HTTP 404 を返し、CSS、JavaScript、SVG、各移動先リンクが 200 であることを両環境のローカル再現で確認。
- 418ページの説明を「フッターまたは404ページの小さなリンクから到達」に最小修正。
- Lighthouse 404: Accessibility 100、Best Practices 100、SEO 100。12ケース（3幅 × 日英 × 明暗）で横スクロール 0。

### 称号バッジ

- 共通 `.title-badge` を使用。指定色は maintainer `#be67f0` / `#ffffff`、development-team `#0092fa` / `#ffffff`、contributor `#02c24f` / `#000000`。`font-weight: 700`。
- 実測コントラスト比: maintainer **3.29:1**、development-team **3.23:1**、contributor **8.83:1**。
- 紫・青の白文字は WCAG AA の通常文字 4.5:1 を満たさない。Lighthouse の `color-contrast` が Journal 一覧・記事ページで指摘。配色は代表指定のため変更していない。
- 記事一覧、記事ページ、共同著者、管理画面の著者表示・称号管理で共通スタイルを使用。称号なしは非表示、複数称号は並列表示。

### 記事OGP

- 公開記事ごとに 1200×630 の PNG を `_site/journal/<slug>/ogp.png` に生成。
- タイトル、概要、著者・共同著者、各称号、公開日を描画。長文は折り返して省略。
- Noto Sans JP（SIL OFL-1.1）を `tools/fonts/` に固定し、Pillow 13.0.0 を使用。外部画像生成 API や実行時生成は使わない。
- 下書き記事の OGP は生成しない。
- 記事ページに `og:image`、`og:image:width`、`og:image:height`、`og:image:alt`、`twitter:image`、`twitter:card=summary_large_image` を設定。
- 公開済み2記事と、長文・混在言語・複数著者・複数称号・称号なしのサンプルを目視確認。確認画像は `docs/screenshots/journal-ogp/`。
- 記事ページの `heading-order` 指摘は、公開済み記事本文の H3 → H5 によるもので、今回の配色やバッジとは別。

### 検証数値

- Python テスト 31 OK、Deno テスト 23 passed。
- 翻訳キー 833件、不足 0、未使用 0。リンク 397件、0 errors。
- 132ケース（ポータル9ページ + Journal 2ページ）× 日英 × 明暗 × 390 / 834 / 1440px で横スクロール 0。

## 18. 未検証

- Safari、Firefox、実 Android / iOS 端末、各社 WebView。
- スクリーンリーダー（NVDA / TalkBack など）による実機読み上げ。
- 印刷 / PDF。
- 高コントラストモード、200% ズームなどの支援技術設定。
- JavaScript 無効時の英語表示（仕様上は日本語のまま）。
- 実 RDP サーバーへの接続や、各 Android 製品の動作。ポータルは upstream の公開資料を要約している。

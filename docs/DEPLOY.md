# デプロイと公開

公開 URL（現行）: <https://family.w2in.workers.dev/>
公開 URL（旧・当面維持）: <https://kakuritu-p.github.io/W2IN-Family/>

最終確認: 2026-12-18

## 構成

- 完全な静的サイト。サーバー側の処理はない。
- HTML / CSS / JavaScript のみ。ビルドツールやフレームワークは必須ではない。
- すべてのリンクは相対パスで、ルート配信（Cloudflare Workers）と `/W2IN-Family/` のようなサブディレクトリ配信（GitHub Pages）の両方に対応する。
- 外部 CDN、Web フォント、広告、アクセス解析、追跡スクリプトは使わない。
- `.nojekyll` を配置し、Jekyll の処理を無効にする。

## 方法 A: Cloudflare Workers Static Assets（現行）

`wrangler.jsonc` は Worker 名 `family`、`assets.directory` `./_site`、`not_found_handling` `404-page`、`run_worker_first` に `/418`・`/418.html`・`/admin`・`/admin/*` を指定する。

```powershell
python -m pip install -r tools/requirements.txt
python tools/assemble_site.py
deno run -A npm:wrangler@4.173.1 login --device
deno run -A npm:wrangler@4.173.1 deploy
```

Node がある環境では `npx wrangler@4.173.1 login` / `npx wrangler@4.173.1 deploy`。

- 認証は Wrangler の OAuth Device Authorization を使用する。API トークンは不要。
- `wrangler.jsonc` は `keep_vars: true` を指定し、Cloudflare ダッシュボードで設定した変数・Secret をデプロイで削除しない。
- 独自 404 は `404.html`、418 は `418.html` として配信する。
- `/418` と `/418.html` は `run_worker_first` で Worker（`src/worker.js`）が処理し、HTTP 418 と `X-Robots-Tag: noindex` を返す。それ以外のパスは Worker を経由せず静的配信する。`/admin` と `/admin/*` は Access 検証のため Worker が処理する。
- 既定の HTML 正規化により `/clients.html` は `/clients` へ 307 リダイレクトする。canonical と OGP の URL は拡張子なしの最終 URL に合わせている。
- 無料枠で運用し、広告・アクセス解析は導入しない。

### 自動デプロイ（Workers Builds）

Cloudflare の Workers Builds の Git 連携を優先する。Cloudflare ダッシュボードで Worker `family` をリポジトリへ接続し、次を設定する。

- Production branch: `main`
- Build command: `python -m pip install -r tools/requirements.txt && python tools/assemble_site.py`（管理画面を含める場合は Access 設定後に `--with-admin`）
- Deploy command: `npx wrangler deploy`

これにより API トークンを GitHub に置かずに main 更新でデプロイできる。Git 連携の設定には Cloudflare ダッシュボードと GitHub の認証が必要なため、リポジトリ内のワークフローでは行わない。設定が完了するまでは手動の Wrangler デプロイを使う。

### Journal と管理画面

- 公開 Journal は `python tools/assemble_site.py` で `_site/journal/` に生成する。
- 管理画面は `python tools/assemble_site.py --with-admin` でのみ含める。Cloudflare Access の設定が完了するまで本番では使わない。
- GitHub Pages の `pages.yml` は `--with-admin` を使わない。
- 詳細は [JOURNAL.md](JOURNAL.md)。

## 方法 B: GitHub Pages（旧・当面維持）

`.github/workflows/pages.yml` が `main` への push または手動実行でサイトを公開する。

1. リポジトリの **Settings → Pages** を開く。
2. **Build and deployment → Source** を **GitHub Actions** にする。
3. `main` ブランチへ push する、または Actions から `Deploy portal to GitHub Pages` を手動実行する。
4. ワークフローが `_site/` にサイトだけを集めて artifact を作り、Pages へデプロイする。`tools/`、`docs/`、`README.md` などは公開物に含まれない。
5. 公開後、<https://kakuritu-p.github.io/W2IN-Family/> で確認する。

必要な権限は Pages 用ワークフロー内の `pages: write` と `id-token: write` のみ。外部の有料サービスは使わない。

## Release データの自動更新

`.github/workflows/update-releases.yml` が1時間ごと（毎時17分）と手動実行で `data/releases.json` を更新する。

- 変更があるときだけ `github-actions[bot]` 名義でコミットし、`pages.yml` を dispatch して GitHub Pages を再デプロイする。Cloudflare は Workers Builds が接続済みなら push からデプロイされる。変更がなければコミットも再デプロイもしない。
- 取得・検証に失敗した場合は既存データを保持し、ジョブを失敗させる。
- 更新ワークフローは `contents: write`（コミット）と `actions: write`（Pages ワークフローの dispatch）を使う。製品リポジトリへの書き込みは行わない。

詳細は [UPDATE-PRODUCTS.md](UPDATE-PRODUCTS.md)。

## 方法 C: ブランチからの配信

Actions を使わない場合:

1. **Settings → Pages → Source** で `Deploy from a branch` を選ぶ。
2. ブランチ `main`、フォルダ `/ (root)` を選ぶ。
3. ルートの `.nojekyll` により Jekyll は使われない。`docs/` などもそのまま配信されるため、方法 A より公開範囲が広くなる点に注意する。

## ローカル確認

```powershell
cd H:\AIcoder\W2IN-Family
python -m http.server 8000
```

<http://localhost:8000/> を開く。英語コンテンツは `i18n/en.json` を fetch するため、`file://` ではなく HTTP で表示する。

## 公開前チェック

- [x] `python tools/check_links.py --external`
- [x] `python tools/check_i18n.py`
- [x] PC / スマートフォン、ライト / ダーク、日本語 / 英語の表示
- [x] KAKURITU-P によるレビュー（`docs/REVIEW.md`）
- [x] KAKURITU-P の明示的な公開承認

## 公開結果

- 2026-12-18: Cloudflare Workers Static Assets へ `family` をデプロイ。URL: <https://family.w2in.workers.dev/>。Wrangler 4.173.1、OAuth Device Authorization。
- 2026-12-15: GitHub Pages を公開（旧）。URL: <https://kakuritu-p.github.io/W2IN-Family/>。workflow run `49463115866`、公開コミット `2a2f511`。
- 初回の Pages deploy ジョブは `github-pages` 環境のブランチポリシーが `feature/portal-site` のみを許可していたため失敗。既定ブランチを `main` に変更し、`main` のポリシーを追加して再実行した。
- 公開後の確認: `docs/VERIFICATION.md`。

## 未設定のもの

- カスタムドメイン: なし。Cloudflare は `*.workers.dev`、GitHub Pages は `*.github.io`。
- CNAME ファイル: なし。
- アクセス解析: なし（方針として導入しない）。
- Cloudflare Workers Builds の Git 連携: 未設定（手動の Wrangler デプロイで運用）。

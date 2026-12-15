# GitHub Pages へのデプロイ

公開 URL: <https://kakuritu-p.github.io/W2IN-Family/>

最終確認: 2026-12-15

## 構成

- 完全な静的サイト。サーバー側の処理はない。
- HTML / CSS / JavaScript のみ。ビルドツールやフレームワークは必須ではない。
- すべてのリンクは相対パスで、`/W2IN-Family/` のようなサブディレクトリ配信に対応する。
- 外部 CDN、Web フォント、広告、アクセス解析、追跡スクリプトは使わない。
- `.nojekyll` を配置し、Jekyll の処理を無効にする。

## 方法 A: GitHub Actions（同梱のワークフロー）

`.github/workflows/pages.yml` が `main` への push または手動実行でサイトを公開する。

1. リポジトリの **Settings → Pages** を開く。
2. **Build and deployment → Source** を **GitHub Actions** にする。
3. `main` ブランチへ push する、または Actions から `Deploy portal to GitHub Pages` を手動実行する。
4. ワークフローが `_site/` にサイトだけを集めて artifact を作り、Pages へデプロイする。`tools/`、`docs/`、`README.md` などは公開物に含まれない。
5. 公開後、<https://kakuritu-p.github.io/W2IN-Family/> で確認する。

必要な権限は Pages 用ワークフロー内の `pages: write` と `id-token: write` のみ。外部の有料サービスは使わない。

## Release データの自動更新

`.github/workflows/update-releases.yml` が1時間ごと（毎時17分）と手動実行で `data/releases.json` を更新する。

- 変更があるときだけ `github-actions[bot]` 名義でコミットし、`pages.yml` を dispatch して再デプロイする。変更がなければコミットも再デプロイもしない。
- 取得・検証に失敗した場合は既存データを保持し、ジョブを失敗させる。
- 更新ワークフローは `contents: write`（コミット）と `actions: write`（Pages ワークフローの dispatch）を使う。製品リポジトリへの書き込みは行わない。

詳細は [UPDATE-PRODUCTS.md](UPDATE-PRODUCTS.md)。

## 方法 B: ブランチからの配信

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

- 公開日: 2026-12-15
- URL: <https://kakuritu-p.github.io/W2IN-Family/>
- 方式: GitHub Actions（Source: GitHub Actions、`build_type=workflow`）
- ワークフロー実行: run `49463115866`（3回目の試行で成功）
- 公開コミット: `2a2f511`
- 初回の deploy ジョブは `github-pages` 環境のブランチポリシーが `feature/portal-site` のみを許可していたため失敗。既定ブランチを `main` に変更し、`main` のポリシーを追加して再実行した。
- 公開後の確認: `docs/VERIFICATION.md` の「公開後の検証」。

## 未設定のもの

- カスタムドメイン: なし（`*.github.io` のまま）。
- CNAME ファイル: なし。
- アクセス解析: なし（方針として導入しない）。

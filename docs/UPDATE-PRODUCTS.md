# 製品情報とリリース情報の更新手順

最終確認: 2026-12-16

## 情報の置き場所

| 情報 | ファイル |
| --- | --- |
| 日本語の本文 | 各 `*.html` に直接 |
| 英語の本文 | `i18n/en.json` |
| 最新バージョン・配布ファイル名 | `data/releases.json` |
| 第三者 Input の一覧 | `data/third-party-inputs.json` |
| 製品アイコン | `assets/icons/`（帰属は `NOTICE.md`） |

バージョンは `data/releases.json` だけに置き、HTML に直接書かない（`data-release` / `data-release-assets` 属性で表示する）。

## バージョン情報の更新

`data/releases.json` は GitHub Actions が1時間ごとに更新する（`.github/workflows/update-releases.yml`）。手動実行もできる。

### 自動更新

- 1時間間隔（毎時17分、cron `17 * * * *`）と `workflow_dispatch` に対応する。
- 対象は `tools/update_releases.py` の `REPOSITORIES` に固定した8リポジトリだけ。ポータルで公開していない製品を自動で追加しない。
- EasyW2IN は Web アプリとして公開中。表示するバージョンやダウンロードリンクは `data/releases.json` の取得結果に従い、存在しないものを作らない。
- Stable は GitHub の `/releases/latest`（Latest 指定）を尊重し、Pre-release は draft を除いた最新の公開版から選ぶ。
- タグ、名称、公開日、公開済みアセット名を保存する。
- API エラー、通信障害、レート制限（HTTP 403 / 429）では `data/releases.json` を一切書き換えず、前回の正常データを保持してジョブを失敗させる。
- 正常に取得できた「Release なし」は `null` として保存し、取得失敗とは区別する。
- 取得結果を検証してから JSON を生成し、既存内容と変わらなければファイルもコミットも更新しない。変更時だけコミットし、`pages.yml` を明示的に dispatch して再デプロイする。
- `GITHUB_TOKEN` はワークフロー内だけに渡す。サイトの HTML / JavaScript には絶対に置かない。
- 公開サイトは実行時に GitHub API を呼ばない。`data/releases.json` の読み込みに失敗しても、各製品の GitHub Releases へのリンクは残る。

### 手動更新

```powershell
python -m unittest discover -s tools -p "test_*.py"
python tools/update_releases.py --dry-run
python tools/update_releases.py
git diff data/releases.json
```

- `--dry-run` は書き込まずに生成結果を表示する。
- 通常の実行は、全リポジトリの取得と検証に成功した場合だけ書き込む。1つでも失敗すると終了コード 1 で、既存ファイルを変更しない。
- `checkedAt` はデータ内容を最後に更新した日（UTC）。変更がない実行では更新しない。
- Actions の定期実行は混雑時に遅れることがある。

W2IN 規格の版（1.0）は `data/releases.json` の製品 Release とは別に管理する。規格の制定・改訂は `w2in.html` と `docs/CONTENT-SOURCES.md` を更新し、製品 Release の自動更新の対象にしない。

## 製品の追加

1. `tools/update_releases.py` の `REPOSITORIES` にリポジトリ名を追加する。ポータルで公開する製品だけを追加し、未掲載製品を自動で加えない。
2. `data/releases.json` を更新する（上記スクリプト）。
3. 該当ページ（`clients.html`、`pads.html`、`w2in.html` など）に製品の節を追加する。既存の `.product` 行を雛形にする。
4. `data-release="リポジトリ名"` の span を置く。JavaScript が無い場合に備え、GitHub Releases へのリンクをフォールバックとして中に入れる。
5. ダウンロード表（`downloads.html`）の安定版またはプレリリースの表に行を追加する。`data-release-assets` も使える。
6. トップの一覧（`index.html`）と関係図を更新する。
7. 日本語の本文に `data-i18n="page.key"` を付け、`i18n/en.json` に同じキーの英語を追加する。
8. `python tools/check_i18n.py` と `python tools/check_links.py` を実行する。

## 既存製品の説明変更

- 日本語を HTML で直し、同じ `data-i18n` キーの英語を `i18n/en.json` で直す。
- 一次情報（README、Release Notes、LICENSE）を確認し、`docs/CONTENT-SOURCES.md` を更新する。
- 「未検証」と書かれている事項を「動作する」と書き換えない。
- 製品のライセンスが異なる場合は、`about.html#licenses` の一覧も個別に更新する。

## 第三者 W2IN Input の掲載

### 方針

- 作者本人の掲載許可があるものだけ。
- ライセンスが明示されているものだけ。
- ポータルは `.w2in` ファイルを再配布しない。HTTPS の公開ページへリンクするだけ。
- バージョンは作者の公開情報に従う。ポータルでビルドし直さない。
- 許可が確認できないもの、転載物、改変の経緯が不明なものは掲載しない。

### データ形式

`data/third-party-inputs.json` の `items` 配列に追加する。

```json
{
  "name": "Example Pad",
  "author": "Example Author",
  "url": "https://example.com/example-pad",
  "version": "1.0.0",
  "license": "MIT",
  "description": {
    "ja": "短い日本語の説明。\n\n2段落目。",
    "en": "A short English description.\n\nSecond paragraph."
  },
  "verification": {
    "ja": "作者 README に基づく検証状況。",
    "en": "Verification status from the author's README."
  },
  "images": [
    {
      "src": "assets/img/third-party/example/letters.png",
      "width": 824,
      "height": 834,
      "alt": { "ja": "画像の内容。", "en": "What the image shows." },
      "caption": { "ja": "英字配列", "en": "Letter layout" }
    }
  ]
}
```

- `url` は `https://` のみ。表示時に検証する。
- `description` は言語ごとに書く。片方が無い場合は他方にフォールバックする。段落は `\n\n` で区切る。
- `verification` は任意。作者 README の範囲を超えず、未検証の機能を保証済みとして書かない。
- `images` は任意。`src` は `assets/` 配下のローカル画像だけを使い、表示時に同一オリジンと画像拡張子を検証する。外部画像は読み込まない。
- `width` / `height` は原本のピクセル寸法を書き、縦横比を維持して切り抜かない。
- 画像の出典・作者・ライセンスは `NOTICE.md` に記録する。
- 作者名・ライセンス・バージョンは省略可能だが、確認できたものは必ず書く。
- 一覧は `pads.html#third-party` に表示される。空のときは空状態の文言が出る。

## アイコンの追加

1. 原本のリポジトリとライセンスを確認する。
2. 元のファイルを変更せず `assets/icons/` に置く（変換した場合はその旨を記録）。
3. `NOTICE.md` の帰属表に追加する。
4. 製品名の近くに装飾画像として `alt=""` で置く。意味のある画像なら alt を付ける。

## 検査

```powershell
python -m http.server 8000
python tools/check_links.py
python tools/check_links.py --external
python tools/check_i18n.py
```

- 内部リンクと `#fragment` は常に検査する。
- 外部リンクはネットワークが必要。403 / 429 は警告として扱われる。
- 英語キーの追加漏れは `check_i18n.py` がエラーにする。未使用キーは警告になる。

## 表記

- 公開物では正式な製品名・プロジェクト名だけを使う。内部の呼称や組織の略称は載せない。
- 開発者表記は `KAKURITU-P` とする。
- 存在しない連絡先、実績、利用者数、評価を作らない。

## イースターエッグ

`418.html` はフッターの「418」からのみ到達できる遊びのページ。通常のナビゲーションには追加しない。HTTP 418 の説明は維持し、通常のエラー処理とは結び付けない。

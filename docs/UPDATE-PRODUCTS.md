# 製品情報とリリース情報の更新手順

最終確認: 2026-12-15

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

```powershell
python tools/update_releases.py
git diff data/releases.json
```

- GitHub Releases API を問い合わせ、各リポジトリの最新 Stable と最新 Pre-release を保存する。
- `GITHUB_TOKEN` は環境変数からのみ読む。サイトの HTML / JavaScript には絶対に置かない。
- レート制限（HTTP 403 / 429）、タイムアウト、通信失敗時は既存の値を保持し、警告を表示する。スクリプトの終了コードは 1 になるが、データは壊れない。
- 公開サイトは実行時に GitHub API を呼ばない。`data/releases.json` の読み込みに失敗しても、各製品の GitHub Releases へのリンクは残る。

## 製品の追加

1. `tools/update_releases.py` の `REPOSITORIES` にリポジトリ名を追加する。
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
    "ja": "短い日本語の説明。",
    "en": "A short English description."
  }
}
```

- `url` は `https://` のみ。表示時に検証する。
- `description` は言語ごとに書く。片方が無い場合は他方にフォールバックする。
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

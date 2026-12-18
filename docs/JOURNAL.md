# W2IN Journal（W2IN通信）

最終確認: 2026-12-18

## 目的

W2IN と関連製品について、開発者・利用者・第三者が記事を寄稿できるコーナーです。公式 Release Notes や規格文書とは別に、開発記録、技術解説、設計の考察、実機検証、失敗談、所感、改善提案を掲載します。

- 公開: <https://family.w2in.workers.dev/journal/>
- 管理: <https://family.w2in.workers.dev/admin/>
- 寄稿案内: <https://family.w2in.workers.dev/journal/contribute/>

## 公開側の構成

- `journal/index.html`: 記事一覧。タイトル、概要、著者、称号、公開日、タグ、記事言語。
- `journal/<slug>/index.html`: 記事ページ。本文、著者、公開日・更新日、翻訳リンク。
- `journal/contribute/index.html`: `journal/CONTRIBUTING.md` から生成する寄稿案内。
- 記事がない場合は空状態と寄稿案内を表示する。架空の記事は生成しない。
- 記事本文は Markdown から静的 HTML を生成する。raw HTML は無効で、リンクと画像はビルド時に検証する。
- 既存ポータルのヘッダー・フッター・日英切替・テーマ切替を再利用する。

## 記事情報の管理

記事は `journal/articles/<slug>/` に置く。

```text
journal/
├── authors.json
├── CONTRIBUTING.md
└── articles/
    └── example-slug/
        ├── article.json
        ├── body.ja.md          # 記事言語が ja の場合
        ├── body.en.md          # 記事言語が en の場合
        └── images/
            └── example.png
```

`article.json` の主な項目:

| 項目 | 内容 |
| --- | --- |
| `slug` | ディレクトリ名と同じ slug（小文字英数字とハイフン） |
| `language` | `ja` または `en`。1記事1言語 |
| `title` / `summary` | `{ "ja": "...", "en": "..." }`。記事言語の値が必要 |
| `authors` | `authors.json` の著者 ID の配列 |
| `coAuthors` | 任意の共著者 ID |
| `profileUrl` | 任意。`https://` の公開プロフィール |
| `publishedAt` / `updatedAt` | `YYYY-MM-DD` |
| `categories` / `tags` | 文字列の配列 |
| `translations` | 任意。`{ "en": "other-slug" }` |
| `body` | `{ "<language>": "body.<language>.md" }` |
| `images` | 任意。`{ "path": "images/example.png", "alt": {...}, "caption": {...} }` |
| `draft` | `true` の場合は公開しない |

- 翻訳記事は別 slug の記事とし、`translations` で関連付ける。
- 下書きは `draft: true` で管理できるが、公開 GitHub リポジトリ上のブランチや PR は非公開領域ではない。
- 画像は記事ディレクトリ内のローカル画像のみ。外部画像はビルドで拒否する。
- 著者情報と称号は本文から分離し、`authors.json` だけで管理する。

## OGP画像

- 公開記事ごとに `_site/journal/<slug>/ogp.png`（1200×630 PNG）をビルド時に生成する。
- タイトル、概要、著者・共同著者、各称号、公開日を描画する。
- 長い文字列は折り返して省略し、称号は指定色のバッジで描く。
- フォントは `tools/fonts/NotoSansJP-VF.ttf`（SIL OFL-1.1、ビルド時のみ）。実行時の動的生成や外部画像生成 API は使わない。
- 下書き記事の OGP は生成しない。
- 記事ページの `og:image`、`og:image:width`、`og:image:height`、`og:image:alt`、`twitter:image` は生成画像を参照し、`twitter:card` は `summary_large_image` とする。個別記事以外は共通 OGP のまま。

## 著者と称号

`journal/authors.json`:

```json
{
  "authors": {
    "example": {
      "name": "Example Author",
      "profileUrl": "https://example.com/",
      "titles": ["maintainer"]
    }
  }
}
```

| 称号 | 意味 |
| --- | --- |
| `development-team` | W2IN Family 関連製品の公式開発チームとして活動する著者・執筆主体 |
| `maintainer` | ポータルと Journal の管理、記事の精査・編集、掲載承認を担当する者 |
| `contributor` | 継続的・積極的に寄稿や技術情報を提供している者 |
| 称号なし | 一般寄稿者。著者名のみ表示 |

- 複数の称号を保持できる。
- 称号は表示上の区分であり、記事の正確性や上下関係を保証しない。
- 称号の付与・変更はメンテナーが行う。
- 称号は管理画面の Access 権限とは独立している。`Maintainer` と表示されているだけでは管理 API は利用できない。
- W2IN 規格の `CONTRIBUTORS.md` や GitHub の権限とは独立している。
- バッジは `title-badge--<id>` の共通スタイル。指定色は maintainer `#be67f0`、development-team `#0092fa`、contributor `#02c24f`。
- 白文字の紫・青は WCAG AA 通常文字（4.5:1）を満たさない（実測 3.29:1、3.23:1）。緑は 8.83:1。配色は代表指定のため変更していない。

## 寄稿手順（一般寄稿者）

1. GitHub Issue でテーマと W2IN との関連を相談する。
2. 原稿を Pull Request で提出する。記事ディレクトリ、`article.json`、本文 Markdown、画像を追加する。
3. メンテナーが W2IN 関連性、正確性、著作権・ライセンス、個人情報・秘密情報、誹謗中傷・宣伝、誤解を招く表現を確認する。
4. 必要なら修正依頼・差し戻しを行う。
5. 承認後に main へマージされ、Journal に公開される。

Cloudflare アカウントは不要。寄稿は自由だが、掲載を無条件に保証しない。運営側と異なる意見であることだけを理由に拒否しない。

## ビルド

```powershell
python -m pip install -r tools/requirements.txt

# 公開 Journal のみ（GitHub Pages と通常の Cloudflare 公開）
python tools/assemble_site.py

# 管理画面を含める（Cloudflare Access 設定後のみ）
python tools/assemble_site.py --with-admin
```

- `tools/build_journal.py` が `_site/journal/` を生成する。
- `tools/assemble_site.py` は既存の公開ファイルを集め、Journal を追加する。
- OGP 生成には Pillow と `tools/fonts/NotoSansJP-VF.ttf`（OFL-1.1）を使う。フォントは公開物に含めない。
- `--with-admin` を付けた場合だけ `admin/` を `_site/admin/` に含める。GitHub Pages 用の `pages.yml` は付けない。
- `_site/` は `.gitignore` 済み。

## 管理画面 `/admin`

管理画面はメンテナーの補助ツールであり、GitHub からの直接寄稿を置き換えない。

画面は4つのセクションに分かれる。

- **記事一覧**: main 上の記事を、公開中 / `draft: true` / 記事言語つきで表示する。Draft PR は公開ブランチ上の別物として説明する。
- **記事作成・編集**: タイトル（日英）、概要（日英）、slug（タイトルからの生成補助）、記事言語、主著者・共同著者、公開日・更新日、カテゴリ、タグ、翻訳先、プロフィールURL、下書き、Markdown本文、画像添付をフォームで編集する。`article.json` は内部形式として保持し、フォームと双方向に同期する。JSON は折り畳みの詳細設定からも編集できる。
- **著者・称号管理**: 著者ID、表示名、プロフィールURL、複数の称号（開発チーム / メンテナー / コントリビューター）をフォームで編集する。記事を作成せず、`authors.json` 単独の Draft PR を提案できる。
- **下書き管理**: 複数の下書きを localStorage に保存し、読み込み・削除・JSON 書き出し・読み込みができる。下書きには元ファイルの SHA と元内容を保存し、提案時に main と照合する。

執筆支援:

- Markdown プレビュー（見出し、太字、リンク、引用、コード、表、画像）
- 見出し・太字・リンク・引用・コード・表の挿入補助
- 画像の追加、代替テキスト、本文への挿入
- GitHub 提案前の差分表示
- 未入力・不正値・編集競合のメッセージ
- 未保存変更がある場合の離脱警告

管理画面は main へ直接書き込まない。提案は 1 記事（または `authors.json`）単位で検証する。

## Cloudflare Access の設定手順

管理画面と管理 API は Cloudflare Access で保護する。**Worker 全体を非公開にしない。**

1. Cloudflare アカウントで Zero Trust を有効にする。
2. Zero Trust → Access → Applications で Self-hosted アプリケーションを追加する。
3. 名称を `W2IN Journal Admin` とする。
4. ドメインを `family.w2in.workers.dev` とし、パスを `admin*`（または `/admin` と `/admin/*`）にする。`/journal/` や `/` は対象外。
5. Identity provider を設定する。Cloudflare アカウントを IdP にする方式を第一候補とする。
6. Allow ポリシーを作り、許可するメンテナーのメールアドレスを明示列挙する。`Everyone` や広いメールドメイン許可は使わない。
7. セッション期間を決める（例: 8時間）。
8. アプリケーションの AUD タグとチームドメイン（`<team>.cloudflareaccess.com`）を控える。
9. Worker の環境変数/Secret を設定する:
   - `ACCESS_TEAM_DOMAIN`
   - `ACCESS_AUD`
   - `ADMIN_EMAILS`（カンマ区切りの許可リスト）
   - `ADMIN_ORIGIN`（`https://family.w2in.workers.dev`）
   - `ADMIN_PUBLIC_IDENTITIES`（任意。`{"admin@example.com":"octocat"}` のような公開識別子の対応。PR 本文にはメールを出さない）
10. 管理画面に未認証でアクセスできないこと、公開 Journal はログインなしで読めることを確認する。

Worker は `Cf-Access-Jwt-Assertion` ヘッダーを検証する。Static Assets の内部ルーターは `ctx.access` をユーザー Worker へ渡さないため、`ctx.access` だけに依存しない。JWT は RS256、`kid`、`iss`、`aud`、`exp`、`nbf`、メールアドレスを確認する。JWKS はチームドメインから取得して短期間キャッシュする。

### 既定拒否

`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD`、`ADMIN_EMAILS` のいずれかが未設定の場合、`/admin` と `/admin/*` はすべて 403 になる。管理画面の HTML も返さない。管理 API も同じ。

## GitHub App の設定手順

1. GitHub の Settings → Developer settings → GitHub Apps → New GitHub App。
2. 名称（例: `W2IN Journal Admin`）と Homepage URL を設定する。
3. Webhook は無効にする（この連携では使わない）。
4. Repository permissions:
   - Contents: Read and write
   - Pull requests: Read and write
   - Metadata: Read-only（必須）
5. インストール先を限定し、`KAKURITU-P/W2IN-Family` のみにインストールする。
6. App ID、インストール ID、生成した秘密鍵（PEM）を控える。秘密鍵はリポジトリに置かない。
7. Worker の Secret を設定する:
   - `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY`（PEM）
   - `GITHUB_INSTALLATION_ID`
   - `GITHUB_REPOSITORY`（`KAKURITU-P/W2IN-Family`。省略時も同じ）
8. 管理画面の「GitHubへ提案」で Draft PR が作られることを確認する。

GitHub App の認証情報は Worker の Secrets のみに置く。ブラウザ JS、静的アセット、リポジトリ、公開ログには置かない。

GitHub App が未設定でも公開 Journal は動作する。管理画面の一覧取得・提案だけが利用できなくなる。

## 代表者による手動設定が必要な項目

- Cloudflare Zero Trust の有効化、Access アプリケーション、IdP、許可ポリシー
- GitHub App の作成と W2IN-Family へのインストール
- Worker Secrets（Access と GitHub App）
- Workers Builds の Git 連携（使用する場合）
- main へのマージ承認

## 無料枠での運用見通し

- 公開 Journal は Workers Static Assets の静的配信。リクエスト課金の対象になる Workers の動的処理は、`/418` と管理 API のみ。
- Cloudflare Access は無料枠（少人数のチーム向け）を想定。
- GitHub App、GitHub Actions、GitHub リポジトリは無料枠で運用できる。
- D1、KV、R2、Durable Objects、外部 CMS は導入しない。
- 有料プランへの変更や課金設定は行わない。
- 正確なリクエスト数・ビルド時間の上限は Cloudflare の現行ダッシュボードで確認する。

## セキュリティ設計

- 管理系は Access JWT を Worker 側で検証する。クライアント側の表示制御だけに依存しない。
- 許可リストにないメールは拒否する。Cloudflare アカウントを持っているだけでは許可しない。
- `ctx.access` は Static Assets の内部ルーターで渡らないため、JWT ヘッダーを直接検証する。
- 認証情報が未設定なら既定拒否（403）。
- 書き込み API は `Origin`、`X-W2IN-CSRF: 1`、JSON Content-Type、`Sec-Fetch-Site` を確認する。
- CORS ヘッダーは返さない。OPTIONS は許可しない。
- パスは `journal/articles/<slug>/...` と `journal/authors.json` の許可リストのみ。`..`、絶対パス、未知の拡張子を拒否する。
- 記事画像は `images/` 直下の許可形式のみ。拡張子、magic bytes、サイズ、symlink、ディレクトリを検証し、検証済みファイルだけを公開物へコピーする。
- 読み込み時のファイル SHA を変更提案時に main と照合し、競合時は PR を作らず 409 と対象パスを返す。
- slug・著者 ID は正規表現で制限し、サイズ上限を設ける。
- `article.json` から `titles` などの称号フィールドを拒否する。称号は `authors.json` だけで管理する。
- GitHub App は最小権限（Contents / Pull requests）とし、main へ直接 push しない。作業ブランチと Draft PR だけを作る。
- PR 本文には Access の認証メールを書かず、`ADMIN_PUBLIC_IDENTITIES` の公開識別子と記事著者 ID を区別して表示する。
- 下書きは localStorage またはファイル。PR ブランチは公開リポジトリ上にあるため秘密ではない。
- 管理 HTML/JS/CSS は GitHub Pages の公開物に含めない。Cloudflare でも Access 検証後にだけ配信する。
- 管理レスポンスは `Cache-Control: no-store`、CSP、`X-Frame-Options: DENY`、`nosniff` を付ける。
- 公開記事の Markdown は raw HTML を無効化し、http(s)/mailto/相対リンクとローカル画像だけを許可する。
- 広告・アナリティクス・追跡は導入しない。

## 検証済み

- 公開 Journal のビルドテスト 14件（空状態、複数記事、称号、複数称号、翻訳、下書き除外、長文/コード/表/画像、raw HTML のエスケープ、外部画像・欠損画像の拒否、未知の称号の拒否、許可外拡張子・偽PNG・過大画像・画像ディレクトリ・symlink の拒否、記事OGPの生成・1200×630・メタタグ、下書きOGPの非生成、長文・混在言語・複数著者のOGP）。
- Deno テスト 23件（Access JWT の正常・期限切れ・aud/iss 不一致・不正署名・alg none・JWKS 失敗、許可・不許可メール、CSRF/Origin/Content-Type、パストラバーサル、称号の不正変更、公開識別子とメールの分離、expected SHA の検証と競合時の書き込み抑止、GitHub App JWT と PR 作成のモック）。
- 公開 Journal のブラウザ表示: 記事なし、2記事、称号の有無、翻訳リンク、表・コード・引用・画像、390/834/1440px、日英・明暗。
- 管理画面のフォーム UI（API スタブ）: フォームと JSON の双方向同期、主著者・共同著者の追加と並べ替え、複数称号・称号なし、Markdown プレビュー（表を含む）、差分、下書きの SHA 保存・復元、記事提案、著者単独提案を確認。日英のラベル・ボタン・状態・入力エラーを確認し、EN 表示に日本語の残存なし。
- 管理画面のレスポンシブ: 390 / 834 / 1440px × 日英 × 明暗 = 12ケース、横スクロール 0。Lighthouse は Accessibility 100、Best Practices 100。
- `wrangler dev` で `/admin`、`/admin/`、`/admin/index.html`、`/admin/api/session` が 403。`/` は 200、`/418` は 418、存在しないパスは 404。
- 管理パスの迂回: `//admin/`、`/admin%2Findex.html` などは `/admin/` へ 307、または 403/404 となり、管理 HTML は返らない。`/ADMIN/` は 404。
- 管理画面は `--with-admin` を付けた場合だけ `_site/admin/` に含まれる。

## 未検証

- Cloudflare Access アプリケーションの実設定と実ログイン。
- GitHub App の実作成・インストール・実 PR 作成。
- Workers Builds の Git 連携と自動デプロイ。
- 実メンテナーによる管理画面の操作。
- 同時編集の競合検出は自動試験済み。実環境での同時編集の再現は未実施。
- 初回記事の内容・著者・公開時期。

## 初回記事

初回記事は作成していない。テーマ、著者、公開時期は代表者が決める。`journal/articles/` が空でも空状態と寄稿案内を表示する。

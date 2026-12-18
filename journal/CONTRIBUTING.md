## 寄稿の流れ

1. [GitHub Issue](https://github.com/KAKURITU-P/W2IN-Family/issues) で、記事のテーマと W2IN との関連を簡単に相談してください。
2. [Pull Request](https://github.com/KAKURITU-P/W2IN-Family/pulls) で原稿を提出してください。小さな修正は直接 PR でも構いません。
3. メンテナーが内容を確認し、必要なら修正を依頼します。
4. 承認後に main へマージされ、Journal に公開されます。

原則として誰でも寄稿できます。Cloudflare アカウントは必要ありません。

## 掲載前の確認

- W2IN との関連性
- 技術的な記述の正確性
- 著作権とライセンス
- 個人情報・秘密情報
- 誹謗中傷や広告目的の宣伝
- 読者に誤解を与える表現

寄稿は自由ですが、掲載を無条件に保証するものではありません。修正依頼や差し戻しを行うことがあります。運営側と異なる意見であることだけを理由に掲載を拒否しません。

## 原稿の形式

記事は `journal/articles/<slug>/` に置きます。

- `article.json`: slug、タイトル、概要、著者、公開日、カテゴリ、タグ、記事言語、翻訳先、画像情報。
- `body.ja.md` または `body.en.md`: 記事本文（1記事につき1言語）。
- `images/`: 記事で使う画像。Markdown から `images/example.png` のように参照します。

著者情報と称号は `journal/authors.json` で管理します。記事本文から任意の称号を指定することはできません。

## 表記上の注意

- Markdown の raw HTML は無効です。HTML タグはエスケープされます。
- 画像は同じ記事ディレクトリ内のローカル画像のみ使用できます。外部画像は読み込まれません。
- リンクは http(s)、mailto、相対 URL のみです。
- 未公開記事は、ブラウザ内の下書きか、公開リポジトリ上の PR ブランチにあります。どちらも秘密性を保証するものではありません。
- 記事は著者の見解・報告であり、W2IN の正式規格や互換性保証ではありません。

## 称号について

- **Development Team**: W2IN Family 関連製品の公式開発チームとして活動する著者。
- **Maintainer**: ポータルと Journal の管理、記事の精査・編集、掲載承認を担当する者。
- **Contributor**: 継続的・積極的に寄稿や技術情報を提供している者。
- 一般寄稿者は称号なしで著者名のみを表示します。

称号は上下関係や記事の正確性を保証するものではなく、W2IN 規格の `CONTRIBUTORS.md` や GitHub の権限とは独立しています。付与・変更はメンテナーが行います。

## English

Anyone may contribute. Discuss the topic in a GitHub Issue, then submit the manuscript in a Pull Request. A maintainer reviews W2IN relevance, technical accuracy, copyright and license, personal or confidential information, defamatory or promotional content, and misleading claims. Submission does not guarantee publication; revisions may be requested. A difference of opinion from the maintainers is not by itself a reason to reject an article. No Cloudflare account is required.

Articles live in `journal/articles/<slug>/` as `article.json`, one `body.<lang>.md`, and local images under `images/`. Author titles are managed only in `journal/authors.json`. Raw HTML is disabled, external images are rejected, and only http(s), mailto and relative links are allowed. Drafts in browser storage or public PR branches are not confidential. Articles represent their authors, not the W2IN specification.

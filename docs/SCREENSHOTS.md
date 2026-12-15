# スクリーンショット

最終確認: 2026-12-15

`docs/screenshots/` の画像は、ローカルプレビュー（`http://127.0.0.1:8000`）を Chrome DevTools Protocol で描画して撮影したものです。アプリのスクリーンショットではなく、すべてこの Web サイト自身の画面です。

| ファイル | ページ | 幅×高さ | 言語 | テーマ | モバイルエミュレーション |
| --- | --- | --- | --- | --- | --- |
| `desktop-light-ja.png` | `index.html` | 1440×900 | ja | light | なし |
| `desktop-dark-en.png` | `index.html` | 1440×900 | en | dark | なし |
| `mobile-light-ja.png` | `index.html` | 390×844 | ja | light | あり |
| `mobile-dark-en.png` | `w2in.html` | 390×844 | en | dark | あり |
| `teapot-418.png` | `418.html` | 1000×760 | ja | light | なし |

## 再撮影

```powershell
python -m http.server 8000
# 別のターミナルで
python tools/capture_screenshots.py
```

- 必要: Google Chrome（または Chromium）と Python パッケージ `websocket-client`。
- `--chrome <path>` でブラウザの場所を指定できます。
- `--base` でサイトのベース URL を変更できます（サブディレクトリ配信の確認など）。
- 各ショットは新しい Chrome プロファイルで撮影し、終了後に削除します。
- `?lang=ja|en` と `?theme=light|dark` を使うため、通常の利用設定には影響しません。

## 可読性レビュー用セット

```powershell
python tools/capture_screenshots.py --group readability --base http://127.0.0.1:8000/W2IN-Family
```

`docs/screenshots/readability/` に、PC 1440×900、タブレット 1024×768 と 834×1112、スマートフォン 390×844 で主要ページ（トップ、W2IN、ダウンロード、開発者、404、418、クライアント比較）を撮影します。既定セットは `--group default`、両方は `--group all`。

## 確認したこと

- 1440 px ではヘッダーのナビゲーション（幅 504 px、x=645）が表示される。
- 390 px ではナビゲーションが折りたたまれ、ハンバーガーボタン（33×17 px、x=226）が表示される。
- ライト / ダークで `body` の背景色が切り替わる（`#f4f7fa` / `#0d141b`）。
- 英語切替後、`html lang="en"` と英語のタイトル・本文になる。
- 画像の欠損なし。

スクリーンショットの見た目は JPEG/PNG の縮小表示では小さい文字が判別しにくいため、テキストは DOM の検査結果（[VERIFICATION.md](VERIFICATION.md)）も併用して確認しています。

# KAKURITU-P レビュー用チェックリスト

状態: 公開済み（2026-12-15）。

公開前に、KAKURITU-P による確認と明示的な公開承認が必要です。

## 1. 事実関係

- [ ] WingRDP: LG WING 専用、Display + Input の 2 APK、v1.5.4。
- [ ] SWingRDP: 一般 Android 13+ / ARM64、単一 APK、W2IN Runtime 統合、v1.3.0。
- [ ] W2IN: 1.0（2026-12-15 制定）、protocol 1、package format 0.1、HTML/CSS/JS、権限モデル。
- [ ] W2IN Box: Android 参照 Runtime、v1.0.0、WingRDP Display の TCP 経路を使う。
- [ ] W2In-Pads: VN / FX、v1.0.1 正式版（パッケージの版は Release を参照）。
- [ ] EasyW2IN: W2IN 向け Web 制作ツール。Web アプリ公開中。Release は `data/releases.json` を参照。RDP クライアント / W2IN Runtime ではない。
- [ ] WingRDPad VN / FX: V1.0.1。W2IN 版の登場で廃止扱いしない。
- [ ] WingRDPass: v0.1.0、暫定 RFCOMM リレー、Bluetooth HID は未実装。
- [ ] 「未検証」と upstream が記録している事項を、動作保証のように書いていない。

## 2. ブランドと表記

- [ ] 開発者表記が `KAKURITU-P` に統一されている。
- [ ] 「W2IN Family」は製品群の名称として使われている。
- [ ] W2IN 規格と W2IN Family への所属が混同されていない。
- [ ] WingRDP と SWingRDP を上下関係で書いていない。
- [ ] 内部組織名・内部呼称・標語が公開物に残っていない。
- [ ] 418 イースターエッグは維持されている（フッターの「418」からのみ到達）。

## 3. 法務・ライセンス

- [ ] サイト本体は Apache-2.0。製品ごとのライセンスと区別されている。
- [ ] 製品アイコンの帰属が `NOTICE.md` にある。
- [ ] 第三者の著作権・ライセンス表示を変更していない。
- [ ] W2IN の WOSP に触れているが、サイトのライセンスで上書きしていない。
- [ ] 架空の企業情報・連絡先がない。GitHub 以外の窓口を発明していない。

## 4. デザインと閲覧性

- [ ] [トップ](../index.html) で 2 つのクライアントを選べる。
- [ ] [クライアント比較](../clients.html#compare) が理解しやすい。
- [ ] [ダウンロード](../downloads.html) で安定版とプレリリースが区別できる。
- [ ] [W2IN](../w2in.html) から規格と W2IN Box の違いが伝わる。
- [ ] [Input パッケージ](../pads.html) で W2IN 版とネイティブ版が区別できる。
- [ ] [開発者](../developers.html) から仕様・SDK・ホスト連携に到達できる。
- [ ] [概要](../about.html) のブランドの層と理念が適切。
- [ ] ライト / ダーク、PC / スマートフォン、JA / EN で崩れがない。
- [ ] 418 ページ（フッターの「418」）が遊びとして成立している。
- [ ] 過剰なグラデーション・巨大コピー・全面カード UI になっていない。

## 5. 公開の判断

- [ ] 内容の修正指示
- [ ] 英語表現の修正指示
- [x] 公開してよい（明示的な承認）
- [ ] カスタムドメインを使うか（現在は `*.github.io` の想定）
- [ ] 公開範囲（W2IN-Family リポジトリのみ / GitHub Pages）

承認日: 2026-12-15　承認者: KAKURITU-P

# README 適用状況

テンプレート初版: 2026-12-17
最終更新: 2026-12-17（日本語文字化け緊急修正・README再整備）

状態の目安: 未着手 / 作業中 / PR作成 / レビュー中 / 反映済み

| リポジトリ | README の現状 | 状態 | メモ |
| --- | --- | --- | --- |
| SWingRDP | 英語 + 日本語 | 反映済み（作業ブランチ） | ユーザー向け構成へ整理。既存の安全/互換注記と技術資料リンクを保持。 |
| WingRDP | 英語 + 日本語 | 反映済み（作業ブランチ） | `releases/latest`（stable）導線、署名鍵変更・ローカルTCP注意を保持。日本語READMEの文字化けを緊急修正後、現行EN/テンプレートに沿って再整備。 |
| W2In | 英語 + 日本語 | 反映済み（作業ブランチ） | 仕様1.0 / package `specVersion 0.1` / session `protocolVersion 1` / W2IN Box製品版を区別。Boxはlatest導線（W2IN-Box.apk/SHA256SUMS.txt）を使用。日本語README文字化けを緊急修正。 |
| W2In-Pads | 英語 + 日本語 | 反映済み（作業ブランチ） | パッケージ利用者向け導線を整理。署名/移行/互換注意を保持。`protocolVersion 1` 表記に修正。日本語README文字化けを緊急修正。 |
| WingRDPad-VN | 英語 + 日本語 | 反映済み（作業ブランチ） | stable `releases/latest` 導線。ローカルTCP互換チャネル注意を明記。日本語README文字化けを緊急修正後、現行EN/テンプレートに沿って再整備。 |
| WingRDPad-FX | 英語 + 日本語 | 反映済み（作業ブランチ） | stable `releases/latest` 導線。ローカルTCP互換チャネル注意を明記。日本語README文字化けを緊急修正後、現行EN/テンプレートに沿って再整備。 |
| EasyW2IN | 英語 + 日本語 | 反映済み（作業ブランチ） | Web公開導線中心。Previewは実機Runtime同等ではない旨を明記。`protocolVersion 1` 表記に修正。日本語README文字化けを緊急修正。 |
| WingRDPass | 英語 + 日本語 | 反映済み（作業ブランチ） | pre-releaseのみ（正式版なし）のためReleases一覧導線に集約。暫定/未実装/ローカルTCP注意を維持。日本語README文字化けを緊急修正。 |
| W2IN-Family | 英語 + 日本語 | 反映済み（作業ブランチ） | ポータルREADMEを整備。既存スクリーンショット参照を保持。テンプレートは本ブランチで管理。日本語README/共通管理文書の文字化けを緊急修正。 |

## 運用メモ

- 製品 README は `README.md` を英語、`README.ja.md` を日本語とする。製品の事情による例外は認める。
- 安定版・Pre-release・Release なしを区別する。公開状態は GitHub REST API 等で確認する。
- 正式規格・製品・パッケージ形式・プロトコルの版は混同しない。
- 新しいスクリーンショットは追加しない。
- 見出し順の機械判定は警告として扱う。
- README を整備したら、状態と備考を更新する。PR/最終コミット/公開URLは公開後に追記する。

![](images/----------2026-12-18-231557.png)2026年12月18日、W2INの補助文書として「Runtime Extension Design Guidance」を整備しました。

この文書はW2IN 1.0を改訂するものではなく、各Runtimeが独自の機能を提供する際の推奨設計指針をまとめた非規範的（Informative）な文書です。

## 整備の背景

SWingRDPの開発過程において、Inputパッケージから端末側のRDP映像の拡大・縮小・移動を操作するための独自APIが実装されました。

さらに、AoneSenbongi氏が開発するコミュニティInput「分割GODAN」において、このAPIが利用され、Android実機および実際のRDP接続環境での拡大操作が確認されました。

これは、Runtime側の独自機能が第三者によるInput開発にも活用された先行事例です。

一方で、今後さまざまなRuntimeが独自の拡張機能を実装した場合、権限管理や拡張契約の設計が無秩序に分散する可能性があります。

そこで、個々のRuntimeの実装自由度を維持しながら、設計上の共通した目安を提供するために補助文書を整備しました。

## 統一するものと、統一しないもの

今回の指針では、以下の事項について推奨する設計方針を示しています。

- 独自拡張の宣言と検証
- 利用者による明示的な権限承認
- 標準権限モデルとの分離
- 拡張APIの契約バージョン管理
- 非対応Runtimeでのフォールバック
- 権限の失効とセッション管理

一方、API名、宣言ファイルの形式、承認画面のデザイン、具体的な実装方式などは統一していません。

また、独自拡張の中央登録制度や認証制度も設けていません。

## W2IN 1.0は変更しません

独自拡張への対応は、W2IN Runtimeの必須要件ではありません。

標準APIのみを提供するRuntimeや、特定のRuntimeに依存しないInputも、引き続き重要な選択肢です。

SWingRDPの独自APIについても、v1.3.1で公開拡張APIとしての位置付けと契約管理方針を整理しましたが、W2IN標準APIとして採用されたものではありません。

## おわりに

規格の策定は、仕様書を書いて終わるものではありません。

実際の実装や第三者による利用から得られた知見を、規格本体の安定性を損なわずに還元することも重要だと考えています。

今回の補助文書は、その一つの試みです。

分割GODANの開発および独自拡張APIの提案を行ったAoneSenbongi氏に感謝します。

## 関連資料

- [Runtime Extension Design Guidance](https://github.com/KAKURITU-P/W2In/blob/main/docs/36-runtime-extension-guidance.md)
- [SWingRDP v1.3.1](https://github.com/KAKURITU-P/SWingRDP/releases/tag/v1.3.1)
- [分割GODAN（SplitGODAN）](https://github.com/AoneSenbongi/SplitGODAN)
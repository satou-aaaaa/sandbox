# アーキテクチャ決定記録（ADR）

このディレクトリは、プロジェクトの重要な技術的決定とその背景を記録する
Architecture Decision Record（ADR）を管理する。

## なぜADRを書くのか

`docs/DESIGN.md` は「現在どうなっているか」を説明するが、
「なぜそれを選んだのか」「他にどんな選択肢を検討し、なぜ採用しなかったのか」
という意思決定の背景は時間とともに失われやすい。ADRはこの背景を
残すことで、後から仕様変更を検討する際に同じ議論を繰り返さずに済むように
するためのもの（`docs/BEST_PRACTICES_AUDIT.md` 参照）。

## 書き方

1. `template.md` をコピーし、`NNNN-短いタイトル.md`（4桁の連番、ケバブケース）
   という名前で保存する。
2. Status（Proposed / Accepted / Superseded by ADR-XXXX）、Context（背景・
   制約）、Decision（決定内容）、Consequences（メリット・デメリット・
   トレードオフ）を埋める。
3. 一度Acceptedになったら、内容を書き換えるのではなく、方針が変わった場合は
   新しいADRを書いて古い方に "Superseded by ADR-XXXX" と追記する
   （決定の変遷を追えるようにするため）。

## 一覧

| ADR | タイトル | ステータス |
|---|---|---|
| [0001](0001-buildless-javascript.md) | TypeScriptを使わずJSDoc + 素のJavaScriptで実装する | Accepted |
| [0002](0002-shared-applicant-profile-type.md) | 全様式生成モジュールでApplicantProfile型を共有する | Accepted |
| [0003](0003-json-file-persistence-over-database.md) | クライアント情報の永続化にデータベースではなく単一JSONファイルを使う | Accepted |
| [0004](0004-mailto-draft-over-auto-send.md) | 更新リマインドの通知はメール自動送信ではなくmailto:下書きに留める | Accepted |
| [0005](0005-prefecture-rule-composition.md) | 都道府県固有要件は共通5要件モジュールを改変せず、登録制の追加ルールとして合成する | Accepted |
| [0006](0006-jcip-integration-deferred.md) | JCIP自動連携は本フェーズで実装せず、公開情報の調査結果のみ記録する | Accepted |
| [0007](0007-checkjs-type-checking.md) | `tsconfig.json` の `checkJs` によるビルドレスな型チェック導入 | Accepted |
| [0008](0008-multi-license-client-model.md) | クライアントが複数の許可を保有できるデータモデルへ変更する | Accepted |
| [0009](0009-keishin-scope-documents-only.md) | 経営事項審査（経審）対応は書類準備支援に限定し、点数計算は対象外とする | Accepted |
| [0010](0010-financial-statements-scope-kansei-kouji-genka-only.md) | 財務諸表対応は完成工事原価報告書のみに限定する | Accepted |
| [0011](0011-mutation-and-property-based-testing.md) | ミューテーションテスト（Stryker）とProperty-based testing（fast-check）の導入 | Accepted |
| [0012](0012-accessibility-e2e-sast-coverage-tooling.md) | アクセシビリティテスト・E2Eテスト・静的セキュリティ解析・カバレッジ可視化の導入 | Accepted |
| [0013](0013-load-chaos-contract-testing.md) | 負荷テスト・カオスエンジニアリング・契約テストの導入 | Accepted |
| [0014](0014-schedulefn-pattern-generalization.md) | リマインド計算のレジストリ契約（ScheduleFn）を変更せず4パターンに対応させる | Accepted |
| [0015](0015-schedulefn-pattern-extension-annual-and-condition-deadline.md) | ScheduleFn契約の汎用性の実証を年次反復型・条件履行期限型の2パターンへ拡張 | Accepted |
| [0016](0016-cucumber-bdd-for-gherkin-acceptance-tests.md) | Gherkin/BDDの受け入れ基準用にCucumber.jsを例外的に導入する | Accepted |
| [0017](0017-agent-sdk-issue-loop.md) | Agent SDKによるIssue自律処理ループ（`agent/`）を、本体と依存を分離し「PR作成まで・マージは人手」で導入する | Accepted |
| [0018](0018-repo-guards-and-ops-routines.md) | 設計前提の機械検査と、運用ルーティン（法令改正ウォッチャー・週次ミューテーション等）を拡充する | Accepted |
| [0019](0019-law-change-impact-analysis.md) | 法令改正の影響分析を段階的に導入する（第一段: 影響する設計書の自動特定） | Accepted |
| [0020](0020-client-data-backup-and-retention-defaults.md) | 顧客データ（clients.json等）の世代バックアップ・保持期間・暗号化前提の推奨デフォルト値を定める | Accepted |
| [0021](0021-formal-layout-docx-reproduction.md) | 正式様式への対応は、まず様式第二号（工事経歴書）をdocxの罫線で再現する（方式B）。依存は追加しない | Accepted |
| [0022](0022-kawagoe-jurisdiction.md) | 対象地域を埼玉県川越市とし、申請先・手数料の案内を地域データとして1か所に持つ | Accepted |

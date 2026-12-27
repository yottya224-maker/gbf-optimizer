# GBF Optimizer — エージェント・スキル定義書

このドキュメントは `gbf-optimizer` 拡張機能の**作成・検証・更新**に使用する
Claude Code エージェントとスキルの仕様をまとめたものです。

> 以下のパスはリポジトリのルートを基準とする。各コマンドは対応するスキルが導入された環境で使用する。

## ディレクトリ構成

```
gbf-optimizer/
├── manifest.json          # Manifest V3 定義 (v1.3.0)
├── rules.json             # declarativeNetRequest ブロックルール (24件・initiatorDomains限定)
├── content.js             # メイン最適化コンテンツスクリプト (world: MAIN)
├── injector.js            # ISOLATED world フォールバック注入＋設定同期ブリッジ
├── background.js          # Service Worker (chrome.scripting MAIN world 登録)
├── popup/                 # 機能別 ON/OFF・カスタム非表示セレクタ UI
├── icon.png               # 拡張機能アイコン
├── CLAUDE.md              # Claude Code プロジェクトコンテキスト
├── SKILLS.md              # 本ファイル
└── sandbox/
    ├── index.html         # 機能検証サンドボックスページ
    └── runner.js          # 検証ロジック (19テスト)
```

---

## スキル一覧

### `/gbf-validate`
**目的**: 拡張機能の構造・構文を検証する

```
以下を順番に検証してください:
1. manifest.json の JSON 構文、manifest_version: 3、参照ファイルの存在を確認する。
2. rules.json の ID 重複、resourceTypes、urlFilter、initiatorDomains を確認する。
3. content.js、injector.js、background.js、popup/popup.js、sandbox/runner.js をそれぞれ node --check で検証する。
4. 拡張機能の再読み込み時に登録エラーがないか確認し、問題箇所と修正案を示す。
```

---

### `/gbf-update-rules`
**目的**: 最新のトラッカードメインを調査して rules.json に追加する

```
以下の手順でブロックルールを更新してください:
1. WebSearch で「granblue fantasy tracking domains analytics 2026」を検索
2. WebSearch で「mobage cygames analytics endpoint list」を検索
3. 現在の rules.json (./rules.json) を読む
4. 重複しない新しいドメインを特定する
5. rules.json の末尾に適切な id（最大値+1から連番）でルールを追加する
6. 追加したドメインと理由を箇条書きで報告する
```

---

### `/gbf-sandbox`
**目的**: サンドボックスで各最適化機能の動作を検証する

```
sandbox/index.html は ../content.js を直接読み込み、runner.js の19件を実行する。
既定設定で各結果を確認し、失敗・スキップは番号と理由を記録する。
#4 は WebGL コンテキストの生成確認、#11・12 は関数の差し替え確認に限る。
GPU の選択や非表示時の実測 fps、MAIN world 登録、設定同期、静的ルールは別途確認する。
```

---

### `/gbf-add-optimization`
**目的**: 新しい最適化手法を調査して content.js に追加する

```
引数で渡されたキーワードについて最適化手法を調査・実装してください。

手順:
1. WebSearch で「{キーワード} granblue fantasy optimization browser 2025」を検索
2. 既存の content.js (./content.js) を読む
3. 既存の手法と重複しないか確認する
4. 重複しない場合、適切なセクション番号を付けて末尾に追記する
5. sandbox/runner.js に対応するテストを追加し、必要な DOM を sandbox/index.html に用意する
6. SKILLS.md の「実装済み最適化一覧」を更新する
```

---

### `/gbf-audit`
**目的**: 拡張機能がGBFの正常動作を阻害していないか監査する

```
以下の観点でリスク監査を行ってください:

1. content.js の fetch オーバーライドが granbluefantasy.jp ドメインを
   誤ってブロックしていないか正規表現を確認する
2. rules.json のルールが *.granbluefantasy.jp または *.mbga.jp の
   ゲームに必要なエンドポイントに干渉していないか確認する
3. requestAnimationFrame が Worker を使うのは、偽装前の hidden ゲッターが true を返す
   場合だけか確認する。表示中はネイティブ実装に委譲すること。
4. WebGL getContext オーバーライドが元の attrs を上書き（破壊）
   していないか（Object.assign の順序）確認する
5. 問題があれば severity (HIGH/MED/LOW) とともに修正案を提示する
対象: ./
```

---

## エージェント定義（Claude Code `Agent` ツール向け）

### rule-researcher（バックグラウンド実行推奨）
```
目的: 新しいトラッカードメインの調査（WebSearch特化）
指示:
  WebSearch を使って以下を調査し、現在の rules.json にない
  新規ブロック候補ドメインをリストアップしてください。
  - "cygames analytics tracking pixel"
  - "mobage tracking endpoint 2025"
  - "granblue fantasy third party scripts"
  結果は JSON 配列形式で { domain, reason } として返してください。
使用ツール: WebSearch, WebFetch, Read
```

### syntax-checker（フォアグラウンド実行）
```
目的: JS/JSON の構文検証
指示:
  1. content.js を Read して node --check 相当の検証を行う
  2. rules.json を Read して JSON スキーマを検証する
  3. manifest.json を Read して MV3 必須フィールドを検証する
  エラーがあれば行番号・内容・修正案を報告する。
使用ツール: Read, Bash(node --check)
```

### sandbox-runner（フォアグラウンド実行）
```
目的: sandbox/index.html のテスト結果を解析
指示:
  ./sandbox/index.html を読み、
  runner.js のテストロジックを理解したうえで、
  各テストが PASS/FAIL になる理由を content.js のコードと突き合わせて
  論理的に検証し、問題があれば修正案を提示してください。
使用ツール: Read, Grep
```

---

## 実装済み最適化一覧

| # | 機能 | 実装場所 | 検証方法 |
|---|---|---|---|
| 1 | Visibility API 偽装（実可視状態保持＋二重初期化防止） | content.js §1 | sandbox テスト #1,2,3,16 |
| 2 | blur/focus イベント遮断 | content.js §2 | 手動（ウィンドウ切替） |
| 3 | Worker rAF（実非表示時に約60fpsを目標） | content.js §3 | sandbox テスト #11 |
| 4 | Worker タイマー精度維持（実非表示時のみ） | content.js §4 | sandbox テスト #12 |
| 5 | WebGL high-performance モード | content.js §5 | sandbox テスト #4 |
| 6 | fetch トラッカーブロック（相対URL高速スキップ） | content.js §6 | sandbox テスト #5 |
| 7 | XHR トラッカーブロック（誤爆防止・Datadog対応） | content.js §6 | sandbox テスト #6,13 |
| 8 | sendBeacon ブロック | content.js §6 | sandbox テスト #7 |
| 9 | declarativeNetRequest 24ルール（JS 設定とは独立） | rules.json | DevTools Network確認 |
| 10 | DOM 不要要素・左サイドバー除去（CSS `<style>`＋軽量フォールバック） | content.js §7 | sandbox テスト #8,15,18 |
| 11 | 画像非同期デコード（`createElement` + `new Image()`） | content.js §8 | sandbox テスト #9,14 |
| 12 | CDN preconnect / dns-prefetch ヒント | content.js §9 | #10 は preconnect のみ。両方の link 要素を確認 |
| 13 | AudioContext サスペンド防止（自動resume復帰対応） | content.js §10 | 手動（音声確認） |
| 14 | MAIN world 注入（`chrome.scripting` + `injector.js`） | background.js / injector.js | 拡張機能再読み込み後確認 |
| 15 | スクロールバー非表示（Hide Scrollbar 統合・即時切替） | content.js §11 | sandbox テスト #17 |
| 16 | 機能別 ON/OFF ポップアップ & カスタム非表示セレクタ | popup/* / content.js §12 | #19 はカスタムセレクタのみ。10項目の切替は [設定の反映](CLAUDE.md#設定の反映) を参照 |

---

## 更新履歴

| 日付 | 変更内容 |
|---|---|
| 2026-04-05 | 初版作成（13種の最適化、19ドメインブロック） |
| 2026-12-27 | v1.1.0: MAIN world実行対応（Iron 105向け）、§1/§3/§4実可視状態連携修正、§7 CSS化、§6相対URL高速スキップ＆24ドメイン化、§8 `new Image()`対応、§9 `dns-prefetch`追加、§10自動resume対応、sandbox 16テスト化 |
| 2026-12-27 | v1.2.0: §7 GBF PC左サイドバー除去強化（ハッシュクラス＋余白リセット＋軽量フォールバック）、§11 スクロールバー非表示統合、sandbox 18テスト化 |
| 2026-12-27 | v1.3.0: 機能別 ON/OFF ポップアップ UI・カスタム非表示セレクタ（§12・即時反映）、`rules.json` の `initiatorDomains` 限定、sandbox 19テスト化 |

# GBF Optimizer — スキル定義書 (v2.0.0)

`gbf-optimizer` 拡張機能の検証・ルール調整・保守に使用する手順まとめ。

## ディレクトリ構成

```text
gbf-optimizer/
├── manifest.json          # MV3 定義 (v2.0.0 / 最小権限)
├── ui.js                  # ISOLATED world（左サイドバー除去・スクロールバー・カスタムCSS）
├── rules.json             # declarativeNetRequest ブロックルール (10件・initiatorDomains限定)
├── popup/                 # 3項目即時 ON/OFF・カスタム非表示セレクタ UI
├── icon.png               # 拡張機能アイコン
├── README.md              # 利用者向けドキュメント
├── CLAUDE.md              # プロジェクトコンテキスト
├── SKILLS.md              # 本ファイル
└── sandbox/
    ├── index.html         # ui.js 検証サンドボックスページ
    └── runner.js          # 検証ロジック (10テスト)
```

## 検証・保守手順

### 構文・スキーマ検証
1. `manifest.json` の `manifest_version: 3`・`permissions`（`declarativeNetRequest`, `storage` のみ）・参照ファイルの存在を確認。
2. `rules.json` の ID 重複・`initiatorDomains`・ゲーム必須ドメイン（`granbluefantasy.jp` / `mbga.jp` / `akamaized.net` / `cygames.jp`、および `stats.mobage.com` 以外の `mobage.com`）の非含有を確認。
3. `ui.js`・`popup/popup.js`・`sandbox/runner.js` を `node --check` で検証。

### サンドボックス検証
- `sandbox/index.html` を開き、10テスト（左サイドバー静的/動的除去、`.prt-*` / `#minimalist-bar` / `[role="dialog"]` 保護、簡素化スクロールバー CSS、不正行混在カスタムセレクタ、ライブ切替、MAIN world 干渉ゼロ、刻印ゼロ）の結果を確認。

### DNR ルール実測見直し
1. `game.granbluefantasy.jp` で DevTools → Network を開く。
2. フィルタ欄に以下を入力してゲーム外通信を抽出:
   ```text
   -domain:*.granbluefantasy.jp -domain:*.akamaized.net -domain:*.mbga.jp
   ```
3. 実際に飛んでいて不要なアナリティクス／広告ドメインだけ `rules.json` に残す（必要なら ID を連番で追加・削減）。

## 実装済み機能一覧

| # | 機能 | 実装場所 | 検証方法 |
|---|---|---|---|
| 1 | 左サイドバー除去（CSS＋保護条件付き軽量フォールバック） | `ui.js` | sandbox #1〜#5, #8 |
| 2 | スクロールバー非表示（簡素化 CSS・即時切替） | `ui.js` | sandbox #6, #8 |
| 3 | カスタム非表示セレクタ（`CSSStyleSheet.insertRule` 行検証・1行1ルール・即時反映） | `ui.js` / `popup/` | sandbox #7 |
| 4 | DNR トラッカーブロック（10ルール・`initiatorDomains`限定・UI切替） | `rules.json` / `popup/` | DevTools Network |

## 更新履歴

| 日付 | 変更内容 |
|---|---|
| 2026-04-05 | 初版作成（13種の最適化、19ドメインブロック） |
| 2026-12-27 | v1.1.0〜v1.3.0: MAIN world 対応・左サイドバー除去強化・ポップアップ追加・24ルール化 |
| 2026-12-27 | v2.0.0: ゼロベース再設計。MAIN world JS・`background.js`・`injector.js`・`content.js`（§1〜§6, §8〜§10）を全廃。`ISOLATED` world の `ui.js`＋厳選 `rules.json`（10件）＋`chrome.storage.local` に統合。権限最小化・`.prt-*` 誤爆解消・`CSSStyleSheet.insertRule` によるセレクタ行検証（1行1ルール出力）・sandbox 10テスト刷新・`README.md` 追加 |

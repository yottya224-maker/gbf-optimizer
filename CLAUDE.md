# GBF Optimizer — プロジェクトコンテキスト (v2.0.0)

## プロジェクト概要

SRWare Iron 159（Chromium ベース）向けの Granblue Fantasy 専用軽量化・UI最適化拡張機能。
Manifest V3 形式。`game.granbluefantasy.jp` および `gbf.game.mbga.jp` に適用。

**設計原則（v2.0.0）**:
- **MAIN world 干渉ゼロ**: `fetch` / `XHR` / `rAF` / タイマー / `WebGL` / `Image` / `AudioContext` / `Visibility API` / `blur` のモンキーパッチを一切行わない。
- **権限最小化**: `declarativeNetRequest` と `storage` のみ（`scripting`・`host_permissions`・`web_accessible_resources`・`background` Service Worker なし）。
- **役割の分離**: UI 調整は `ISOLATED` world の `ui.js`、トラッカー遮断は静的 DNR ルール `rules.json` に一本化。

## ファイル構成

| ファイル | 役割 |
|---|---|
| `manifest.json` | MV3 定義（v2.0.0）。権限は `declarativeNetRequest`・`storage` のみ |
| `ui.js` | `ISOLATED` world。左サイドバー除去・スクロールバー非表示・カスタムセレクタ |
| `rules.json` | declarativeNetRequest ブロックルール（10件・`initiatorDomains` 限定） |
| `popup/` | 3項目の即時 ON/OFF・カスタム非表示セレクタ（行単位バリデーション付き） |
| `sandbox/` | `ui.js` 単体検証ページ（10テスト・MAIN world 干渉ゼロ確認含む） |
| `README.md` | 概要・機能・導入・推奨起動フラグ・検証手順 |
| `CLAUDE.md` | 本ファイル（エージェント向けコンテキスト） |
| `SKILLS.md` | 検証・保守手順と実装一覧 |

## 設定の保存と反映

- UI 設定（`hideLeftSidebar`, `hideScrollbar`, `customSelectors`）は `chrome.storage.local` の `gbfOptSettings` に保存する（ローカル設定がない場合のみ旧 `chrome.storage.sync` からこの3項目を移行し、旧 `cleanupDOM` を `hideLeftSidebar` に対応付ける）。
- カスタムセレクタは `CSSStyleSheet.insertRule` ＋ `querySelector` で行ごとに検証し、1行1ルールで出力する（未閉じの `[` / `(` / `"` / `/*` も除外）。
- トラッカーブロック（`blockTrackers`）は `chrome.declarativeNetRequest.updateEnabledRulesets()` で `block_trackers` ルールセットを直接切り替える。
- UI のスイッチは切替時、カスタムセレクタは保存時に反映する。DNR はルールセットの状態を読み取り、切替後の通信に適用する。
- ページ側の `localStorage` や `window` グローバル変数・`document.documentElement.dataset` には一切書き込まない。

## コーディング規約

- `ui.js`・`popup/popup.js` は **IIFE 内で `'use strict'`** を使用
- `MAIN` world への注入やブラウザ組み込み API の差し替えを追加しない
- `rules.json` は `id` 連番、`initiatorDomains: ["granbluefantasy.jp", "mbga.jp"]` を必須とし、ゲーム本体の通信に干渉しない
- 左サイドバー除去に `.prt-*` などグラブル本体の広域 UI クラスを入れない

## 検証の進め方

1. `node --check ui.js`、`node --check popup/popup.js`、`node --check sandbox/runner.js` で構文確認。
2. `sandbox/index.html` をブラウザで開き、10件すべて PASS することを確認（拡張機能の DNR・ポップアップ連携は別途実機確認）。
3. SRWare Iron で拡張機能を再読み込みし、`game.granbluefantasy.jp` の DevTools Network で `-domain:*.granbluefantasy.jp -domain:*.akamaized.net -domain:*.mbga.jp` をフィルタして、実際に飛んでいるサードパーティ通信を確認し、必要に応じて `rules.json` を追加・削減する。

## 禁止事項

- `granbluefantasy.jp`・`mbga.jp`・`akamaized.net`・`cygames.jp`、および `mobage.com` 本体（計測専用の `stats.mobage.com` を除く）をブロックしない
- `ui.js` から外部リクエストを発行しない
- ゲームの WebSocket 通信・`fetch`・`XHR`・認証情報・Cookie に干渉しない

# GBF Optimizer — Claude Code プロジェクトコンテキスト

## プロジェクト概要

SRWare Iron（Chromiumベース）向けの Granblue Fantasy 専用軽量化ブラウザ拡張機能。
Manifest V3 形式。`game.granbluefantasy.jp` および `gbf.game.mbga.jp` に適用。

## 重要なファイル

| ファイル | 役割 |
|---|---|
| `manifest.json` | MV3 定義（v1.3.0）。権限（`storage`含む）・`action`・`injector.js`・`web_accessible_resources` |
| `rules.json` | declarativeNetRequest ブロックルール（24件・`initiatorDomains`限定） |
| `content.js` | メイン最適化スクリプト（`document_start` / `world: MAIN`・設定連動） |
| `injector.js` | ISOLATED world フォールバック注入＋設定同期ブリッジ |
| `background.js` | Service Worker（`chrome.scripting` で MAIN world 登録） |
| `popup/` | 機能別 ON/OFF・カスタム非表示セレクタ UI |
| `sandbox/index.html` | 各機能の動作検証ページ |
| `SKILLS.md` | エージェント・スキル定義 |

## 設定の反映

ポップアップは10項目のスイッチとカスタム非表示セレクタ（1行に1件）を `chrome.storage.sync` の `gbfOptSettings` に保存する。`injector.js` がページ側の `localStorage`（`__gbf_opt_settings`）と `gbf-opt-settings-updated` イベントで同期する。

- 左サイドバー・不要要素の除去、スクロールバー非表示、カスタムセレクタは即時反映。ほかの8項目はゲームページの再読み込みで反映する。
- 「JS層トラッカーブロック」をオフにしても、静的ルール `block_trackers` は有効。24件のルールは通信の開始元を `granbluefantasy.jp` と `mbga.jp` およびそのサブドメインに限定する。

## コーディング規約

- `content.js` は **即時実行関数(IIFE)の中で `'use strict'`** を使用
- 各最適化は番号付きセクション (`§1`, `§2` ...) で明確に区切る
- ゲームの通信（`granbluefantasy.jp`, `mbga.jp`）には **絶対に干渉しない**
- 新しいトラッカードメインを `rules.json` に追加する際は `id` を最大値+1から連番
- `content.js` の fetch/XHR ブロックの正規表現は `BLOCK_RE` 1箇所で管理する
- オーバーライドは必ず元の関数を変数に保存してから差し替える（`const orig = ...`）

## 検証の進め方

1. `sandbox/index.html` を開き、19件の PASS・FAIL・スキップを記録する。ページが `content.js` を直接読み込むため、拡張機能の注入や静的ルールは別途確認する。
2. 拡張機能を再読み込み後、対象ゲームページを開き直す。ポップアップ設定の即時反映と再読み込み後の反映を分けて確認する。静的ルールの確認時は JS 層のブロックをオフにしてページを再読み込みし、DevTools の Network で対象通信を確認する。
3. GBF を起動してフルオート中にウィンドウを切り替え、ゲームが止まらないことを確認

## 禁止事項

- `granbluefantasy.jp` や `akamaized.net` の CDN ドメインをブロックしない
- `content.js` から外部リクエストを発行しない
- ゲームの WebSocket 通信に干渉しない
- ユーザーの認証情報・Cookie を読み取る処理を追加しない

## よく使うスキル（SKILLS.md 参照）

- `/gbf-validate` — 構文・スキーマ検証
- `/gbf-sandbox` — サンドボックス全テスト確認
- `/gbf-update-rules` — ブロックルール更新
- `/gbf-audit` — 安全性監査

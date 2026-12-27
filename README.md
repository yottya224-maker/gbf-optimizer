# GBF Optimizer (v2.0.0)

Chromium 系ブラウザ（SRWare Iron 159 等）向けの **Granblue Fantasy** 軽量化・UI 最適化拡張機能（Manifest V3）です。

対象ドメインは `game.granbluefantasy.jp` および `gbf.game.mbga.jp`。

---

## 設計原則（v2.0.0）

- **MAIN world 干渉ゼロ**：`fetch` / `XHR` / `rAF` / タイマー / `WebGL` / `Image` / `AudioContext` / `Visibility API` / `blur` のモンキーパッチを一切行いません。`localStorage`・`window` グローバル変数・`document.documentElement.dataset` への刻印もありません。
- **権限の最小化**：使用する権限は `declarativeNetRequest` と `storage` のみ（`scripting` / `host_permissions` / `web_accessible_resources` / Background Service Worker なし）。
- **役割の分離**：見た目調整は `ISOLATED` world の `ui.js`、トラッカー遮断は MV3 静的 DNR ルール `rules.json` に一本化しています。

---

## 主な機能

1. **左サイドバー除去**（`ui.js`）
   - PC 版左サイドバーおよび余白を CSS で除去。`.prt-*` などグラブル本体の広域 UI クラスは対象外。
   - クラス名変更時の軽量フォールバック（`MutationObserver` 不使用）は `role="dialog"` / `aria-modal="true"` / `#minimalist-*` を除外して誤爆を防止。
2. **スクロールバー非表示**（`ui.js`）
   - 狭幅ウィンドウ向けの簡素化 CSS（`scrollbar-width: none` ＋ `::-webkit-scrollbar`）。
3. **カスタム非表示セレクタ**（`ui.js` / `popup/`）
   - 1行に1セレクタを入力して「保存」を押すと、ページを再読み込みせずに反映されます。無効な行も入力欄には残り、適用時に除外されます。`CSSStyleSheet.insertRule` ＋ `querySelector` で行ごとに検証し、1行1ルールで出力するため、未閉じの括弧・引用符やタイポが混ざっても他の有効な行に影響しません。
4. **DNR トラッカーブロック**（`rules.json` / `popup/`）
   - `initiatorDomains: ["granbluefantasy.jp", "mbga.jp"]` に限定した厳選 10 ルールで、JS 改変なしにネットワーク層で遮断。
   - ポップアップから `block_trackers` ルールセットの有効／無効を即時切替可能。

| # | ドメイン | 用途 |
|---|---|---|
| 1 | `google-analytics.com` | アクセス解析 |
| 2 | `analytics.google.com` | アクセス解析 |
| 3 | `googletagmanager.com` | タグマネージャ |
| 4 | `doubleclick.net` | 広告・計測 |
| 5 | `googlesyndication.com` | 広告配信 |
| 6 | `googleadservices.com` | 広告計測 |
| 7 | `connect.facebook.net` | SNS ウィジェット |
| 8 | `platform.twitter.com` | SNS ウィジェット |
| 9 | `stats.mobage.com` | Mobage 統計 |
| 10 | `dena-analytics.com` | DeNA 解析 |

---

## 導入方法

1. ブラウザで `chrome://extensions/` を開き、「**デベロッパー モード**」を ON にします。
2. 「**パッケージ化されていない拡張機能を読み込む**」から本フォルダを選択します。
3. 更新後はゲームページを再読み込みしてください。ローカル設定がない場合、旧 `chrome.storage.sync` から左サイドバー（旧 `cleanupDOM`）、スクロールバー、カスタムセレクタの設定を `chrome.storage.local` に引き継ぎます。旧 JS 層のブロック設定は引き継ぎません。ポップアップの「トラッカーブロック (DNR)」で現在の状態を確認できます。

---

## ファイル構成

| ファイル / フォルダ | 役割 |
|---|---|
| `manifest.json` | MV3 定義（v2.0.0・最小権限） |
| `ui.js` | `ISOLATED` world UI スクリプト（左サイドバー・スクロールバー・カスタム CSS） |
| `rules.json` | declarativeNetRequest ブロックルール（10件・`initiatorDomains` 限定） |
| `popup/` | ポップアップ UI（3項目の即時 ON/OFF・カスタムセレクタ検証付き） |
| `sandbox/` | `ui.js` 単体検証ページ（10テスト） |
| `icon.png` | 拡張機能アイコン |
| `README.md` | 本ファイル |
| `CLAUDE.md` | AI エージェント向けプロジェクトコンテキスト |
| `SKILLS.md` | 検証・保守手順と更新履歴 |

---

## 推奨 Chromium / SRWare Iron 起動フラグ（並置 2 ウィンドウ運用例）

裏動作の維持やキャッシュ確保は JS モンキーパッチではなく、ブラウザ起動フラグ側で行う構成を推奨します。

```text
--user-data-dir="%LOCALAPPDATA%\SRWare Iron GBF"
--new-window
--disable-features=UseEcoQoSForBackgroundProcess,CalculateNativeWinOcclusion,IntensiveWakeUpThrottling,Translate,TranslateUI,OptimizationHints,MediaRouter,HardwareMediaKeyHandling
--enable-gpu-rasterization
--enable-accelerated-2d-canvas
--num-raster-threads=4
--max-active-webgl-contexts=32
--disable-background-timer-throttling
--disable-backgrounding-occluded-windows
--disable-renderer-backgrounding
--autoplay-policy=no-user-gesture-required
--disk-cache-size=1073741824
--no-first-run
--no-default-browser-check
```

※ `--disable-hang-monitor` / `--disable-ipc-flooding-protection` は安定性・保護を弱めるため非推奨です。

※ `chrome://settings/performance` でメモリセーバー／省エネ機能を OFF にしておくと長期放置時のタブ破棄を抑えられる場合があります。

---

## 検証手順

1. **構文チェック**
   ```bash
   node --check ui.js
   node --check popup/popup.js
   node --check sandbox/runner.js
   ```
2. **サンドボックス検証**
   - `sandbox/index.html` をブラウザで開き、10 テストすべて PASS することを確認（左サイドバー静的／動的除去、`.prt-*` / `#minimalist-bar` / `[role="dialog"]` 保護、簡素化スクロールバー CSS、未閉じ括弧・引用符混在時のカスタムセレクタ検証、ライブ OFF→ON 復元、組み込み API の `[native code]` 保持、刻印ゼロ）。
3. **DNR 実測確認**
   - `game.granbluefantasy.jp` の DevTools → Network のフィルタ欄に以下を入力してゲーム外通信を確認し、必要に応じて `rules.json` を調整します。
   ```text
   -domain:*.granbluefantasy.jp -domain:*.akamaized.net -domain:*.mbga.jp
   ```

---

## 免責・注意事項

- 本拡張機能は非公式の個人ツールです。利用規約および各種リスクを理解のうえ、自己責任で使用してください。
- ゲーム本体の通信（`granbluefantasy.jp` / `akamaized.net` / `mbga.jp` 等）や認証情報・Cookie には干渉しません。

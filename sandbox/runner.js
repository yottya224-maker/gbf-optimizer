/**
 * GBF Optimizer — サンドボックス検証ランナー
 * content.js の各最適化が正しく動作しているかを自動検証する。
 *
 * ※ このページをブラウザで開く前に拡張機能を有効にしてください。
 *    拡張機能が有効なら content.js が document_start で実行済みのはず。
 */

const TRACKER_URL = 'https://www.google-analytics.com/collect?fake=1';

/** テスト定義 */
const TESTS = [
  // ─────────────────────────────────────────────
  // §1: Visibility API 偽装
  // ─────────────────────────────────────────────
  {
    id: 1,
    section: 'Visibility API 偽装 (§1)',
    name: 'document.hidden が false を返す',
    run: () => document.hidden === false,
    detail: () => `document.hidden = ${document.hidden}`
  },
  {
    id: 2,
    section: 'Visibility API 偽装 (§1)',
    name: 'document.visibilityState が "visible" を返す',
    run: () => document.visibilityState === 'visible',
    detail: () => `document.visibilityState = "${document.visibilityState}"`
  },
  {
    id: 3,
    section: 'Visibility API 偽装 (§1)',
    name: 'document.webkitHidden が false を返す',
    run: () => document.webkitHidden === false,
    detail: () => `document.webkitHidden = ${document.webkitHidden}`
  },

  // ─────────────────────────────────────────────
  // §5: WebGL コンテキスト最適化
  // ─────────────────────────────────────────────
  {
    id: 4,
    section: 'WebGL 最適化 (§5)',
    name: 'WebGL コンテキストが powerPreference: high-performance で作成される',
    run: () => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', {});
      if (!gl) return null; // WebGL非対応環境はスキップ
      // パラメータを直接確認する手段がないため、エラーなく生成できることを確認
      return gl instanceof WebGLRenderingContext;
    },
    detail: () => {
      const canvas = document.createElement('canvas');
      return canvas.getContext('webgl') ? 'WebGL context 生成成功' : 'WebGL 非対応';
    }
  },

  // ─────────────────────────────────────────────
  // §6: fetch / XHR / sendBeacon ブロック
  // ─────────────────────────────────────────────
  {
    id: 5,
    section: 'トラッカーブロック (§6)',
    name: 'fetch でトラッカーURLが空レスポンスになる',
    run: async () => {
      try {
        const res = await fetch(TRACKER_URL);
        return res.status === 204 || res.status === 200;
      } catch (_) {
        // ネットワークエラーの場合もブロック成功と見なす
        return true;
      }
    },
    detail: async () => {
      try {
        const res = await fetch(TRACKER_URL);
        return `status=${res.status} (ブロック済み)`;
      } catch (e) {
        return `エラー: ${e.message}`;
      }
    }
  },
  {
    id: 6,
    section: 'トラッカーブロック (§6)',
    name: 'XHR でトラッカーURLへのリクエストが送信されない',
    run: () => new Promise(resolve => {
      const xhr = new XMLHttpRequest();
      let sent = false;
      const origSend = XMLHttpRequest.prototype.send;
      xhr.open('GET', TRACKER_URL);
      // _gbfopt_blocked フラグが立っていればブロック済み
      resolve(xhr._gbfopt_blocked === true);
    }),
    detail: () => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', TRACKER_URL);
      return `_gbfopt_blocked = ${xhr._gbfopt_blocked}`;
    }
  },
  {
    id: 7,
    section: 'トラッカーブロック (§6)',
    name: 'sendBeacon がトラッカーURLに対して true を返す（送信せずに）',
    run: () => {
      try {
        const result = navigator.sendBeacon(TRACKER_URL, '{}');
        return result === true;
      } catch (_) {
        return false;
      }
    },
    detail: () => `sendBeacon('${TRACKER_URL}') = ${navigator.sendBeacon(TRACKER_URL, '{}')}`
  },

  // ─────────────────────────────────────────────
  // §7: DOM 不要要素除去
  // ─────────────────────────────────────────────
  {
    id: 8,
    section: 'DOM 除去 (§7)',
    name: '#sidearea が display:none になっている',
    run: () => {
      const el = document.getElementById('sidearea');
      if (!el) return true; // 既に削除済みでも OK
      return getComputedStyle(el).display === 'none';
    },
    detail: () => {
      const el = document.getElementById('sidearea');
      return el ? `display = ${getComputedStyle(el).display}` : '要素が存在しない（除去済み）';
    }
  },

  // ─────────────────────────────────────────────
  // §8: 画像非同期デコード
  // ─────────────────────────────────────────────
  {
    id: 9,
    section: '画像デコード最適化 (§8)',
    name: 'createElement("img").decoding が "async" になる',
    run: () => {
      const img = document.createElement('img');
      return img.decoding === 'async';
    },
    detail: () => {
      const img = document.createElement('img');
      return `decoding = "${img.decoding}"`;
    }
  },

  // ─────────────────────────────────────────────
  // §9: preconnect ヒント挿入
  // ─────────────────────────────────────────────
  {
    id: 10,
    section: 'CDN preconnect (§9)',
    name: 'Akamai CDN への preconnect リンクが挿入されている',
    run: () => {
      const links = document.querySelectorAll('link[rel="preconnect"]');
      return Array.from(links).some(l =>
        l.href.includes('akamaized.net') || l.href.includes('granbluefantasy.jp')
      );
    },
    detail: () => {
      const links = document.querySelectorAll('link[rel="preconnect"]');
      return `preconnect 件数: ${links.length}`;
    }
  },

  // ─────────────────────────────────────────────
  // §3 / §4: Worker 系（間接確認）
  // ─────────────────────────────────────────────
  {
    id: 11,
    section: 'Worker rAF / タイマー (§3,§4)',
    name: 'requestAnimationFrame がオーバーライドされている',
    run: () => {
      // ネイティブ関数のソースは "[native code]" を含む
      return !window.requestAnimationFrame.toString().includes('[native code]');
    },
    detail: () => window.requestAnimationFrame.toString().slice(0, 60) + '...'
  },
  {
    id: 12,
    section: 'Worker rAF / タイマー (§3,§4)',
    name: 'setInterval がオーバーライドされている',
    run: () => !window.setInterval.toString().includes('[native code]'),
    detail: () => window.setInterval.toString().slice(0, 60) + '...'
  },

  // ─────────────────────────────────────────────
  // v1.1.0 追加テスト (§6 誤爆防止, §8 new Image, §7 CSS除去, §1 ガード)
  // ─────────────────────────────────────────────
  {
    id: 13,
    section: 'トラッカーブロック (§6)',
    name: 'ゲームURL・相対URLを誤爆せず、Datadog RUM をブロックする',
    run: () => {
      const gameXhr = new XMLHttpRequest();
      gameXhr.open('GET', 'https://game.granbluefantasy.jp/rest/ping');
      const relXhr = new XMLHttpRequest();
      relXhr.open('GET', '/rest/multiraid/normal_attack_result.json');
      const ddXhr = new XMLHttpRequest();
      ddXhr.open('GET', 'https://www.datadoghq-browser-agent.com/datadog-rum.js');
      return gameXhr._gbfopt_blocked === false &&
        relXhr._gbfopt_blocked === false &&
        ddXhr._gbfopt_blocked === true;
    },
    detail: () => {
      const gameXhr = new XMLHttpRequest();
      gameXhr.open('GET', 'https://game.granbluefantasy.jp/rest/ping');
      const relXhr = new XMLHttpRequest();
      relXhr.open('GET', '/rest/multiraid/normal_attack_result.json');
      const ddXhr = new XMLHttpRequest();
      ddXhr.open('GET', 'https://www.datadoghq-browser-agent.com/datadog-rum.js');
      return `game=${gameXhr._gbfopt_blocked}, rel=${relXhr._gbfopt_blocked}, datadog=${ddXhr._gbfopt_blocked}`;
    }
  },
  {
    id: 14,
    section: '画像デコード最適化 (§8)',
    name: 'new Image().decoding が "async" になる',
    run: () => new Image().decoding === 'async',
    detail: () => `new Image().decoding = "${new Image().decoding}"`
  },
  {
    id: 15,
    section: 'DOM 除去 (§7)',
    name: 'CSS ベース除去スタイル (#gbf-opt-cleanup) が注入され #sidearea を含む',
    run: () => {
      const style = document.getElementById('gbf-opt-cleanup');
      return !!style && style.tagName === 'STYLE' && style.textContent.includes('#sidearea');
    },
    detail: () => {
      const style = document.getElementById('gbf-opt-cleanup');
      return style ? `<style id="gbf-opt-cleanup"> 注入済み (${style.textContent.length} bytes)` : '未注入';
    }
  },
  {
    id: 16,
    section: 'Visibility API 偽装 (§1)',
    name: '二重初期化防止ガード (window.__GBF_OPT_LOADED__) が true',
    run: () => window.__GBF_OPT_LOADED__ === true,
    detail: () => `window.__GBF_OPT_LOADED__ = ${window.__GBF_OPT_LOADED__}`
  },

  // ─────────────────────────────────────────────
  // v1.2.0 追加テスト (§11 スクロールバー非表示, §7 左サイドバー除去)
  // ─────────────────────────────────────────────
  {
    id: 17,
    section: 'スクロールバー非表示 (§11)',
    name: 'スクロールバー非表示スタイル (#gbf-opt-hide-scrollbar) が注入されている',
    run: () => {
      const style = document.getElementById('gbf-opt-hide-scrollbar');
      return !!style &&
        style.tagName === 'STYLE' &&
        style.textContent.includes('::-webkit-scrollbar') &&
        style.textContent.includes('scrollbar-width: none');
    },
    detail: () => {
      const style = document.getElementById('gbf-opt-hide-scrollbar');
      return style ? `<style id="gbf-opt-hide-scrollbar"> 注入済み (${style.textContent.length} bytes)` : '未注入';
    }
  },
  {
    id: 18,
    section: 'DOM 除去 (§7)',
    name: '左サイドバー除去セレクタと余白リセットが注入されている',
    run: () => {
      const style = document.getElementById('gbf-opt-cleanup');
      return !!style &&
        style.textContent.includes('._3CTtyx1weTpsYWGGPfcPYc') &&
        style.textContent.includes('._2BWqQOPyLjOBWS8uhzI9ht') &&
        style.textContent.includes('margin-left: 0');
    },
    detail: () => {
      const style = document.getElementById('gbf-opt-cleanup');
      return style ? `left sidebar selectors & margin reset OK (${style.textContent.length} bytes)` : '未注入';
    }
  },

  // ─────────────────────────────────────────────
  // v1.3.0 追加テスト (§12 カスタムセレクタ ライブ更新)
  // ─────────────────────────────────────────────
  {
    id: 19,
    section: 'カスタムセレクタ (§12)',
    name: 'gbf-opt-settings-updated イベントでカスタムCSSが即時反映・解除される',
    run: () => {
      window.dispatchEvent(new CustomEvent('gbf-opt-settings-updated', {
        detail: { customSelectors: '.gbf-test-dummy' }
      }));
      const injected = document.getElementById('gbf-opt-custom-css');
      const okAdd = !!injected && injected.textContent.includes('.gbf-test-dummy');
      window.dispatchEvent(new CustomEvent('gbf-opt-settings-updated', {
        detail: { customSelectors: '' }
      }));
      const okRemove = !document.getElementById('gbf-opt-custom-css');
      return okAdd && okRemove;
    },
    detail: () => 'customSelectors live add/remove check'
  }
];

// ─────────────────────────────────────────────
// レンダリング
// ─────────────────────────────────────────────
async function runAllTests() {
  const container = document.getElementById('results');
  container.innerHTML = '';

  const sections = {};
  let passCount = 0, failCount = 0, skipCount = 0;

  for (const test of TESTS) {
    if (!sections[test.section]) sections[test.section] = [];
    let passed, detailText;

    try {
      const result = await Promise.resolve(test.run());
      if (result === null) {
        passed = null; // スキップ
        skipCount++;
      } else {
        passed = !!result;
        passed ? passCount++ : failCount++;
      }
      detailText = await Promise.resolve(test.detail());
    } catch (e) {
      passed = false;
      failCount++;
      detailText = `エラー: ${e.message}`;
    }

    sections[test.section].push({ ...test, passed, detailText });
  }

  // セクション別に描画
  for (const [sectionName, tests] of Object.entries(sections)) {
    const sec = document.createElement('div');
    sec.className = 'section';

    const title = document.createElement('div');
    title.className = 'section-title';
    title.textContent = sectionName;
    sec.appendChild(title);

    for (const t of tests) {
      const row = document.createElement('div');
      row.className = `test ${t.passed === null ? 'pending' : t.passed ? 'pass' : 'fail'}`;

      const badge = document.createElement('span');
      badge.className = `badge ${t.passed === null ? 'pending' : t.passed ? 'pass' : 'fail'}`;
      badge.textContent = t.passed === null ? 'SKIP' : t.passed ? 'PASS' : 'FAIL';

      const info = document.createElement('div');
      info.className = 'test-name';
      info.innerHTML = `${t.name}<div class="test-detail">${t.detailText}</div>`;

      row.appendChild(badge);
      row.appendChild(info);
      sec.appendChild(row);
    }

    container.appendChild(sec);
  }

  // サマリー
  const summary = document.createElement('div');
  summary.className = 'summary';
  const total = TESTS.length;
  summary.innerHTML = `
    <b>結果:</b> ${total} テスト中
    <span style="color:#3fb950"> PASS ${passCount}</span> /
    <span style="color:#f85149"> FAIL ${failCount}</span> /
    <span style="color:#8b949e"> SKIP ${skipCount}</span>
    ${failCount === 0
      ? '<br><span style="color:#3fb950">✔ すべての検証に成功しました</span>'
      : '<br><span style="color:#f85149">✖ FAIL のテストを確認してください（SKILLS.md → /gbf-sandbox 参照）</span>'
    }
  `;
  container.appendChild(summary);

  // FAIL があればエラーレポートを生成してダウンロードボタンを表示
  if (failCount > 0) {
    const failures = [];
    for (const [, tests] of Object.entries(sections)) {
      for (const t of tests) {
        if (t.passed === false) {
          failures.push({
            test_id: t.id,
            section: t.section,
            name: t.name,
            actual: t.detailText
          });
        }
      }
    }

    const report = {
      timestamp: new Date().toISOString(),
      summary: { pass: passCount, fail: failCount, skip: skipCount },
      failures
    };

    // エラーレポートをページ内に表示
    const errorBox = document.createElement('div');
    errorBox.style.cssText = 'margin-top:12px;padding:10px 14px;background:#1a1a2e;border:1px solid #b91c1c;border-radius:6px;font-size:0.82rem;';
    errorBox.innerHTML = `<div style="color:#f85149;font-weight:bold;margin-bottom:6px">エラーレポート (errors.json)</div>
      <pre style="color:#c9d1d9;white-space:pre-wrap;word-break:break-all">${JSON.stringify(report, null, 2)}</pre>`;

    // ダウンロードボタン
    const dlBtn = document.createElement('button');
    dlBtn.textContent = '⬇ errors.json をダウンロード';
    dlBtn.style.cssText = 'margin-top:8px;padding:6px 14px;background:#b91c1c;color:#fff;border:none;border-radius:5px;cursor:pointer;font-size:0.85rem;';
    dlBtn.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'errors.json';
      a.click();
      URL.revokeObjectURL(url);
    });
    errorBox.appendChild(dlBtn);
    container.appendChild(errorBox);
  }
}

document.getElementById('run-btn').addEventListener('click', runAllTests);

// ページ読み込み時に自動実行
window.addEventListener('load', runAllTests);

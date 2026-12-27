/**
 * GBF Optimizer v2.0.0 — サンドボックス検証ランナー
 * ui.js を直接読み込み、左サイドバー除去・誤爆防止・カスタムセレクタ・
 * ライブ切替・MAIN world 干渉ゼロを検証する。
 */

let lastCustomSelectorDetail = '';

const TESTS = [
  {
    id: 1,
    section: '左サイドバー除去',
    name: '#sidearea / ._3CTtyx1weTpsYWGGPfcPYc が非表示になり、余白がリセットされる',
    run: () => {
      const s1 = document.getElementById('sidearea');
      const s2 = document.querySelector('._3CTtyx1weTpsYWGGPfcPYc');
      const wrap = document.querySelector('.SdEyhW_kE0xoDznTZ5Wr-');
      return getComputedStyle(s1).display === 'none' &&
        getComputedStyle(s2).display === 'none' &&
        getComputedStyle(wrap).marginLeft === '0px';
    },
    detail: () => {
      const s1 = getComputedStyle(document.getElementById('sidearea')).display;
      const s2 = getComputedStyle(document.querySelector('._3CTtyx1weTpsYWGGPfcPYc')).display;
      const ml = getComputedStyle(document.querySelector('.SdEyhW_kE0xoDznTZ5Wr-')).marginLeft;
      return `sidearea=${s1}, hash=${s2}, wrapper margin-left=${ml}`;
    }
  },
  {
    id: 2,
    section: '左サイドバー除去',
    name: '実ゲーム UI（.prt-footer / .prt-header-notification / .prt-sns-area）は非表示にされない',
    run: () => {
      const f = getComputedStyle(document.querySelector('.prt-footer')).display;
      const n = getComputedStyle(document.querySelector('.prt-header-notification')).display;
      const sns = getComputedStyle(document.querySelector('.prt-sns-area')).display;
      return f !== 'none' && n !== 'none' && sns !== 'none';
    },
    detail: () => {
      const f = getComputedStyle(document.querySelector('.prt-footer')).display;
      const n = getComputedStyle(document.querySelector('.prt-header-notification')).display;
      const sns = getComputedStyle(document.querySelector('.prt-sns-area')).display;
      return `footer=${f}, header-notification=${n}, sns=${sns}`;
    }
  },
  {
    id: 3,
    section: '左サイドバー除去',
    name: '動的左サイドバー検出が 64px fixed 要素を隠し、直後兄弟の margin-left を 0px にする',
    run: () => {
      const bar = document.getElementById('dyn-sidebar-fixture');
      const sib = document.getElementById('dyn-sidebar-sibling');
      return getComputedStyle(bar).display === 'none' &&
        bar.dataset.gbfOptHiddenSidebar === '1' &&
        getComputedStyle(sib).marginLeft === '0px';
    },
    detail: () => {
      const bar = document.getElementById('dyn-sidebar-fixture');
      const sib = document.getElementById('dyn-sidebar-sibling');
      return `bar.display=${getComputedStyle(bar).display}, sibling.marginLeft=${getComputedStyle(sib).marginLeft}`;
    }
  },
  {
    id: 4,
    section: '左サイドバー除去',
    name: '動的検出が #minimalist-bar / [role="dialog"] / 低いウィジェットを誤爆しない',
    run: () => {
      const m = getComputedStyle(document.getElementById('minimalist-bar')).display;
      const d = getComputedStyle(document.getElementById('protected-dialog')).display;
      const w = getComputedStyle(document.getElementById('short-widget')).display;
      return m !== 'none' && d !== 'none' && w !== 'none';
    },
    detail: () => {
      const m = getComputedStyle(document.getElementById('minimalist-bar')).display;
      const d = getComputedStyle(document.getElementById('protected-dialog')).display;
      const w = getComputedStyle(document.getElementById('short-widget')).display;
      return `minimalist=${m}, dialog=${d}, short=${w}`;
    }
  },
  {
    id: 5,
    section: '左サイドバー除去',
    name: '#gbf-opt-sidebar に不要な広域セレクタ（.prt-* / #mbga_header / #globalNavi / banner-ad / google_ads）を含まない',
    run: () => {
      const style = document.getElementById('gbf-opt-sidebar');
      if (!style) return false;
      const css = style.textContent;
      return !css.includes('.prt-') &&
        !css.includes('#mbga_header') &&
        !css.includes('#globalNavi') &&
        !css.includes('.cookie-banner') &&
        !css.includes('banner-ad') &&
        !css.includes('google_ads');
    },
    detail: () => {
      const style = document.getElementById('gbf-opt-sidebar');
      return style ? `<style id="gbf-opt-sidebar"> (${style.textContent.length} bytes)` : '未注入';
    }
  },
  {
    id: 6,
    section: 'スクロールバー非表示',
    name: '#gbf-opt-hide-scrollbar が簡素化 CSS で注入されている（scrollbar-color なし）',
    run: () => {
      const style = document.getElementById('gbf-opt-hide-scrollbar');
      return !!style &&
        style.textContent.includes('scrollbar-width: none') &&
        style.textContent.includes('::-webkit-scrollbar') &&
        !style.textContent.includes('scrollbar-color');
    },
    detail: () => {
      const style = document.getElementById('gbf-opt-hide-scrollbar');
      return style ? style.textContent.replace(/\s+/g, ' ').trim() : '未注入';
    }
  },
  {
    id: 7,
    section: 'カスタム非表示セレクタ',
    name: '不正なセレクタ行や宣言行が混在しても、有効な行だけ適用される',
    run: () => {
      window.dispatchEvent(new CustomEvent('gbf-opt-sandbox-settings', {
        detail: {
          customSelectors: '# comment\n// js comment\n[broken\n[a="unclosed\n:is(.x\n/* unclosed\nbody { color: red; }\n.gbf-test-dummy'
        }
      }));
      const injected = document.getElementById('gbf-opt-custom-css');
      const css = injected ? injected.textContent : '';
      const okValid = Boolean(injected) &&
        css.includes('.gbf-test-dummy') &&
        !css.includes('[broken') &&
        !css.includes('unclosed') &&
        !css.includes(':is(.x') &&
        !css.includes('color: red');
      window.dispatchEvent(new CustomEvent('gbf-opt-sandbox-settings', {
        detail: { customSelectors: '' }
      }));
      const okCleared = !document.getElementById('gbf-opt-custom-css');
      lastCustomSelectorDetail = `okValid=${okValid}, okCleared=${okCleared}, css=${css.replace(/\s+/g, ' ').trim() || '(empty)'}`;
      return okValid && okCleared;
    },
    detail: () => lastCustomSelectorDetail
  },
  {
    id: 8,
    section: 'ライブ切替',
    name: '全スイッチ OFF で静的/動的サイドバー・余白・スクロールバー・カスタムCSSが元に戻り、再 ON で復帰する',
    run: () => {
      window.dispatchEvent(new CustomEvent('gbf-opt-sandbox-settings', {
        detail: { hideLeftSidebar: false, hideScrollbar: false, customSelectors: '' }
      }));
      const bar = document.getElementById('dyn-sidebar-fixture');
      const sib = document.getElementById('dyn-sidebar-sibling');
      const restored =
        getComputedStyle(document.getElementById('sidearea')).display !== 'none' &&
        getComputedStyle(bar).display !== 'none' &&
        getComputedStyle(sib).marginLeft === '64px' &&
        !document.getElementById('gbf-opt-sidebar') &&
        !document.getElementById('gbf-opt-hide-scrollbar') &&
        !document.getElementById('gbf-opt-custom-css');

      window.dispatchEvent(new CustomEvent('gbf-opt-sandbox-settings', {
        detail: { hideLeftSidebar: true, hideScrollbar: true, customSelectors: '' }
      }));
      const reapplied =
        getComputedStyle(document.getElementById('sidearea')).display === 'none' &&
        getComputedStyle(bar).display === 'none' &&
        getComputedStyle(sib).marginLeft === '0px' &&
        Boolean(document.getElementById('gbf-opt-hide-scrollbar'));

      return restored && reapplied;
    },
    detail: () => 'OFF restore & ON reapply check'
  },
  {
    id: 9,
    section: '安全性（MAIN world 干渉ゼロ）',
    name: 'ブラウザ組み込み API がすべて [native code] のまま保持されている',
    run: () => {
      const checks = [
        window.fetch,
        XMLHttpRequest.prototype.open,
        window.requestAnimationFrame,
        window.setInterval,
        HTMLCanvasElement.prototype.getContext,
        document.createElement,
        window.Image
      ];
      if (window.AudioContext) checks.push(window.AudioContext);
      return checks.every(fn => typeof fn === 'function' && Function.prototype.toString.call(fn).includes('[native code]'));
    },
    detail: () => {
      const names = [
        ['fetch', window.fetch],
        ['xhr.open', XMLHttpRequest.prototype.open],
        ['rAF', window.requestAnimationFrame],
        ['setInterval', window.setInterval],
        ['getContext', HTMLCanvasElement.prototype.getContext],
        ['createElement', document.createElement],
        ['Image', window.Image]
      ];
      if (window.AudioContext) names.push(['AudioContext', window.AudioContext]);
      const patched = names.filter(([, fn]) => !Function.prototype.toString.call(fn).includes('[native code]')).map(([n]) => n);
      return patched.length === 0 ? 'すべて native code' : `差し替え検出: ${patched.join(', ')}`;
    }
  },
  {
    id: 10,
    section: '安全性（MAIN world 干渉ゼロ）',
    name: 'グローバル変数・dataset・localStorage への刻印が存在しない',
    run: () => {
      let lsNull = true;
      try {
        lsNull = localStorage.getItem('__gbf_opt_settings') === null;
      } catch (_) {}
      return window.__GBF_OPT_LOADED__ === undefined &&
        document.documentElement.dataset.gbfOpt === undefined &&
        lsNull;
    },
    detail: () => {
      let ls = 'inaccessible';
      try { ls = String(localStorage.getItem('__gbf_opt_settings')); } catch (_) {}
      return `__GBF_OPT_LOADED__=${window.__GBF_OPT_LOADED__}, dataset.gbfOpt=${document.documentElement.dataset.gbfOpt}, localStorage=${ls}`;
    }
  }
];

async function runAllTests() {
  const container = document.getElementById('results');
  container.innerHTML = '';

  const sections = {};
  let passCount = 0;
  let failCount = 0;

  for (const test of TESTS) {
    if (!sections[test.section]) sections[test.section] = [];
    let passed;
    let detailText;

    try {
      passed = Boolean(await Promise.resolve(test.run()));
      passed ? passCount++ : failCount++;
      detailText = await Promise.resolve(test.detail());
    } catch (e) {
      passed = false;
      failCount++;
      detailText = `エラー: ${e.message}`;
    }

    sections[test.section].push({ ...test, passed, detailText });
  }

  for (const [sectionName, tests] of Object.entries(sections)) {
    const sec = document.createElement('div');
    sec.className = 'section';

    const title = document.createElement('div');
    title.className = 'section-title';
    title.textContent = sectionName;
    sec.appendChild(title);

    for (const t of tests) {
      const row = document.createElement('div');
      row.className = `test ${t.passed ? 'pass' : 'fail'}`;

      const badge = document.createElement('span');
      badge.className = `badge ${t.passed ? 'pass' : 'fail'}`;
      badge.textContent = t.passed ? 'PASS' : 'FAIL';

      const info = document.createElement('div');
      info.className = 'test-name';
      const detail = document.createElement('div');
      detail.className = 'test-detail';
      detail.textContent = t.detailText;
      info.textContent = t.name;
      info.appendChild(detail);

      row.appendChild(badge);
      row.appendChild(info);
      sec.appendChild(row);
    }

    container.appendChild(sec);
  }

  const summary = document.createElement('div');
  summary.className = 'summary';
  summary.innerHTML = `
    <b>結果:</b> ${TESTS.length} テスト中
    <span style="color:#3fb950"> PASS ${passCount}</span> /
    <span style="color:#f85149"> FAIL ${failCount}</span>
    ${failCount === 0
      ? '<br><span style="color:#3fb950">✔ すべての検証に成功しました</span>'
      : '<br><span style="color:#f85149">✖ FAIL のテストを確認してください</span>'
    }
  `;
  container.appendChild(summary);
}

document.getElementById('run-btn').addEventListener('click', runAllTests);
window.addEventListener('load', runAllTests);

/**
 * GBF Optimizer - ISOLATED World UI Script (v2.0.0)
 * MAIN world への干渉ゼロ（モンキーパッチ・localStorage 汚染・DOM 刻印なし）。
 * 左サイドバー除去・スクロールバー非表示・カスタム非表示セレクタのみを担当する。
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'gbfOptSettings';
  const SIDEBAR_STYLE_ID = 'gbf-opt-sidebar';
  const SCROLLBAR_STYLE_ID = 'gbf-opt-hide-scrollbar';
  const CUSTOM_STYLE_ID = 'gbf-opt-custom-css';

  const DEFAULT_SETTINGS = {
    hideLeftSidebar: true,
    hideScrollbar: true,
    customSelectors: ''
  };

  const SIDEBAR_CSS = [
    '#sidearea,',
    '.sidearea,',
    '._3CTtyx1weTpsYWGGPfcPYc,',
    '._2BWqQOPyLjOBWS8uhzI9ht,',
    '#cnt-submenu-navi-vertical,',
    'body.jssdk > div:first-child > div:first-child > div:first-child[data-reactid] {',
    '  display: none !important;',
    '}',
    '.SdEyhW_kE0xoDznTZ5Wr- {',
    '  margin-left: 0 !important;',
    '}',
    'body.jssdk > div:first-child > div:nth-child(2) {',
    '  margin-left: 0 !important;',
    '  left: 0 !important;',
    '}'
  ].join('\n');

  const SCROLLBAR_CSS = [
    '* {',
    '  scrollbar-width: none !important;',
    '}',
    '::-webkit-scrollbar {',
    '  display: none !important;',
    '}'
  ].join('\n');

  let settings = Object.assign({}, DEFAULT_SETTINGS);
  let fallbackTimers = [];
  let domReadyHooked = false;
  const selectorTester = document.createDocumentFragment();
  let validationSheet = null;
  try {
    if (typeof CSSStyleSheet === 'function') {
      validationSheet = new CSSStyleSheet();
    }
  } catch (_) {}

  function normalizeSettings(raw) {
    if (!raw || typeof raw !== 'object') {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
    const hideLeftSidebar = typeof raw.hideLeftSidebar === 'boolean'
      ? raw.hideLeftSidebar
      : (typeof raw.cleanupDOM === 'boolean' ? raw.cleanupDOM : DEFAULT_SETTINGS.hideLeftSidebar);
    const hideScrollbar = typeof raw.hideScrollbar === 'boolean'
      ? raw.hideScrollbar
      : DEFAULT_SETTINGS.hideScrollbar;
    const customSelectors = typeof raw.customSelectors === 'string'
      ? raw.customSelectors
      : DEFAULT_SETTINGS.customSelectors;

    return { hideLeftSidebar, hideScrollbar, customSelectors };
  }

  function injectStyle(id, cssText) {
    const existing = document.getElementById(id);
    if (existing) {
      if (existing.textContent !== cssText) {
        existing.textContent = cssText;
      }
      return;
    }
    const target = document.head || document.documentElement;
    if (!target) return;
    const style = document.createElement('style');
    style.id = id;
    style.textContent = cssText;
    target.appendChild(style);
  }

  function removeStyle(id) {
    const existing = document.getElementById(id);
    if (existing) existing.remove();
  }

  function clearFallbackTimers() {
    for (let i = 0; i < fallbackTimers.length; i++) {
      clearTimeout(fallbackTimers[i]);
    }
    fallbackTimers = [];
  }

  function restoreDynamicLeftSidebar() {
    clearFallbackTimers();
    try {
      document.querySelectorAll('[data-gbf-opt-hidden-sidebar="1"]').forEach(el => {
        el.style.removeProperty('display');
        delete el.dataset.gbfOptHiddenSidebar;
      });
      document.querySelectorAll('[data-gbf-opt-margin-reset="1"]').forEach(el => {
        el.style.removeProperty('margin-left');
        delete el.dataset.gbfOptMarginReset;
      });
    } catch (_) {}
  }

  function hideDynamicLeftSidebar() {
    try {
      if (!document.body) return;
      const candidates = [];
      for (let i = 0; i < document.body.children.length; i++) {
        candidates.push(document.body.children[i]);
      }
      const gameContainer = document.getElementById('mobage-game-container');
      if (gameContainer && gameContainer.parentElement) {
        const siblings = gameContainer.parentElement.children;
        for (let i = 0; i < siblings.length; i++) {
          const sib = siblings[i];
          if (!candidates.includes(sib)) candidates.push(sib);
        }
      }

      const minHeight = Math.max(300, Math.floor(window.innerHeight * 0.5));

      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (!el || el.nodeType !== 1 || el.dataset.gbfOptHiddenSidebar === '1') continue;
        if (el.id && el.id.startsWith('minimalist-')) continue;
        if (el.id === 'mobage-game-container' || el.id === 'wrapper') continue;
        if (el.getAttribute('role') === 'dialog' || el.getAttribute('aria-modal') === 'true') continue;
        if (el.querySelector && el.querySelector('#mobage-game-container, #wrapper, canvas')) continue;

        const cs = window.getComputedStyle(el);
        if (cs.position !== 'fixed' || cs.display === 'none') continue;
        const leftVal = parseFloat(cs.left);
        const topVal = parseFloat(cs.top);
        if (Number.isNaN(leftVal) || Math.abs(leftVal) > 2) continue;
        if (Number.isNaN(topVal) || Math.abs(topVal) > 2) continue;

        const rect = el.getBoundingClientRect();
        if (rect.width >= 32 && rect.width <= 84 && rect.height >= minHeight) {
          el.style.setProperty('display', 'none', 'important');
          el.dataset.gbfOptHiddenSidebar = '1';
          const next = el.nextElementSibling;
          if (next) {
            const marginLeft = parseFloat(window.getComputedStyle(next).marginLeft);
            if (!Number.isNaN(marginLeft) && Math.abs(marginLeft - rect.width) <= 8) {
              next.style.setProperty('margin-left', '0px', 'important');
              next.dataset.gbfOptMarginReset = '1';
            }
          }
        }
      }
    } catch (_) {}
  }

  function scheduleDynamicFallback() {
    clearFallbackTimers();
    const runIfEnabled = () => {
      if (settings.hideLeftSidebar) hideDynamicLeftSidebar();
    };
    if (document.readyState === 'loading') {
      if (!domReadyHooked) {
        domReadyHooked = true;
        document.addEventListener('DOMContentLoaded', () => {
          domReadyHooked = false;
          if (!settings.hideLeftSidebar) return;
          hideDynamicLeftSidebar();
          clearFallbackTimers();
          fallbackTimers.push(
            setTimeout(runIfEnabled, 1500),
            setTimeout(runIfEnabled, 3500)
          );
        }, { once: true });
      }
    } else {
      hideDynamicLeftSidebar();
      fallbackTimers.push(
        setTimeout(runIfEnabled, 1500),
        setTimeout(runIfEnabled, 3500)
      );
    }
  }

  function setLeftSidebarHidden(enabled) {
    if (enabled) {
      injectStyle(SIDEBAR_STYLE_ID, SIDEBAR_CSS);
      scheduleDynamicFallback();
    } else {
      removeStyle(SIDEBAR_STYLE_ID);
      restoreDynamicLeftSidebar();
    }
  }

  function setScrollbarHidden(enabled) {
    if (enabled) {
      injectStyle(SCROLLBAR_STYLE_ID, SCROLLBAR_CSS);
    } else {
      removeStyle(SCROLLBAR_STYLE_ID);
    }
  }

  function isValidSelector(line) {
    if (!line || line.startsWith('@') || line.includes('{') || line.includes('}') || line.includes(';')) {
      return false;
    }
    if (validationSheet) {
      try {
        validationSheet.insertRule(`${line} { display: none !important; }`, 0);
        const ok = validationSheet.cssRules.length === 1 &&
          validationSheet.cssRules[0] instanceof CSSStyleRule;
        while (validationSheet.cssRules.length > 0) {
          validationSheet.deleteRule(0);
        }
        if (!ok) return false;
      } catch (_) {
        while (validationSheet.cssRules.length > 0) {
          validationSheet.deleteRule(0);
        }
        return false;
      }
    }
    try {
      selectorTester.querySelector(line);
      return true;
    } catch (_) {
      return false;
    }
  }

  function parseValidSelectors(rawText) {
    if (typeof rawText !== 'string') return [];
    const lines = rawText.split(/\r?\n/);
    const valid = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith('//')) continue;
      if (line.startsWith('/*') && line.endsWith('*/')) continue;
      if (isValidSelector(line)) {
        valid.push(line);
      }
    }
    return valid;
  }

  function applyCustomSelectors(rawText) {
    const validLines = parseValidSelectors(rawText);
    if (validLines.length === 0) {
      removeStyle(CUSTOM_STYLE_ID);
      return;
    }
    injectStyle(
      CUSTOM_STYLE_ID,
      validLines.map(sel => `${sel} { display: none !important; }`).join('\n')
    );
  }

  function applyAll(nextSettings) {
    settings = normalizeSettings(nextSettings);
    setLeftSidebarHidden(settings.hideLeftSidebar);
    setScrollbarHidden(settings.hideScrollbar);
    applyCustomSelectors(settings.customSelectors);
  }

  const isExtension = typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime && chrome.runtime.id) &&
    Boolean(chrome.storage && chrome.storage.local);

  if (isExtension) {
    chrome.storage.local.get(STORAGE_KEY, (data) => {
      if (!chrome.runtime.lastError && data && data[STORAGE_KEY]) {
        applyAll(data[STORAGE_KEY]);
        return;
      }
      if (chrome.storage.sync) {
        chrome.storage.sync.get(STORAGE_KEY, (syncData) => {
          if (!chrome.runtime.lastError && syncData && syncData[STORAGE_KEY]) {
            const migrated = normalizeSettings(syncData[STORAGE_KEY]);
            chrome.storage.local.set({ [STORAGE_KEY]: migrated });
            applyAll(migrated);
          } else {
            applyAll(DEFAULT_SETTINGS);
          }
        });
      } else {
        applyAll(DEFAULT_SETTINGS);
      }
    });

    if (chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue) {
          applyAll(changes[STORAGE_KEY].newValue);
        }
      });
    }
  } else {
    // sandbox/index.html 単体検証用（実拡張機能では登録しない）
    applyAll(DEFAULT_SETTINGS);
    window.addEventListener('gbf-opt-sandbox-settings', (e) => {
      if (e && e.detail && typeof e.detail === 'object') {
        applyAll(Object.assign({}, settings, e.detail));
      }
    });
  }
})();

/**
 * GBF Optimizer - Content Script (v1.3.0)
 * game.granbluefantasy.jp 専用パフォーマンス最適化スクリプト
 * run_at: document_start / world: MAIN で実行（ゲームJSより先に処理）
 */
(function () {
  'use strict';

  // 二重実行防止ガード（MAIN world 登録 + injector.js フォールバック併用対策）
  if (window.__GBF_OPT_LOADED__) return;
  window.__GBF_OPT_LOADED__ = true;
  if (document.documentElement) {
    document.documentElement.dataset.gbfOpt = '1';
  }

  // ============================================================
  // 0. 設定読み込み（popup UI からの ON/OFF とカスタムCSS）
  //    injector.js が chrome.storage.sync → localStorage へ同期済み。
  // ============================================================
  const LOCAL_SETTINGS_KEY = '__gbf_opt_settings';
  const DEFAULT_SETTINGS = {
    visibilitySpoof: true,
    workerRAF: true,
    workerTimers: true,
    webglOpt: true,
    blockTrackers: true,
    cleanupDOM: true,
    imageDecode: true,
    preconnect: true,
    keepAudioAlive: true,
    hideScrollbar: true,
    customSelectors: ''
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
      if (raw) {
        return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(raw));
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_SETTINGS);
  }

  let SETTINGS = loadSettings();

  // ============================================================
  // 1. Visibility API 偽装（実際の可視状態を内部保持）
  //    §3/§4 のため、偽装のON/OFFに関わらず本物のgetterは先に確保する。
  // ============================================================
  const realHiddenDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
  const realVisDesc = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState');
  const isReallyHidden = () => {
    try {
      if (realHiddenDesc && realHiddenDesc.get) return !!realHiddenDesc.get.call(document);
      if (realVisDesc && realVisDesc.get) return realVisDesc.get.call(document) !== 'visible';
    } catch (_) {}
    return false;
  };
  const visListeners = [];

  // visibilitychange を内部リスナーへ通知（偽装ON時のみ伝播遮断）
  document.addEventListener('visibilitychange', e => {
    const hidden = isReallyHidden();
    for (let i = 0; i < visListeners.length; i++) {
      try { visListeners[i](hidden); } catch (_) {}
    }
    if (SETTINGS.visibilitySpoof) {
      e.stopImmediatePropagation();
    }
  }, true);

  if (SETTINGS.visibilitySpoof) {
    try {
      Object.defineProperty(document, 'hidden', {
        get: () => false,
        configurable: true
      });
      Object.defineProperty(document, 'visibilityState', {
        get: () => 'visible',
        configurable: true
      });
      Object.defineProperty(document, 'webkitHidden', {
        get: () => false,
        configurable: true
      });
      Object.defineProperty(document, 'webkitVisibilityState', {
        get: () => 'visible',
        configurable: true
      });
    } catch (_) {}

    window.addEventListener('visibilitychange', e => e.stopImmediatePropagation(), true);

    ['webkitvisibilitychange', 'pagehide', 'freeze'].forEach(type => {
      document.addEventListener(type, e => e.stopImmediatePropagation(), true);
      window.addEventListener(type, e => e.stopImmediatePropagation(), true);
    });

    // ============================================================
    // 2. フォーカス・ブラーイベント防止
    //    ウィンドウを切り替えてもGBFが停止・音量を下げないようにする。
    // ============================================================
    window.addEventListener('blur', e => e.stopImmediatePropagation(), true);
    document.addEventListener('blur', e => e.stopImmediatePropagation(), true);
  }

  // ============================================================
  // 3. Web Worker による requestAnimationFrame 精度維持
  //    非表示時のみ Worker 経由で60fpsティックを送りメインループを維持。
  // ============================================================
  if (SETTINGS.workerRAF) (function patchRAF() {
    const workerCode = `
      let iv = null;
      self.onmessage = function(e) {
        if (e.data === 'start' && !iv) {
          iv = setInterval(() => self.postMessage('tick'), 1000 / 60);
        } else if (e.data === 'stop' && iv) {
          clearInterval(iv);
          iv = null;
        }
      };
    `;

    let worker;
    try {
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      worker = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);
    } catch (_) {
      return;
    }

    const nativeRAF = window.requestAnimationFrame.bind(window);
    const nativeCAF = window.cancelAnimationFrame.bind(window);

    const pendingNative = new Map();
    const pendingWorker = new Map();
    let nextId = 1;
    let workerRunning = false;

    const startWorker = () => {
      if (!workerRunning) {
        workerRunning = true;
        worker.postMessage('start');
      }
    };

    const stopWorker = () => {
      if (workerRunning) {
        workerRunning = false;
        worker.postMessage('stop');
      }
    };

    const scheduleNative = (id, cb) => {
      const nativeId = nativeRAF(ts => {
        if (!pendingNative.has(id)) return;
        pendingNative.delete(id);
        cb(ts);
      });
      pendingNative.set(id, { nativeId, cb });
    };

    worker.onmessage = function () {
      if (!isReallyHidden() || pendingWorker.size === 0) return;
      const now = performance.now();
      const callbacks = new Map(pendingWorker);
      pendingWorker.clear();
      callbacks.forEach(cb => {
        try { cb(now); } catch (_) {}
      });
    };

    visListeners.push(hidden => {
      if (hidden) {
        pendingNative.forEach((entry, id) => {
          nativeCAF(entry.nativeId);
          pendingWorker.set(id, entry.cb);
        });
        pendingNative.clear();
        startWorker();
      } else {
        stopWorker();
        const toFlush = new Map(pendingWorker);
        pendingWorker.clear();
        toFlush.forEach((cb, id) => {
          scheduleNative(id, cb);
        });
      }
    });

    if (isReallyHidden()) {
      startWorker();
    }

    window.requestAnimationFrame = function (cb) {
      if (typeof cb !== 'function') return 0;
      const id = nextId++;
      if (!isReallyHidden()) {
        scheduleNative(id, cb);
        return id;
      }
      startWorker();
      pendingWorker.set(id, cb);
      return id;
    };

    window.cancelAnimationFrame = function (id) {
      if (pendingWorker.has(id)) {
        pendingWorker.delete(id);
      } else if (pendingNative.has(id)) {
        const entry = pendingNative.get(id);
        pendingNative.delete(id);
        nativeCAF(entry.nativeId);
      } else {
        nativeCAF(id);
      }
    };
  })();

  // ============================================================
  // 4. setInterval / setTimeout スロットリング防止
  //    実可視状態が非表示かつ1000ms未満のタイマーのみWorkerへ中継。
  // ============================================================
  if (SETTINGS.workerTimers) (function patchTimers() {
    const timerWorkerCode = `
      const timers = new Map();
      self.onmessage = function(e) {
        const { type, id, delay } = e.data;
        if (type === 'setTimeout') {
          const wid = setTimeout(() => {
            timers.delete(id);
            self.postMessage({ id });
          }, delay);
          timers.set(id, wid);
        } else if (type === 'setInterval') {
          const wid = setInterval(() => self.postMessage({ id }), delay);
          timers.set(id, wid);
        } else if (type === 'clearTimeout' || type === 'clearInterval') {
          const wid = timers.get(id);
          if (wid !== undefined) {
            clearTimeout(wid);
            clearInterval(wid);
            timers.delete(id);
          }
        }
      };
    `;

    let timerWorker;
    try {
      const blob = new Blob([timerWorkerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      timerWorker = new Worker(blobUrl);
      URL.revokeObjectURL(blobUrl);
    } catch (_) {
      return;
    }

    const callbacks = new Map();
    let nextTimerId = 100000;

    timerWorker.onmessage = function (e) {
      const cb = callbacks.get(e.data.id);
      if (cb) {
        try { cb(); } catch (_) {}
      }
    };

    const _nativeSetInterval = window.setInterval.bind(window);
    const _nativeSetTimeout = window.setTimeout.bind(window);
    const _nativeClearInterval = window.clearInterval.bind(window);
    const _nativeClearTimeout = window.clearTimeout.bind(window);

    window.setInterval = function (cb, delay, ...args) {
      const ms = Number(delay) || 0;
      if (typeof cb !== 'function' || !isReallyHidden() || ms >= 1000) {
        return _nativeSetInterval(cb, delay, ...args);
      }
      const id = nextTimerId++;
      callbacks.set(id, () => cb(...args));
      timerWorker.postMessage({ type: 'setInterval', id, delay: Math.max(ms, 4) });
      return id;
    };

    window.setTimeout = function (cb, delay, ...args) {
      const ms = Number(delay) || 0;
      if (typeof cb !== 'function' || !isReallyHidden() || ms >= 1000) {
        return _nativeSetTimeout(cb, delay, ...args);
      }
      const id = nextTimerId++;
      callbacks.set(id, () => {
        callbacks.delete(id);
        cb(...args);
      });
      timerWorker.postMessage({ type: 'setTimeout', id, delay: Math.max(ms, 4) });
      return id;
    };

    window.clearInterval = function (id) {
      if (callbacks.has(id)) {
        callbacks.delete(id);
        timerWorker.postMessage({ type: 'clearInterval', id });
      } else {
        _nativeClearInterval(id);
      }
    };

    window.clearTimeout = function (id) {
      if (callbacks.has(id)) {
        callbacks.delete(id);
        timerWorker.postMessage({ type: 'clearTimeout', id });
      } else {
        _nativeClearTimeout(id);
      }
    };
  })();

  // ============================================================
  // 5. WebGL コンテキスト最適化
  //    GPU高性能モードを強制し、drawingBufferの無駄な保持を防ぐ。
  // ============================================================
  if (SETTINGS.webglOpt) (function patchWebGL() {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        attrs = Object.assign(
          {
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
            failIfMajorPerformanceCaveat: false,
            desynchronized: true
          },
          attrs || {}
        );
      }
      return orig.call(this, type, attrs);
    };
  })();

  // ============================================================
  // 6. fetch / XHR / sendBeacon による JS層トラッカーブロック
  //    rules.json と同期し、相対URLは即スキップする。
  // ============================================================
  if (SETTINGS.blockTrackers) (function blockTrackers() {
    const BLOCK_RE = /(?:^|\.)(?:google-analytics\.com|googletagmanager\.com|analytics\.google\.com|doubleclick\.net|googlesyndication\.com|googleadservices\.com|app-measurement\.com|connect\.facebook\.net|platform\.twitter\.com|adjust\.(?:com|io|net)|amplitude\.com|segment\.io|cdn\.embedly\.com|nr-data\.net|newrelic\.com|sentry\.io|mixpanel\.com|stats\.mobage\.com|dena-analytics\.com|firebaselogging-pa\.googleapis\.com|crashlyticsreports-pa\.googleapis\.com|datadoghq-browser-agent\.com|browser-intake-datadoghq\.com)$/i;

    const isBlocked = url => {
      if (url instanceof URL) url = url.href;
      if (typeof url !== 'string' || !url) return false;
      if (url.charCodeAt(0) === 47 && url.charCodeAt(1) !== 47) return false;
      try {
        return BLOCK_RE.test(new URL(url, location.href).hostname);
      } catch (_) {
        return BLOCK_RE.test(url);
      }
    };

    const origFetch = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === 'string'
        ? input
        : (input instanceof URL ? input.href : (input && input.url));
      if (isBlocked(url)) {
        return Promise.resolve(new Response('', { status: 204, statusText: 'No Content' }));
      }
      return origFetch.apply(this, arguments);
    };

    const origOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      this._gbfopt_blocked = isBlocked(url);
      return origOpen.apply(this, arguments);
    };
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.send = function () {
      if (this._gbfopt_blocked) return;
      return origSend.apply(this, arguments);
    };

    if (typeof navigator.sendBeacon === 'function') {
      const origBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = function (url, data) {
        if (isBlocked(url)) return true;
        return origBeacon(url, data);
      };
    }
  })();

  // ============================================================
  // 7. DOM 不要要素・左サイドバーの除去（即時切替対応・MutationObserver不使用）
  // ============================================================
  let setCleanupEnabled;
  (function cleanupDOM() {
    const STYLE_ID = 'gbf-opt-cleanup';
    const REMOVE_SELECTORS = [
      '#sidearea',                    // mbga 左サイドバー
      '.sidearea',
      '._3CTtyx1weTpsYWGGPfcPYc',     // GBF PC 左サイドバー本体
      '._2BWqQOPyLjOBWS8uhzI9ht',     // GBF PC 左ミニメニュー
      '#cnt-submenu-navi-vertical',   // 縦型サブメニュー
      'body.jssdk > div:first-child > div:first-child > div:first-child[data-reactid]', // Mobage JSSDK 左ラッパー
      '#mbga_header',                 // mbga ヘッダー
      '#globalNavi',                  // mbga グローバルナビ
      '.prt-sns-area',                // SNS シェアエリア
      '.prt-footer',                  // フッター
      '#footer',
      '.cookie-banner',               // Cookie 通知バナー
      '.prt-header-notification',     // ヘッダー通知エリア
      '[class*="banner-ad"]',         // 広告バナー
      '[id*="google_ads"]',           // Google 広告
      'iframe[src*="doubleclick"]',   // DoubleClick iframe
      'iframe[src*="googleadservices"]'
    ];
    const CLEANUP_CSS = [
      `${REMOVE_SELECTORS.join(',\n')} { display: none !important; }`,
      '.SdEyhW_kE0xoDznTZ5Wr- { margin-left: 0 !important; }',
      'body.jssdk > div:first-child > div:nth-child(2) { margin-left: 0 !important; left: 0 !important; }'
    ].join('\n');

    function injectStyle() {
      if (document.getElementById(STYLE_ID)) return;
      const target = document.head || document.documentElement;
      if (!target) return;
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CLEANUP_CSS;
      target.appendChild(style);
    }

    function removeStyle() {
      const existing = document.getElementById(STYLE_ID);
      if (existing) existing.remove();
    }

    function restoreDynamicLeftSidebar() {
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

        for (let i = 0; i < candidates.length; i++) {
          const el = candidates[i];
          if (!el || el.nodeType !== 1 || el.dataset.gbfOptHiddenSidebar === '1') continue;
          if (el.id && el.id.startsWith('minimalist-')) continue;
          if (el.id === 'mobage-game-container' || el.id === 'wrapper') continue;
          if (el.querySelector && el.querySelector('#mobage-game-container, #wrapper, canvas')) continue;

          const cs = window.getComputedStyle(el);
          if (cs.position !== 'fixed' || cs.display === 'none') continue;
          const leftVal = parseFloat(cs.left);
          if (Number.isNaN(leftVal) || Math.abs(leftVal) > 2) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width >= 32 && rect.width <= 84 && rect.height >= 300) {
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

    setCleanupEnabled = function (enabled) {
      if (enabled) {
        if (document.head || document.documentElement) {
          injectStyle();
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            if (SETTINGS.cleanupDOM) injectStyle();
          }, { once: true });
        }
        if (document.readyState === 'loading') {
          document.addEventListener('DOMContentLoaded', () => {
            if (!SETTINGS.cleanupDOM) return;
            hideDynamicLeftSidebar();
            setTimeout(() => { if (SETTINGS.cleanupDOM) hideDynamicLeftSidebar(); }, 1500);
          }, { once: true });
        } else {
          hideDynamicLeftSidebar();
          setTimeout(() => { if (SETTINGS.cleanupDOM) hideDynamicLeftSidebar(); }, 1500);
        }
      } else {
        removeStyle();
        restoreDynamicLeftSidebar();
      }
    };

    if (SETTINGS.cleanupDOM) {
      setCleanupEnabled(true);
    }
  })();

  // ============================================================
  // 8. 画像デコード最適化
  // ============================================================
  if (SETTINGS.imageDecode) (function patchImageDecode() {
    const origCreate = document.createElement;
    document.createElement = function (tag) {
      const el = origCreate.apply(this, arguments);
      if (typeof tag === 'string' && tag.toLowerCase() === 'img') {
        el.decoding = 'async';
      }
      return el;
    };

    try {
      const OrigImage = window.Image;
      if (typeof OrigImage === 'function') {
        window.Image = new Proxy(OrigImage, {
          construct(target, args, newTarget) {
            const img = Reflect.construct(target, args, newTarget);
            img.decoding = 'async';
            return img;
          }
        });
      }
    } catch (_) {}
  })();

  // ============================================================
  // 9. GBF CDN への preconnect / dns-prefetch ヒント挿入
  // ============================================================
  if (SETTINGS.preconnect) (function addPreconnect() {
    const PRECONNECT_ORIGINS = [
      'https://prd-game-a-granbluefantasy.akamaized.net',
      'https://prd-game-a1-granbluefantasy.akamaized.net',
      'https://prd-game-a2-granbluefantasy.akamaized.net',
      'https://prd-game-a3-granbluefantasy.akamaized.net',
      'https://game.granbluefantasy.jp'
    ];
    const DNS_PREFETCH_ORIGINS = [
      'https://prd-game-a4-granbluefantasy.akamaized.net',
      'https://prd-game-a5-granbluefantasy.akamaized.net'
    ];

    let inserted = false;
    function insertHints() {
      if (inserted) return;
      const head = document.head;
      if (!head) return;
      inserted = true;

      const frag = document.createDocumentFragment();
      PRECONNECT_ORIGINS.forEach(href => {
        if (href === location.origin) return;
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = href;
        link.crossOrigin = 'anonymous';
        frag.appendChild(link);
      });
      DNS_PREFETCH_ORIGINS.forEach(href => {
        const link = document.createElement('link');
        link.rel = 'dns-prefetch';
        link.href = href;
        frag.appendChild(link);
      });
      head.appendChild(frag);
    }

    if (document.head) {
      insertHints();
    } else if (document.documentElement) {
      const obs = new MutationObserver(() => {
        if (document.head) {
          obs.disconnect();
          insertHints();
        }
      });
      obs.observe(document.documentElement, { childList: true });
      document.addEventListener('DOMContentLoaded', () => {
        obs.disconnect();
        insertHints();
      }, { once: true });
    } else {
      document.addEventListener('DOMContentLoaded', insertHints, { once: true });
    }
  })();

  // ============================================================
  // 10. Audio Context サスペンド防止
  // ============================================================
  if (SETTINGS.keepAudioAlive) (function keepAudioAlive() {
    try {
      const OrigAudioContext = window.AudioContext || window.webkitAudioContext;
      if (!OrigAudioContext) return;

      const OrigProto = OrigAudioContext.prototype;
      const origSuspend = OrigProto.suspend;
      const origResume = OrigProto.resume;

      OrigProto.suspend = function () {
        const stack = new Error().stack || '';
        if (stack.includes('chrome-extension') || stack.includes('native')) {
          return Promise.resolve();
        }
        this._gbfopt_explicitSuspend = true;
        return origSuspend.call(this);
      };

      OrigProto.resume = function () {
        this._gbfopt_explicitSuspend = false;
        return origResume.call(this);
      };

      const wrapAudioCtor = Ctor => new Proxy(Ctor, {
        construct(target, args, newTarget) {
          const ctx = Reflect.construct(target, args, newTarget);
          try {
            ctx.addEventListener('statechange', () => {
              if (ctx.state === 'running') {
                ctx._gbfopt_wasRunning = true;
              } else if (
                ctx.state === 'suspended' &&
                ctx._gbfopt_wasRunning &&
                !ctx._gbfopt_explicitSuspend
              ) {
                origResume.call(ctx).catch(() => {});
              }
            });
          } catch (_) {}
          return ctx;
        }
      });

      if (window.AudioContext) {
        window.AudioContext = wrapAudioCtor(window.AudioContext);
      }
      if (window.webkitAudioContext && window.webkitAudioContext !== OrigAudioContext) {
        window.webkitAudioContext = wrapAudioCtor(window.webkitAudioContext);
      } else if (window.webkitAudioContext && window.AudioContext) {
        window.webkitAudioContext = window.AudioContext;
      }
    } catch (_) {}
  })();

  // ============================================================
  // 11. スクロールバー非表示（Hide Scrollbar 統合・即時切替対応）
  // ============================================================
  let setScrollbarHidden;
  (function hideScrollbar() {
    const STYLE_ID = 'gbf-opt-hide-scrollbar';
    const CSS = [
      'html, body, * {',
      '  scrollbar-width: none !important;',
      '  scrollbar-color: unset !important;',
      '}',
      '::-webkit-scrollbar {',
      '  display: none !important;',
      '  width: 0 !important;',
      '  height: 0 !important;',
      '}'
    ].join('\n');

    function inject() {
      try {
        if (document.getElementById(STYLE_ID)) return;
        const target = document.head || document.documentElement;
        if (!target) return;
        const style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = CSS;
        target.appendChild(style);
      } catch (_) {}
    }

    function remove() {
      const existing = document.getElementById(STYLE_ID);
      if (existing) existing.remove();
    }

    setScrollbarHidden = function (enabled) {
      if (enabled) {
        if (document.head || document.documentElement) {
          inject();
        } else {
          document.addEventListener('DOMContentLoaded', () => {
            if (SETTINGS.hideScrollbar) inject();
          }, { once: true });
        }
      } else {
        remove();
      }
    };

    if (SETTINGS.hideScrollbar) {
      setScrollbarHidden(true);
    }
  })();

  // ============================================================
  // 12. カスタム非表示セレクタ & ライブ設定更新
  // ============================================================
  const CUSTOM_STYLE_ID = 'gbf-opt-custom-css';

  function applyCustomSelectors(rawText) {
    try {
      const lines = typeof rawText === 'string'
        ? rawText
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(l => l && !l.includes('{') && !l.includes('}'))
        : [];

      const existing = document.getElementById(CUSTOM_STYLE_ID);
      if (lines.length === 0) {
        if (existing) existing.remove();
        return;
      }

      const css = `${lines.join(',\n')} { display: none !important; }`;
      if (existing) {
        existing.textContent = css;
        return;
      }

      const target = document.head || document.documentElement;
      if (!target) {
        document.addEventListener('DOMContentLoaded', () => applyCustomSelectors(rawText), { once: true });
        return;
      }
      const style = document.createElement('style');
      style.id = CUSTOM_STYLE_ID;
      style.textContent = css;
      target.appendChild(style);
    } catch (_) {}
  }

  function applyLiveStyles(cfg) {
    SETTINGS = cfg;
    if (typeof setCleanupEnabled === 'function') {
      setCleanupEnabled(Boolean(cfg.cleanupDOM));
    }
    if (typeof setScrollbarHidden === 'function') {
      setScrollbarHidden(Boolean(cfg.hideScrollbar));
    }
    applyCustomSelectors(cfg.customSelectors);
  }

  applyCustomSelectors(SETTINGS.customSelectors);

  window.addEventListener('gbf-opt-settings-updated', e => {
    if (e && e.detail && typeof e.detail === 'object') {
      applyLiveStyles(Object.assign({}, DEFAULT_SETTINGS, e.detail));
    }
  });

})();

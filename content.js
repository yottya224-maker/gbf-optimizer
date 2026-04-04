/**
 * GBF Optimizer - Content Script
 * game.granbluefantasy.jp 専用パフォーマンス最適化スクリプト
 * run_at: document_start で実行（ゲームJSより先に処理）
 */
(function () {
  'use strict';

  // ============================================================
  // 1. Visibility API 偽装
  //    GBFはdocument.hiddenがtrueになるとゲームを一時停止するため、
  //    常にvisible状態に偽装してバックグラウンドでも動作させる。
  // ============================================================
  try {
    Object.defineProperty(document, 'hidden', {
      get: () => false,
      configurable: true
    });
    Object.defineProperty(document, 'visibilityState', {
      get: () => 'visible',
      configurable: true
    });
    // webkit 接頭辞版も対応
    Object.defineProperty(document, 'webkitHidden', {
      get: () => false,
      configurable: true
    });
    Object.defineProperty(document, 'webkitVisibilityState', {
      get: () => 'visible',
      configurable: true
    });
  } catch (_) {}

  // visibilitychange / pagehide イベントをゲームハンドラに届かせない
  ['visibilitychange', 'webkitvisibilitychange', 'pagehide', 'freeze'].forEach(type => {
    document.addEventListener(type, e => e.stopImmediatePropagation(), true);
    window.addEventListener(type, e => e.stopImmediatePropagation(), true);
  });

  // ============================================================
  // 2. フォーカス・ブラーイベント防止
  //    ウィンドウを切り替えてもGBFが停止・音量を下げないようにする。
  //    (GBF Sound Focus userscript と同等の手法)
  // ============================================================
  window.addEventListener('blur', e => e.stopImmediatePropagation(), true);
  document.addEventListener('blur', e => e.stopImmediatePropagation(), true);

  // ============================================================
  // 3. Web Worker による requestAnimationFrame 精度維持
  //    ChromeはバックグラウンドタブでrAFを1fps以下に制限するが、
  //    Web Workerのsetintervalは制限されないため、Worker経由で
  //    60fpsのティックを送り続けることでメインループを維持する。
  // ============================================================
  (function patchRAF() {
    const workerCode = `
      let iv = null;
      self.onmessage = function(e) {
        if (e.data === 'start' && !iv) {
          iv = setInterval(() => self.postMessage('tick'), 1000 / 60);
        } else if (e.data === 'stop') {
          clearInterval(iv);
          iv = null;
        }
      };
    `;

    let worker;
    try {
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      worker = new Worker(URL.createObjectURL(blob));
    } catch (_) {
      return; // Workerが使えない環境はスキップ
    }

    const pending = new Map();
    let nextId = 1;

    // Workerからのティックでコールバックを全て実行
    worker.onmessage = function () {
      if (document.visibilityState === 'visible') {
        // フォアグラウンド時はネイティブrAFに任せる（二重実行防止）
        return;
      }
      const now = performance.now();
      const callbacks = new Map(pending);
      pending.clear();
      callbacks.forEach((cb) => {
        try { cb(now); } catch (_) {}
      });
    };

    // バックグラウンド遷移時のみWorkerを起動
    document.addEventListener('visibilitychange', () => {
      // (偽装しているが念のため実際の状態でチェック)
    }, true);

    // Workerを常時起動（visibility偽装でフォアグラウンドの場合はonmessageが早期returnするだけ）
    worker.postMessage('start');

    const nativeRAF = window.requestAnimationFrame.bind(window);
    const nativeCAF = window.cancelAnimationFrame.bind(window);

    window.requestAnimationFrame = function (cb) {
      // フォアグラウンド時はネイティブに委譲
      if (!document.hidden) {
        return nativeRAF(cb);
      }
      const id = nextId++;
      pending.set(id, cb);
      return id;
    };

    window.cancelAnimationFrame = function (id) {
      if (pending.has(id)) {
        pending.delete(id);
      } else {
        nativeCAF(id);
      }
    };
  })();

  // ============================================================
  // 4. setInterval / setTimeout スロットリング防止
  //    Chrome は非アクティブタブのタイマーを最小1000msに制限する。
  //    Workerで正確なタイマーを維持し、メインスレッドに中継する。
  // ============================================================
  (function patchTimers() {
    const timerWorkerCode = `
      const timers = new Map();
      let nextId = 1;
      self.onmessage = function(e) {
        const { type, id, delay, interval } = e.data;
        if (type === 'setTimeout') {
          const wid = setTimeout(() => {
            self.postMessage({ id });
            timers.delete(id);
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
      timerWorker = new Worker(URL.createObjectURL(blob));
    } catch (_) {
      return;
    }

    const callbacks = new Map();
    let nextTimerId = 100000; // ネイティブIDと衝突しないよう大きな値から

    timerWorker.onmessage = function (e) {
      const cb = callbacks.get(e.data.id);
      if (cb) {
        try { cb(); } catch (_) {}
        // setTimeoutの場合は削除（setIntervalは残す）
        // ※Worker側でsetTimeoutは自動削除されるが、callbacks側は残る
        // → setIntervalとsetTimeoutの区別はタグで管理
      }
    };

    const _nativeSetInterval = window.setInterval.bind(window);
    const _nativeSetTimeout = window.setTimeout.bind(window);
    const _nativeClearInterval = window.clearInterval.bind(window);
    const _nativeClearTimeout = window.clearTimeout.bind(window);

    // バックグラウンドの場合のみWorkerに委譲（50ms未満の精度が必要なタイマー向け）
    window.setInterval = function (cb, delay, ...args) {
      if (typeof cb !== 'function' || document.visibilityState === 'visible' || delay >= 1000) {
        return _nativeSetInterval(cb, delay, ...args);
      }
      const id = nextTimerId++;
      callbacks.set(id, () => cb(...args));
      timerWorker.postMessage({ type: 'setInterval', id, delay: Math.max(delay, 4) });
      return id;
    };

    window.setTimeout = function (cb, delay, ...args) {
      if (typeof cb !== 'function' || document.visibilityState === 'visible' || delay >= 1000) {
        return _nativeSetTimeout(cb, delay, ...args);
      }
      const id = nextTimerId++;
      callbacks.set(id, () => {
        cb(...args);
        callbacks.delete(id);
      });
      timerWorker.postMessage({ type: 'setTimeout', id, delay: Math.max(delay, 4) });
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
  //    GBFはPIXI.jsを使用しているため、webgl/webgl2の両方に適用。
  // ============================================================
  (function patchWebGL() {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, attrs) {
      if (type === 'webgl' || type === 'webgl2') {
        attrs = Object.assign(
          {
            powerPreference: 'high-performance',
            preserveDrawingBuffer: false,
            failIfMajorPerformanceCaveat: false,
            desynchronized: true  // VSyncを外してレイテンシ削減
          },
          attrs || {}
        );
      }
      return orig.call(this, type, attrs);
    };
  })();

  // ============================================================
  // 6. fetch / XHR による JS層トラッカーブロック
  //    declarativeNetRequestで防ぎきれないケース（動的URL等）への
  //    二重防御。ゲームの通信には一切干渉しない。
  // ============================================================
  (function blockTrackers() {
    const BLOCK_RE = /(?:google-analytics\.com|googletagmanager\.com|analytics\.google\.com|doubleclick\.net|googlesyndication\.com|connect\.facebook\.net|platform\.twitter\.com|adjust\.(?:com|io|net)|amplitude\.com|segment\.io|nr-data\.net|newrelic\.com|sentry\.io|mixpanel\.com|stats\.mobage\.com|dena-analytics\.com)/i;

    const isBlocked = url => {
      if (!url) return false;
      try { return BLOCK_RE.test(new URL(url).hostname); } catch (_) { return BLOCK_RE.test(url); }
    };

    // fetch のオーバーライド
    const origFetch = window.fetch;
    window.fetch = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url);
      if (isBlocked(url)) {
        return Promise.resolve(new Response('', { status: 204, statusText: 'No Content' }));
      }
      return origFetch.apply(this, arguments);
    };

    // XMLHttpRequest のオーバーライド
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

    // sendBeacon のオーバーライド（アナリティクス用Beacon APIをブロック）
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (isBlocked(url)) return true; // 送信せずに成功を返す
      return origBeacon(url, data);
    };
  })();

  // ============================================================
  // 7. DOM 不要要素の除去
  //    mbgaサイドバー・SNSシェアボタン・フッター等を非表示にする。
  //    MutationObserverで動的追加要素も追跡して除去。
  // ============================================================
  (function cleanupDOM() {
    const REMOVE_SELECTORS = [
      '#sidearea',                    // mbga 左サイドバー
      '.sidearea',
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
      'iframe[src*="googleadservices"]',
    ];

    function removeAll() {
      REMOVE_SELECTORS.forEach(sel => {
        try {
          document.querySelectorAll(sel).forEach(el => {
            el.style.setProperty('display', 'none', 'important');
          });
        } catch (_) {}
      });
    }

    if (document.body) {
      removeAll();
      new MutationObserver(removeAll).observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener('DOMContentLoaded', () => {
        removeAll();
        new MutationObserver(removeAll).observe(document.body, { childList: true, subtree: true });
      });
    }
  })();

  // ============================================================
  // 8. 画像デコード最適化
  //    createElement('img')で作成される画像要素に非同期デコードを
  //    設定し、メインスレッドのブロッキングを防ぐ。
  // ============================================================
  (function patchImageDecode() {
    const origCreate = document.createElement.bind(document);
    document.createElement = function (tag) {
      const el = origCreate(tag);
      if (typeof tag === 'string' && tag.toLowerCase() === 'img') {
        el.decoding = 'async';
      }
      return el;
    };
  })();

  // ============================================================
  // 9. GBF CDN への preconnect ヒント挿入
  //    ゲームアセット配信CDNへの接続を事前確立し、
  //    最初のリソース取得レイテンシを削減する。
  // ============================================================
  (function addPreconnect() {
    const CDN_ORIGINS = [
      'https://prd-game-a-granbluefantasy.akamaized.net',
      'https://prd-game-a1-granbluefantasy.akamaized.net',
      'https://prd-game-a2-granbluefantasy.akamaized.net',
      'https://prd-game-a3-granbluefantasy.akamaized.net',
      'https://game.granbluefantasy.jp'
    ];

    function insertHints() {
      const head = document.head;
      if (!head) return;
      CDN_ORIGINS.forEach(href => {
        const link = document.createElement('link');
        link.rel = 'preconnect';
        link.href = href;
        link.crossOrigin = 'anonymous';
        head.appendChild(link);
      });
    }

    if (document.head) {
      insertHints();
    } else {
      document.addEventListener('DOMContentLoaded', insertHints, { once: true });
    }
  })();

  // ============================================================
  // 10. Audio Context サスペンド防止
  //     ページが非アクティブになった際にブラウザがAudioContextを
  //     自動サスペンドしようとするのを防ぐ。
  // ============================================================
  (function keepAudioAlive() {
    const OrigAudioContext = window.AudioContext || window.webkitAudioContext;
    if (!OrigAudioContext) return;

    const OrigProto = OrigAudioContext.prototype;
    const origSuspend = OrigProto.suspend;

    // GBF由来ではないsuspend呼び出し（ブラウザ自動サスペンド）を阻止
    // ※ GBF内部からの明示的なsuspend()は通す
    OrigProto.suspend = function () {
      // スタックトレースを確認してブラウザ自動呼出しを識別
      const stack = new Error().stack || '';
      if (stack.includes('chrome-extension') || stack.includes('native')) {
        return Promise.resolve();
      }
      return origSuspend.call(this);
    };
  })();

})();

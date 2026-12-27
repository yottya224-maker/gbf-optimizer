/**
 * GBF Optimizer - Background Service Worker
 * 拡張機能の常駐処理（Manifest V3 Service Worker）
 * Chromium 102+ (SRWare Iron 105 対応) で content.js を MAIN world に登録する。
 */

const MAIN_SCRIPT_ID = 'gbf-opt-main';
const MAIN_SCRIPT_DEF = {
  id: MAIN_SCRIPT_ID,
  matches: [
    '*://game.granbluefantasy.jp/*',
    '*://gbf.game.mbga.jp/*'
  ],
  js: ['content.js'],
  runAt: 'document_start',
  allFrames: false,
  persistAcrossSessions: true,
  world: 'MAIN'
};

async function registerMainWorldScript() {
  try {
    if (!chrome.scripting || typeof chrome.scripting.registerContentScripts !== 'function') {
      return;
    }
    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [MAIN_SCRIPT_ID] });
    if (existing && existing.length > 0) {
      await chrome.scripting.updateContentScripts([MAIN_SCRIPT_DEF]);
    } else {
      await chrome.scripting.registerContentScripts([MAIN_SCRIPT_DEF]);
    }
  } catch (_) {
    // 登録に失敗しても manifest の injector.js がフォールバックとして注入する
  }
}

// インストール・更新・起動時に MAIN world スクリプトを登録
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim().then(() => registerMainWorldScript()));
});

chrome.runtime.onInstalled.addListener(() => {
  registerMainWorldScript();
});

chrome.runtime.onStartup.addListener(() => {
  registerMainWorldScript();
});

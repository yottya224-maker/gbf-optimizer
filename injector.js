/**
 * GBF Optimizer - ISOLATED World Fallback Injector & Settings Bridge (v1.3.0)
 * 1. background.js の MAIN world 登録が間に合わなかった場合に content.js を注入する
 * 2. chrome.storage.sync の設定を localStorage + CustomEvent 経由で MAIN world へ同期する
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'gbfOptSettings';
  const LOCAL_KEY = '__gbf_opt_settings';

  function pushSettingsToPage(settings) {
    if (!settings || typeof settings !== 'object') return;
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(settings));
    } catch (_) {}
    try {
      window.dispatchEvent(new CustomEvent('gbf-opt-settings-updated', { detail: settings }));
    } catch (_) {}
  }

  function syncSettingsFromStorage() {
    try {
      if (!chrome.storage || !chrome.storage.sync) return;
      chrome.storage.sync.get(STORAGE_KEY, (data) => {
        if (chrome.runtime.lastError) return;
        if (data && data[STORAGE_KEY]) {
          pushSettingsToPage(data[STORAGE_KEY]);
        }
      });
    } catch (_) {}
  }

  syncSettingsFromStorage();

  try {
    if (chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'sync' && changes[STORAGE_KEY] && changes[STORAGE_KEY].newValue) {
          pushSettingsToPage(changes[STORAGE_KEY].newValue);
        }
      });
    }
  } catch (_) {}

  const injectIfNeeded = () => {
    const root = document.documentElement;
    if (!root || root.dataset.gbfOpt === '1') return;
    const s = document.createElement('script');
    s.src = chrome.runtime.getURL('content.js');
    s.onload = () => s.remove();
    s.onerror = () => s.remove();
    (document.head || root).appendChild(s);
  };
  if (document.documentElement && document.documentElement.dataset.gbfOpt === '1') return;
  queueMicrotask(injectIfNeeded);
})();

(function () {
  'use strict';

  const STORAGE_KEY = 'gbfOptSettings';

  const FEATURES = [
    { key: 'cleanupDOM', label: '左サイドバー・不要要素除去', live: true },
    { key: 'hideScrollbar', label: 'スクロールバー非表示', live: true },
    { key: 'visibilitySpoof', label: '裏動作（Visibility偽装・blur遮断）', live: false },
    { key: 'workerRAF', label: 'Worker rAF（裏60fps維持）', live: false },
    { key: 'workerTimers', label: 'Worker タイマー精度維持', live: false },
    { key: 'webglOpt', label: 'WebGL 高性能モード', live: false },
    { key: 'blockTrackers', label: 'JS層トラッカーブロック', live: false },
    { key: 'imageDecode', label: '画像非同期デコード', live: false },
    { key: 'preconnect', label: 'CDN preconnect / dns-prefetch', live: false },
    { key: 'keepAudioAlive', label: 'AudioContext サスペンド防止', live: false }
  ];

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

  let currentSettings = Object.assign({}, DEFAULT_SETTINGS);
  let statusTimer = null;

  const toggleList = document.getElementById('toggle-list');
  const activeCount = document.getElementById('active-count');
  const customSelectors = document.getElementById('custom-selectors');
  const saveBtn = document.getElementById('save-btn');
  const resetBtn = document.getElementById('reset-btn');
  const statusEl = document.getElementById('status');

  function showStatus(msg, isError) {
    if (statusTimer) clearTimeout(statusTimer);
    statusEl.textContent = msg;
    statusEl.style.color = isError ? '#f87171' : '#34d399';
    statusTimer = setTimeout(() => {
      statusTimer = null;
      statusEl.textContent = '';
    }, 2200);
  }

  function updateCount() {
    const enabled = FEATURES.filter((f) => Boolean(currentSettings[f.key])).length;
    activeCount.textContent = `${enabled} / ${FEATURES.length}`;
  }

  function saveSettings(msg) {
    chrome.storage.sync.set({ [STORAGE_KEY]: currentSettings }, () => {
      if (chrome.runtime.lastError) {
        showStatus('保存に失敗しました: ' + chrome.runtime.lastError.message, true);
        return;
      }
      updateCount();
      if (msg) showStatus(msg, false);
    });
  }

  function renderToggles() {
    const frag = document.createDocumentFragment();

    FEATURES.forEach((feat) => {
      const row = document.createElement('label');
      row.className = 'toggle-row';

      const info = document.createElement('div');
      info.className = 'toggle-info';

      const text = document.createElement('span');
      text.className = 'toggle-label';
      text.textContent = feat.label;
      info.appendChild(text);

      if (feat.live) {
        const tag = document.createElement('span');
        tag.className = 'live-tag';
        tag.textContent = '即時';
        info.appendChild(tag);
      }

      const sw = document.createElement('span');
      sw.className = 'switch';

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = Boolean(currentSettings[feat.key]);
      input.addEventListener('change', () => {
        currentSettings[feat.key] = input.checked;
        saveSettings(feat.live ? '反映しました' : '保存しました（ページ再読み込みで反映）');
      });

      const slider = document.createElement('span');
      slider.className = 'slider';

      sw.appendChild(input);
      sw.appendChild(slider);
      row.appendChild(info);
      row.appendChild(sw);
      frag.appendChild(row);
    });

    toggleList.replaceChildren(frag);
    customSelectors.value = currentSettings.customSelectors || '';
    updateCount();
  }

  saveBtn.addEventListener('click', () => {
    currentSettings.customSelectors = customSelectors.value;
    saveSettings('カスタムセレクタを保存しました');
  });

  resetBtn.addEventListener('click', () => {
    currentSettings = Object.assign({}, DEFAULT_SETTINGS);
    renderToggles();
    saveSettings('初期値に戻しました');
  });

  chrome.storage.sync.get(STORAGE_KEY, (data) => {
    if (!chrome.runtime.lastError && data && data[STORAGE_KEY]) {
      currentSettings = Object.assign({}, DEFAULT_SETTINGS, data[STORAGE_KEY]);
    }
    renderToggles();
  });
})();

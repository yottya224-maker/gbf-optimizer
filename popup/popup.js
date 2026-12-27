(function () {
  'use strict';

  const STORAGE_KEY = 'gbfOptSettings';
  const RULESET_ID = 'block_trackers';

  const FEATURES = [
    { key: 'hideLeftSidebar', label: '左サイドバー除去', live: true },
    { key: 'hideScrollbar', label: 'スクロールバー非表示', live: true },
    { key: 'blockTrackers', label: 'トラッカーブロック (DNR)', live: true }
  ];

  const DEFAULT_UI_SETTINGS = {
    hideLeftSidebar: true,
    hideScrollbar: true,
    customSelectors: ''
  };

  let uiSettings = Object.assign({}, DEFAULT_UI_SETTINGS);
  let blockTrackersEnabled = true;
  let statusTimer = null;
  const selectorTester = document.createDocumentFragment();
  let validationSheet = null;
  try {
    if (typeof CSSStyleSheet === 'function') {
      validationSheet = new CSSStyleSheet();
    }
  } catch (_) {}

  const toggleList = document.getElementById('toggle-list');
  const activeCount = document.getElementById('active-count');
  const customSelectors = document.getElementById('custom-selectors');
  const saveBtn = document.getElementById('save-btn');
  const resetBtn = document.getElementById('reset-btn');
  const statusEl = document.getElementById('status');

  function normalizeUiSettings(raw) {
    if (!raw || typeof raw !== 'object') {
      return Object.assign({}, DEFAULT_UI_SETTINGS);
    }
    const hideLeftSidebar = typeof raw.hideLeftSidebar === 'boolean'
      ? raw.hideLeftSidebar
      : (typeof raw.cleanupDOM === 'boolean' ? raw.cleanupDOM : DEFAULT_UI_SETTINGS.hideLeftSidebar);
    const hideScrollbar = typeof raw.hideScrollbar === 'boolean'
      ? raw.hideScrollbar
      : DEFAULT_UI_SETTINGS.hideScrollbar;
    const customSelectorsValue = typeof raw.customSelectors === 'string'
      ? raw.customSelectors
      : DEFAULT_UI_SETTINGS.customSelectors;

    return { hideLeftSidebar, hideScrollbar, customSelectors: customSelectorsValue };
  }

  function showStatus(msg, tone) {
    if (statusTimer) clearTimeout(statusTimer);
    statusEl.textContent = msg;
    if (tone === 'error') {
      statusEl.style.color = '#f87171';
    } else if (tone === 'warn') {
      statusEl.style.color = '#fbbf24';
    } else {
      statusEl.style.color = '#34d399';
    }
    statusTimer = setTimeout(() => {
      statusTimer = null;
      statusEl.textContent = '';
    }, tone === 'warn' || tone === 'error' ? 4000 : 2200);
  }

  function getFeatureState(key) {
    return key === 'blockTrackers' ? blockTrackersEnabled : Boolean(uiSettings[key]);
  }

  function updateCount() {
    const enabled = FEATURES.filter((f) => getFeatureState(f.key)).length;
    activeCount.textContent = `${enabled} / ${FEATURES.length}`;
  }

  function saveUiSettings(msg, tone) {
    chrome.storage.local.set({ [STORAGE_KEY]: uiSettings }, () => {
      if (chrome.runtime.lastError) {
        showStatus('保存に失敗しました: ' + chrome.runtime.lastError.message, 'error');
        return;
      }
      updateCount();
      if (msg) showStatus(msg, tone || 'ok');
    });
  }

  async function setDnrEnabled(enabled) {
    if (!chrome.declarativeNetRequest || typeof chrome.declarativeNetRequest.updateEnabledRulesets !== 'function') {
      throw new Error('declarativeNetRequest API が利用できません');
    }
    if (enabled) {
      await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRulesetIds: [RULESET_ID] });
    } else {
      await chrome.declarativeNetRequest.updateEnabledRulesets({ disableRulesetIds: [RULESET_ID] });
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

  function findInvalidSelectorLines(rawText) {
    if (typeof rawText !== 'string') return [];
    const lines = rawText.split(/\r?\n/);
    const invalid = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      if (line.startsWith('//')) continue;
      if (line.startsWith('/*') && line.endsWith('*/')) continue;
      if (!isValidSelector(line)) {
        invalid.push(i + 1);
      }
    }
    return invalid;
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
      input.checked = getFeatureState(feat.key);
      input.addEventListener('change', async () => {
        if (feat.key === 'blockTrackers') {
          const next = input.checked;
          try {
            await setDnrEnabled(next);
            blockTrackersEnabled = next;
            updateCount();
            showStatus(next ? 'DNR ブロックを有効化しました' : 'DNR ブロックを無効化しました', 'ok');
          } catch (err) {
            input.checked = blockTrackersEnabled;
            showStatus('DNR 切替に失敗しました: ' + err.message, 'error');
          }
          return;
        }
        uiSettings[feat.key] = input.checked;
        saveUiSettings('反映しました', 'ok');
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
    customSelectors.value = uiSettings.customSelectors || '';
    updateCount();
  }

  saveBtn.addEventListener('click', () => {
    const raw = customSelectors.value;
    const invalidLines = findInvalidSelectorLines(raw);
    uiSettings.customSelectors = raw;
    if (invalidLines.length > 0) {
      saveUiSettings(`保存しました（無効なセレクタ行を除外: ${invalidLines.join(', ')}行目）`, 'warn');
    } else {
      saveUiSettings('カスタムセレクタを保存しました', 'ok');
    }
  });

  resetBtn.addEventListener('click', async () => {
    uiSettings = Object.assign({}, DEFAULT_UI_SETTINGS);
    try {
      await setDnrEnabled(true);
      blockTrackersEnabled = true;
    } catch (err) {
      showStatus('DNR 復元に失敗しました: ' + err.message, 'error');
      renderToggles();
      return;
    }
    renderToggles();
    saveUiSettings('初期値に戻しました', 'ok');
  });

  function loadUiSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (data) => {
        if (!chrome.runtime.lastError && data && data[STORAGE_KEY]) {
          resolve(normalizeUiSettings(data[STORAGE_KEY]));
          return;
        }
        if (chrome.storage.sync) {
          chrome.storage.sync.get(STORAGE_KEY, (syncData) => {
            if (!chrome.runtime.lastError && syncData && syncData[STORAGE_KEY]) {
              const migrated = normalizeUiSettings(syncData[STORAGE_KEY]);
              chrome.storage.local.set({ [STORAGE_KEY]: migrated });
              resolve(migrated);
            } else {
              resolve(Object.assign({}, DEFAULT_UI_SETTINGS));
            }
          });
        } else {
          resolve(Object.assign({}, DEFAULT_UI_SETTINGS));
        }
      });
    });
  }

  async function init() {
    const [loadedUi, enabledRulesets] = await Promise.all([
      loadUiSettings(),
      chrome.declarativeNetRequest && typeof chrome.declarativeNetRequest.getEnabledRulesets === 'function'
        ? chrome.declarativeNetRequest.getEnabledRulesets().catch(() => [RULESET_ID])
        : Promise.resolve([RULESET_ID])
    ]);
    uiSettings = loadedUi;
    blockTrackersEnabled = Array.isArray(enabledRulesets) && enabledRulesets.includes(RULESET_ID);
    renderToggles();
  }

  init();
})();

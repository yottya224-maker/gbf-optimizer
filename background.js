/**
 * GBF Optimizer - Background Service Worker
 * 拡張機能の常駐処理（Manifest V3 Service Worker）
 */

// インストール時にキャッシュ等の初期化
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

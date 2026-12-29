'use strict';
// 離線功能：有網路時抓最新版並存一份，沒網路或收訊太差時改用存好的版本
const PREFIX = 'photo-stamp-';
const CACHE = PREFIX + 'v1';
const PAGE = new URL('./', self.location).href;
const FILES = ['./', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const WAIT = 4000; // 等待網路的時間上限（毫秒）

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const key of await caches.keys())
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(PAGE)) return;
  const path = url.origin + url.pathname;
  const isPage = path === PAGE || path === PAGE + 'index.html';
  const key = isPage ? PAGE : path;
  if (!isPage && !FILES.some(f => new URL(f, PAGE).href === path)) return;

  const fresh = (async () => {
    const res = await fetch(key, { cache: 'no-cache' });
    // 公共 Wi-Fi 的登入頁等轉址內容不可存成 App
    if (!res.ok || res.redirected) throw new Error('unusable response');
    await (await caches.open(CACHE)).put(key, res.clone());
    return res;
  })();
  e.waitUntil(fresh.catch(() => {}));

  e.respondWith((async () => {
    const saved = await (await caches.open(CACHE)).match(key);
    if (!saved) return fresh.catch(() => fetch(e.request));
    const timeout = new Promise(r => setTimeout(r, WAIT, saved));
    return Promise.race([fresh.catch(() => saved), timeout]);
  })());
});

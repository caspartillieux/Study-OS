/**
 * sw.js — the service worker: keeps a copy of Study Hub on the iPad so it
 * opens and works without a connection. (Your data is already on the iPad,
 * in IndexedDB; this saves the app itself.)
 *
 *  - Installing saves this version's files. The list and the version below
 *    are written by tools/set-version.py; run it after every change.
 *  - The page (index.html) comes from the network first, so updates show up
 *    straight away. With no connection (or after 4 seconds of waiting) the
 *    saved copy is used.
 *  - Files with ?v=… never change, so the saved copy is used.
 *  - vendor/ files (the text reader, the Claude SDK) are saved the first
 *    time they're used. If you ever replace one, rename VENDOR_CACHE.
 *  - Other sites (Claude, College Board, ...) are never touched.
 */

// BEGIN GENERATED (tools/set-version.py)
const VERSION = '202612131724';
const PRECACHE = [
  "index.html",
  "css/app.css?v=202612131724",
  "js/analysis.js?v=202612131724",
  "js/app.js?v=202612131724",
  "js/charts.js?v=202612131724",
  "js/claudePrompt.js?v=202612131724",
  "js/config.js?v=202612131724",
  "js/db.js?v=202612131724",
  "js/importexport.js?v=202612131724",
  "js/model.js?v=202612131724",
  "js/photos.js?v=202612131724",
  "js/redo.js?v=202612131724",
  "js/store.js?v=202612131724",
  "js/ui.js?v=202612131724",
  "js/views/chat.js?v=202612131724",
  "js/views/dashboard.js?v=202612131724",
  "js/views/forms.js?v=202612131724",
  "js/views/log.js?v=202612131724",
  "js/views/photostrip.js?v=202612131724",
  "js/views/report.js?v=202612131724",
  "js/views/satmistakes.js?v=202612131724",
  "js/views/satredo.js?v=202612131724",
  "js/views/satwords.js?v=202612131724",
  "js/views/settings.js?v=202612131724",
  "js/views/today.js?v=202612131724",
  "js/views/weakspots.js?v=202612131724",
  "js/week.js?v=202612131724",
  "manifest.webmanifest",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];
// END GENERATED

const APP_CACHE = `studyhub-${VERSION}`;
const VENDOR_CACHE = 'studyhub-vendor-1';
const PAGE_TIMEOUT = 4000;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    // 'reload' skips Safari's HTTP cache, so every file is this version's.
    await cache.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('studyhub-') && key !== APP_CACHE && key !== VENDOR_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const base = new URL(self.registration.scope).pathname; // "/Study-OS/" on GitHub Pages
  if (url.origin !== self.location.origin || !url.pathname.startsWith(base)) return;

  if (req.mode === 'navigate') {
    if (url.pathname === base || url.pathname === base + 'index.html') event.respondWith(page(req));
    return;
  }
  if (url.pathname.startsWith(base + 'vendor/')) return event.respondWith(cacheFirst(req, VENDOR_CACHE));
  if (url.searchParams.has('v')) return event.respondWith(cacheFirst(req, APP_CACHE));
  event.respondWith(networkFirst(req));
});

/** index.html: network first (fresh), saved copy when offline or slow. */
async function page(req) {
  const cache = await caches.open(APP_CACHE);
  const network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(async res => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // A redirected response can't answer a page load in Safari: copy it.
    const clean = res.redirected ? new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers }) : res;
    await cache.put('index.html', clean.clone());
    return clean;
  });
  const saved = await cache.match('index.html');
  if (!saved) return network.catch(() => fetch(req));
  network.catch(() => { /* offline: the saved copy answers */ });
  try {
    return await Promise.race([network, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), PAGE_TIMEOUT))]);
  } catch {
    return saved;
  }
}

async function cacheFirst(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.status === 200 && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(APP_CACHE);
  try {
    const res = await fetch(req);
    if (res.status === 200 && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

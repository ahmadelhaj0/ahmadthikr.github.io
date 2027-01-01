// Service Worker — تشغيل بدون نت + استقبال الإشعارات
const CACHE = 'thikr-v12-sequential-plots';
const asset = path => new URL(path, self.registration.scope).href;
// Only a complete usable shell may replace the previous version. Missing optional
// icons/manifest/Capacitor must never reject the whole offline installation.
const CORE = ['garden-world.js', 'daily.js', 'quran/pages.json', 'fonts/hafs.18.woff2', 'index.html', 'style.css', 'garden.css', 'app.js', 'adhkar.js', 'quran.js', 'garden.js', 'quran/quran.json', 'fonts/amiri-quran-arabic-400-normal.woff2', 'config.js', 'vendor/adhan.js', 'vendor/supabase.js'].map(asset);
const OPTIONAL = ["quran/reciters.json","quran/timing-abdulbasit.json","quran/timing-alafasy.json","quran/timing-ayyoub.json","quran/timing-husary.json","quran/timing-islamsobhi.json","quran/timing-minshawi.json","quran/timing-shatri.json", 'vendor/capacitor.js', 'icons/badge-96.png', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'].map(asset);
const STATIC = new Set([...CORE, ...OPTIONAL]);
const unavailable = () => new Response('This file is not available offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

async function saveAsset(cache, url, timeoutMs = 20000) {
  const abort = new AbortController(), timeout = setTimeout(() => abort.abort(), timeoutMs);
  try {
  const response = await fetch(url, { cache: 'reload', signal: abort.signal });
  // Static hosts sometimes return an HTML fallback with 200 for a missing JS/JSON.
  if (!response.ok || (!url.endsWith('.html') && /text\/html/i.test(response.headers.get('content-type') || ''))) throw new Error('Cannot cache ' + url);
  await cache.put(url, response);
  } finally { clearTimeout(timeout); }
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Wait for every write before cleanup so a late write cannot leave a partial cache.
    const results = await Promise.allSettled(CORE.map(url => saveAsset(cache, url)));
    if (results.some(r => r.status === 'rejected')) { await caches.delete(CACHE); throw new Error('Offline shell incomplete'); }
    await Promise.allSettled(OPTIONAL.map(url => saveAsset(cache, url, 3000)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter(k => /^thikr-v/.test(k) && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', e => {
  if (e.data?.type !== 'OFFLINE_STATUS' || !e.ports?.[0]) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const ready = (await Promise.all(CORE.map(url => cache.match(url)))).every(Boolean);
    e.ports[0].postMessage({ type: 'OFFLINE_STATUS', version: CACHE, ready });
  })());
});

async function cachedAsset(key, request, store = true) {
  const cache = await caches.open(CACHE), hit = await cache.match(key);
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if ((response.ok || response.type === 'opaque') && store) {
      // A 404/500 or HTML fallback must not replace a previously usable asset.
      if (!String(key).endsWith('.html') && /text\/html/i.test(response.headers.get('content-type') || '')) return unavailable();
      try { await cache.put(key, response.clone()); } catch {}
    }
    return response;
  } catch { return unavailable(); }
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(cachedAsset(e.request.url, e.request)); return;
  }
  if (url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  // Cache-first gives an immediate cold launch even on a connected Wi-Fi network
  // with no internet. New releases are installed via the versioned worker itself.
  if (e.request.mode === 'navigate') { e.respondWith(cachedAsset(asset('index.html'), asset('index.html'))); return; }
  url.search = ''; url.hash = '';
  if (STATIC.has(url.href)) { e.respondWith(cachedAsset(url.href, e.request)); return; }
  // Dynamic requests stay on the network. Never return index.html for JS/JSON/API.
});

// منسجّل كل إشعار بيوصل، لتتأكّد من الإعدادات إنّو عم يوصل
async function logInbox(d) {
  try {
    const c = await caches.open('thikr-inbox');
    const old = await c.match('inbox'); const list = old ? await old.json() : [];
    list.unshift({ title: d.title || 'ذِكر', body: d.body || '', at: Date.now() });
    await c.put('inbox', new Response(JSON.stringify(list.slice(0, 30)), { headers: { 'Content-Type': 'application/json' } }));
    (await clients.matchAll({ type: 'window' })).forEach(w => w.postMessage('inbox'));
  } catch {}
}

self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: 'ذِكر', body: e.data?.text() }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'ذِكر', {
      body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', tag: d.tag, renotify: !!d.tag,
      data: { url: new URL(d.url || './', self.registration.scope).href }, dir: 'rtl', lang: 'ar', vibrate: [80, 40, 80],
    }),
    logInbox(d),
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data?.url || self.registration.scope;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if ('focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return clients.openWindow(url);
  }));
});

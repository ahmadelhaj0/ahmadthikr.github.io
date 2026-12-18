// Service Worker — تشغيل بدون نت + استقبال الإشعارات
const CACHE = 'thikr-v12';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'adhkar.js', 'quran.js', 'daily.js', 'fonts/amiri-quran-arabic-400-normal.woff2', 'fonts/hafs.18.woff2', 'quran/quran.json', 'quran/pages.json', 'config.js', 'vendor/adhan.js', 'vendor/supabase.js', 'vendor/capacitor.js', 'icons/badge-96.png', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'thikr-inbox').map(k => caches.delete(k))))); self.clients.claim(); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // الخطوط: منحفظها مرّة وبتضل شغّالة بلا نت
  if (url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com') {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })));
    return;
  }
  if (url.origin !== location.origin) return; // طلبات Supabase ما منلمسها
  // الشبكة أولًا، وإذا ما في نت منرجع للنسخة المحفوظة
  // no-cache: دايماً منسأل السيرفر إذا في نسخة جديدة (بلاها التحديث بيتأخّر لـ ١٠ دقايق)
  const req = e.request.mode === 'navigate' ? e.request.url : e.request;
  e.respondWith(fetch(req, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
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

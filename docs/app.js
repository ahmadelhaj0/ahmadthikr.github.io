// تطبيق ذِكر — الواجهة
const $ = s => document.querySelector(s);
const app = $('#app');
const CFG = window.THIKR_CONFIG || {};
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
const S = { token: null, uid: null, email: '', user: null, stats: null, vapid: CFG.VAPID_PUBLIC_KEY, times: null, timer: null };
const PR = [['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
const METHODS = { MuslimWorldLeague: 'رابطة العالم الإسلامي', Egyptian: 'الهيئة المصرية', UmmAlQura: 'أم القرى (مكة)', Karachi: 'كراتشي', Dubai: 'دبي', Qatar: 'قطر', Kuwait: 'الكويت', Turkey: 'تركيا (ديانت)', Tehran: 'طهران', Singapore: 'سنغافورة', NorthAmerica: 'أمريكا الشمالية (ISNA)', MoonsightingCommittee: 'لجنة رؤية الهلال' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2600); }
class Offline extends Error { constructor() { super('ما في نت — جرّب بعدين 📶'); this.offline = true; } }
// طبقة صغيرة بتربط التطبيق بـ Supabase
const isNetErr = e => !navigator.onLine || /fetch|network|load failed/i.test(String(e?.message || e));
function fail(error) {
  if (isNetErr(error)) throw new Offline();
  if (error?.code === 'PGRST301' || /jwt/i.test(error?.message || '')) { logout(); throw new Error('انتهت الجلسة، فوت من جديد'); }
  throw new Error(error?.message || 'صار في مشكلة');
}
async function rpc(fn, args) {
  let r; try { r = await sb.rpc(fn, args); } catch (e) { fail(e); }
  if (r.error) fail(r.error);
  return r.data;
}
async function invoke(body) {
  let r; try { r = await sb.functions.invoke('nudge', { body }); } catch (e) { fail(e); }
  if (r.error) {
    let msg = ''; try { msg = (await r.error.context.json()).error; } catch {}
    if (!msg && isNetErr(r.error)) throw new Offline();
    throw new Error(msg || 'صار في مشكلة');
  }
  return r.data;
}
const flat = p => ({ ...p, ...p.stats });
async function api(path, opts = {}) {
  const m = opts.method || 'GET', b = opts.body || {};
  let x;
  if (path === '/me' && m === 'GET') { const r = await rpc('me'); return { user: r.user, stats: r.stats, vapidPublicKey: CFG.VAPID_PUBLIC_KEY }; }
  if (path === '/me' && m === 'PUT') {
    const allowed = ['name', 'lat', 'lng', 'city', 'tz', 'method', 'madhab', 'notify_prayers', 'notify_adhkar'];
    const upd = Object.fromEntries(Object.entries(b).filter(([k, v]) => allowed.includes(k) && v !== undefined));
    if ('lat' in upd) { upd.lat = Number(upd.lat); upd.lng = Number(upd.lng); if (isNaN(upd.lat) || isNaN(upd.lng) || Math.abs(upd.lat) > 90 || Math.abs(upd.lng) > 180) throw new Error('موقع غير صحيح'); }
    let r; try { r = await sb.from('profiles').update(upd).eq('id', S.uid).select('id,name,invite_code,lat,lng,city,tz,method,madhab,notify_prayers,notify_adhkar').single(); } catch (e) { fail(e); }
    if (r.error) fail(r.error);
    return { user: r.data };
  }
  if (path === '/complete') return { stats: await rpc('complete', { kind: b.kind, d: b.day || null }) };
  if (path === '/dashboard') return { people: (await rpc('dashboard')).map(flat) };
  if (path === '/friends' && m === 'POST') {
    const friend = await rpc('add_friend', { code: String(b.code || '') });
    invoke({ action: 'friend-added', friend_id: friend.id }).catch(() => {});
    return { friend };
  }
  if ((x = path.match(/^\/friends\/([\w-]+)\/nudge$/))) return invoke({ action: 'nudge', friend_id: x[1], text: b.text });
  if ((x = path.match(/^\/friends\/([\w-]+)$/)) && m === 'DELETE') { await rpc('remove_friend', { fid: x[1] }); return { ok: true }; }
  if (path === '/push/subscribe') { await rpc('save_subscription', { sub: b.subscription }); return { ok: true }; }
  if (path === '/push/test') return invoke({ action: 'test' });
  throw new Error('مسار مش معروف: ' + path);
}
const AUTH_AR = [
  [/invalid login credentials/i, 'الإيميل أو كلمة السر غلط'],
  [/already registered|already exists/i, 'هالإيميل مسجّل من قبل — جرّب «تسجيل دخول»'],
  [/password should be at least|weak password/i, 'كلمة السر لازم تكون ٦ أحرف عالأقل'],
  [/invalid.*email|email.*invalid|unable to validate email/i, 'الإيميل مش صحيح'],
  [/email not confirmed/i, 'لازم تأكّد الإيميل (أو طفّي Confirm email بإعدادات Supabase)'],
  [/rate limit|too many/i, 'محاولات كتير، جرّب بعد شوي'],
];
const authMsg = e => (AUTH_AR.find(([re]) => re.test(e?.message || '')) || [, isNetErr(e) ? 'ما في نت 📶' : (e?.message || 'صار في مشكلة')])[1];
const fmt = d => new Date(d).toLocaleTimeString('ar-LB', { hour: 'numeric', minute: '2-digit', timeZone: S.user?.tz || undefined });
function localDay() { return new Intl.DateTimeFormat('en-CA', { timeZone: S.user?.tz || undefined }).format(new Date()); }

// ============ المواقيت (محسوبة عالجهاز — بتشتغل بلا نت) ============
function localPrayerTimes(dateOffsetDays = 0) {
  const u = S.user; if (u.lat == null || !window.adhan) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: u.tz || undefined }).format(new Date(Date.now() + dateOffsetDays * 86400e3)).split('-').map(Number);
  const params = (adhan.CalculationMethod[u.method] || adhan.CalculationMethod.MuslimWorldLeague)();
  params.madhab = u.madhab === 'Hanafi' ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  const pt = new adhan.PrayerTimes(new adhan.Coordinates(u.lat, u.lng), new Date(parts[0], parts[1] - 1, parts[2]), params);
  return { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
}

// ============ حفظ محلي + مزامنة لمّا يرجع النت ============
function cacheMe() { try { localStorage.setItem('cache:me', JSON.stringify({ user: S.user, stats: S.stats, vapid: S.vapid })); } catch {} }
function queue() { return JSON.parse(localStorage.getItem('queue') || '[]'); }
async function flushQueue() {
  const q = queue(); if (!q.length || !S.token) return;
  const left = [];
  for (const item of q) { try { const r = await api('/complete', { method: 'POST', body: item }); S.stats = r.stats; } catch (e) { if (e.offline) left.push(item); } }
  localStorage.setItem('queue', JSON.stringify(left)); cacheMe();
}
addEventListener('online', () => { flushQueue().then(() => { if (S.user) route(); }); toast('رجع النت ✓'); });
addEventListener('offline', () => toast('ما في نت — الأذكار والمواقيت بعدها شغّالة 📿'));

// ============ الدخول ============
function renderAuth(mode = 'login') {
  window.__booted = true;
  $('#nav').classList.add('hidden');
  const invite = new URLSearchParams(location.search).get('invite') || localStorage.getItem('invite') || '';
  if (invite) localStorage.setItem('invite', invite);
  app.innerHTML = `
  <div class="auth"><div class="wrap" style="width:100%">
    <div class="logo"><div class="mk">ذِكر</div><p>أذكار الصباح والمساء · مواقيت الصلاة · تذكير الأصحاب</p></div>
    <div class="card">
      ${invite ? `<div class="banner" style="background:#e7f4ec;border-color:#bfe0cc">🤝 انعزمت من صاحبك! سجّل حساب وبتنضاف لمجموعتو تلقائيًا.</div>` : ''}
      <div class="tabs"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">تسجيل دخول</button><button data-m="register" class="${mode === 'register' ? 'on' : ''}">حساب جديد</button></div>
      <form id="af">
        ${mode === 'register' ? `<div class="field"><label>اسمك (بيبيّن لأصحابك)</label><input class="in" name="name" required maxlength="40"></div>` : ''}
        <div class="field"><label>الإيميل</label><input class="in" name="email" type="email" required autocapitalize="none" autocomplete="email" dir="ltr"></div>
        <div class="field"><label>كلمة السر</label><input class="in" name="password" type="password" required autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" dir="ltr"></div>
        <div class="err" id="aerr"></div>
        <button class="btn block">${mode === 'login' ? 'دخول' : 'إنشاء الحساب'}</button>
      </form>
    </div>
  </div></div>`;
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  $('#af').onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      const email = String(f.email).trim().toLowerCase();
      let r;
      if (mode === 'register') {
        if (String(f.password).length < 6) throw new Error('كلمة السر لازم تكون ٦ أحرف عالأقل');
        r = await sb.auth.signUp({ email, password: f.password, options: { data: { name: String(f.name).trim(), tz: Intl.DateTimeFormat().resolvedOptions().timeZone, invite } } });
        if (!r.error && !r.data.session) throw new Error('الحساب انعمل بس لازم تأكيد إيميل — طفّي «Confirm email» بإعدادات Supabase');
      } else r = await sb.auth.signInWithPassword({ email, password: f.password });
      if (r.error) throw r.error;
      localStorage.removeItem('invite');
      history.replaceState(null, '', location.pathname + '#home');
      await boot();
    } catch (err) { $('#aerr').textContent = authMsg(err); btn.disabled = false; }
  };
}
function logout() { S.token = null; ['cache:me', 'queue'].forEach(k => localStorage.removeItem(k)); sb.auth.signOut({ scope: 'local' }).catch(() => {}); renderAuth(); }

// ============ الموقع ============
function detectLocation() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('جهازك ما بيدعم تحديد الموقع'));
    navigator.geolocation.getCurrentPosition(async p => {
      const lat = +p.coords.latitude.toFixed(4), lng = +p.coords.longitude.toFixed(4);
      let city = '';
      try {
        const g = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ar&zoom=10`).then(r => r.json());
        city = g.address?.city || g.address?.town || g.address?.village || g.address?.state || '';
      } catch {}
      const r = await api('/me', { method: 'PUT', body: { lat, lng, city, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } });
      S.user = r.user; nativeSchedule(); res();
    }, () => rej(new Error('ما قدرنا نحدد موقعك — سمحلنا بالموقع أو حطّو يدويًا بالإعدادات')), { enableHighAccuracy: false, timeout: 15000 });
  });
}

// ============ الإشعارات ============
function b64ToU8(b) { const p = '='.repeat((4 - b.length % 4) % 4); const s = atob((b + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map(c => c.charCodeAt(0))); }
function pushSupported() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
async function enablePush() {
  if (NATIVE) return nativeEnable();
  if (!pushSupported()) throw new Error(isIOS ? 'عالآيفون لازم تضيف التطبيق عالشاشة الرئيسية أوّل' : 'المتصفح ما بيدعم الإشعارات');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('لازم تسمح بالإشعارات من إعدادات الجهاز');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToU8(S.vapid) });
  await api('/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
}
async function pushOn() {
  if (NATIVE) { try { return (await NP.LN.checkPermissions()).display === 'granted'; } catch { return false; } }
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await navigator.serviceWorker.ready; return !!(await reg.pushManager.getSubscription());
}

// وعد ما بيعلق: إذا ما خلص بالوقت منكمّل بلاه
const withTimeout = (p, ms = 4000) => Promise.race([Promise.resolve(p).catch(e => { console.error(e); }), new Promise(r => setTimeout(r, ms))]);

// ============ تطبيق الأندرويد (Capacitor): إشعارات عالتلفون + منبّه ============
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
const NP = NATIVE ? {
  LN: Capacitor.registerPlugin('LocalNotifications'),
  PN: Capacitor.registerPlugin('PushNotifications'),
  App: Capacitor.registerPlugin('App'),
  Share: Capacitor.registerPlugin('Share'),
  Alarm: Capacitor.registerPlugin('PrayerAlarm'),
  Widget: Capacitor.registerPlugin('ThikrWidget'),
} : null;
const SITE_URL = CFG.SITE_URL || (NATIVE ? 'https://ahmadelhaj0.github.io/' : location.origin + location.pathname);
const PRAYERS5 = [['fajr', 'الفجر'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
const MSG = {
  m1: ['صباح النور ☀️ أذكار الصباح جاهزة — خمس دقايق بيحموا نهارك كلّو', 'بلّش نهارك بذكر الله 🌅 أذكار الصباح بتستناك', 'قبل ما تنشغل… اذكر ربّك بيذكرك 🤍 «فاذكروني أذكركم»'],
  m2: ['لليوم ما قريت أذكار الصباح 🌤️ لسّا في وقت، ولا تخلّي الشيطان يربح هالجولة 💪', 'نهارك ناقصو شي صغير… أذكار الصباح! دقايق وبتحسّ بالفرق 🤍', 'يا بطل، أذكار الصباح لسّا ما انقرت 🌿 قوم هلّق قبل ما يروح الوقت'],
  e1: ['مسا الخير 🌇 دخل وقت أذكار المساء، حصّن ليلتك', 'أذكار المساء جاهزة 🌙 خمس دقايق لراحة البال', 'الشمس عم تغيب… ختام نهارك بذكر الله أحلى 🤍'],
  e2: ['لليوم ما قريت أذكار المساء 🌙 لا تنام قبل ما تحصّن حالك', 'ليلتك بتستاهل حماية — أذكار المساء بتاخد دقايق بس 🤍', 'خلّيك ثابت! ما تكسر السلسلة اليوم 🔥 أذكار المساء بتستناك'],
};
const pickMsg = (k, n) => MSG[k][n % MSG[k].length];
function alarmPrefs() { try { return JSON.parse(localStorage.getItem('alarms') || '{}'); } catch { return {}; } }

// بيحسب كل الإشعارات والمنبّهات لـ ٧ أيام جايين (بلا نت، من المواقيت المحسوبة عالتلفون)
function buildNativeSchedule(now = Date.now()) {
  const u = S.user, notes = [], alarms = [];
  if (!u || u.lat == null) return { notes, alarms };
  const ap = alarmPrefs();
  for (let d = 0; d < 7; d++) {
    const t = localPrayerTimes(d); if (!t) break;
    PRAYERS5.forEach(([k, name], i) => {
      const at = +t[k]; if (at <= now) return;
      const title = `🕌 حان وقت صلاة ${name}`, body = k === 'fajr' ? 'الصلاة خير من النوم 🤍' : 'أرحنا بها يا بلال 🤍';
      if (ap[k]) alarms.push({ id: d * 10 + i + 1, at, title, body });
      else if (u.notify_prayers) notes.push({ id: d * 100 + i + 1, title, body, at, url: '#home' });
    });
    if (u.notify_adhkar) {
      const rules = [
        ['morning', 'm1', +t.fajr + 20 * 60e3, '🌅 أذكار الصباح', 10],
        ['morning', 'm2', +t.sunrise + 90 * 60e3, '⏰ لليوم ما قريت أذكار الصباح', 11],
        ['evening', 'e1', +t.asr + 20 * 60e3, '🌇 أذكار المساء', 12],
        ['evening', 'e2', +t.maghrib + 45 * 60e3, '🌙 لليوم ما قريت أذكار المساء', 13],
      ];
      for (const [kind, k, at, title, n] of rules) {
        if (at <= now) continue;
        if (d === 0 && S.stats?.today?.[kind]) continue; // قراها اليوم: ما في داعي نذكّرو
        notes.push({ id: d * 100 + n, title, body: pickMsg(k, d), at, url: `#read-${kind}` });
      }
    }
  }
  return { notes, alarms };
}
// الودجت: منبعتلو المواقيت لـ ٣٠ يوم، والأذكار، وشو انقرا اليوم
async function nativeWidgets() {
  if (!NATIVE || !S.user) return;
  try {
    const days = [];
    if (S.user.lat != null) for (let d = 0; d < 30; d++) {
      const t = localPrayerTimes(d); if (!t) break;
      const key = new Intl.DateTimeFormat('en-CA', { timeZone: S.user.tz || undefined }).format(new Date(Date.now() + d * 86400e3));
      days.push({ d: key, t: ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => +t[k]) });
    }
    const pack = kind => adhkarFor(kind).map(x => ({ t: x.title, x: x.text, c: x.count }));
    const done = { [localDay()]: { morning: !!S.stats?.today?.morning, evening: !!S.stats?.today?.evening } };
    await NP.Widget.update({ days, city: S.user.city || '', adhkar: { morning: pack('morning'), evening: pack('evening') }, done });
  } catch (e) { console.error('widget', e); }
}
// الأذكار يلّي خلصت من الودجت: منبعتها للسيرفر
async function takeWidgetCompletions() {
  if (!NATIVE) return;
  try {
    const { items } = await NP.Widget.takeCompletions();
    if (!items?.length) return;
    localStorage.setItem('queue', JSON.stringify([...queue(), ...items]));
    for (const it of items) if (it.day === localDay() && S.stats?.today) S.stats.today[it.kind] = true;
    await flushQueue();
  } catch (e) { console.error('widget sync', e); }
}
async function nativeSchedule() {
  if (!NATIVE || !S.user) return;
  nativeWidgets();
  try {
    const { notes, alarms } = buildNativeSchedule();
    await NP.Alarm.setAlarms({ alarms });
    if ((await NP.LN.checkPermissions()).display !== 'granted') return;
    const pend = await NP.LN.getPending();
    if (pend.notifications?.length) await NP.LN.cancel({ notifications: pend.notifications.map(n => ({ id: n.id })) });
    if (notes.length) await NP.LN.schedule({ notifications: notes.map(n => ({
      id: n.id, title: n.title, body: n.body, channelId: 'prayers', smallIcon: 'ic_stat_icon', iconColor: '#0f3d2e',
      schedule: { at: new Date(n.at), allowWhileIdle: true }, extra: { url: n.url },
    })) });
  } catch (e) { console.error('schedule', e); }
}
let nativeReady = false;
async function nativeInit() {
  if (!NATIVE || nativeReady) return;
  nativeReady = true;
  const { LN, PN, App } = NP;
  try {
    await withTimeout(LN.createChannel({ id: 'prayers', name: 'الصلاة والأذكار', description: 'مواقيت الصلاة وتذكير الأذكار', importance: 4, visibility: 1, vibration: true }));
    await withTimeout(PN.createChannel({ id: 'nudges', name: 'تذكير الأصحاب', description: 'لما صاحبك يذكّرك', importance: 4, visibility: 1, vibration: true }));
  } catch (e) { console.error(e); }
  // كل listener لحالو: إذا واحد فشل، الباقي بيكمّلوا
  const on = (p, ev, cb) => Promise.resolve().then(() => p.addListener(ev, cb)).catch(e => console.error(ev, e));
  on(LN, 'localNotificationActionPerformed', a => { const u = a.notification?.extra?.url; if (u) location.hash = u; });
  on(PN, 'registration', t => { rpc('save_fcm_token', { fcm: t.value }).catch(() => {}); });
  on(PN, 'registrationError', e => console.error('fcm', e));
  on(PN, 'pushNotificationActionPerformed', a => { const u = a.notification?.data?.url; if (u) location.hash = u.replace(/^\.\/?/, ''); });
  on(App, 'backButton', ({ canGoBack }) => { if (canGoBack && (location.hash || '#home') !== '#home') history.back(); else App.exitApp(); });
  on(App, 'resume', async () => { if (S.user) { await withTimeout(takeWidgetCompletions(), 4000); route(); nativeSchedule(); } });
  try { const p = await withTimeout(PN.checkPermissions(), 3000); if (p?.receive === 'granted') withTimeout(PN.register(), 5000); } catch (e) { console.error(e); }
}
async function nativeEnable() {
  const p = await NP.LN.requestPermissions();
  if (p.display !== 'granted') throw new Error('لازم تسمح بالإشعارات من إعدادات التلفون');
  try { if ((await NP.PN.requestPermissions()).receive === 'granted') await NP.PN.register(); } catch {}
  await nativeSchedule();
}

// ============ الرئيسية ============
async function renderHome() {
  const u = S.user, st = S.stats;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'صباح الخير' : 'مسا الخير';
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="top"><div><h1>${greet}، ${esc(u.name)} 🤍</h1><div class="sub">📍 ${esc(u.city || (u.lat != null ? 'موقعك' : 'ما حدّدت موقعك بعد'))}</div></div>
    <div class="streak" title="أيام متتالية قريت فيها الصباح والمسا">🔥 ${st.streak}</div></div>
    <div class="next" id="next"></div>
  </div></div>
  <div class="wrap pull">
    <div id="banners"></div>
    <div class="card" id="timesCard"></div>
    <div class="adh">
      <a class="m" href="#read-morning"><div class="ic">🌅</div><div><div class="h">أذكار الصباح</div><div class="s ${st.today.morning ? 'done' : 'pend'}">${st.today.morning ? '✓ قريتها اليوم' : 'لسّا ما قريتها'}</div></div></a>
      <a class="e" href="#read-evening"><div class="ic">🌙</div><div><div class="h">أذكار المساء</div><div class="s ${st.today.evening ? 'done' : 'pend'}">${st.today.evening ? '✓ قريتها اليوم' : 'لسّا ما قريتها'}</div></div></a>
    </div>
    <h2 class="sec">هالأسبوع</h2>
    <div class="card">${weekHtml(st.week, true)}<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:14px;color:var(--muted)"><span>أطول سلسلة: <b style="color:var(--ink)">${st.best}</b> يوم</span><span>التزام ٣٠ يوم: <b style="color:var(--ink)">${st.pct30}%</b></span></div></div>
  </div>`;
  await renderBanners();
  if (!navigator.onLine) $('#banners').insertAdjacentHTML('afterbegin', `<div class="banner" style="background:#eef2f7;border-color:#cfd9e6"><b>📶 إنت بلا نت</b>الأذكار والمواقيت شغّالين عادي، ويلّي بتقراه بينحفظ وبيتزامن لمّا يرجع النت.</div>`);
  if (u.lat == null) { $('#timesCard').innerHTML = `<div class="empty">حدّد موقعك لنعرض مواقيت الصلاة 🕌<br><br><button class="btn" id="loc">📍 حدّد موقعي</button></div>`; $('#loc').onclick = async () => { try { await detectLocation(); toast('تم تحديد موقعك ✓'); route(); } catch (e) { toast(e.message); } }; $('#next').innerHTML = ''; return; }
  S.times = { times: localPrayerTimes(0), tomorrowFajr: localPrayerTimes(1).fajr };
  paintTimes();
}
function paintTimes() {
  const t = S.times.times; const now = Date.now();
  let cur = null; for (const [k] of PR) if (+new Date(t[k]) <= now) cur = k;
  $('#timesCard').innerHTML = `<div class="times">${PR.map(([k, n]) => `<div class="${k === cur ? 'cur' : ''}"><div class="n">${n}</div><div class="t">${fmt(t[k])}</div></div>`).join('')}</div>`;
  clearInterval(S.timer);
  const tickNext = () => {
    if (!$('#next')) return clearInterval(S.timer);
    const n = Date.now();
    let nx = PR.filter(([k]) => k !== 'sunrise').find(([k]) => +new Date(t[k]) > n);
    let at = nx ? +new Date(t[nx[0]]) : +new Date(S.times.tomorrowFajr); if (!nx) nx = ['fajr', 'الفجر'];
    const d = Math.max(0, at - n), h = Math.floor(d / 36e5), m = Math.floor(d % 36e5 / 6e4), s = Math.floor(d % 6e4 / 1e3);
    $('#next').innerHTML = `<div class="lbl">الصلاة الجاية</div><div class="name">${nx[1]} — <bdi>${fmt(at)}</bdi></div><div class="count">${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}</div>`;
  };
  tickNext(); S.timer = setInterval(tickNext, 1000);
}
async function renderBanners() {
  const box = $('#banners'); let h = '';
  if (isIOS && !standalone) h += `<div class="banner"><b>📲 نزّل التطبيق عالآيفون</b>اكبس زر المشاركة <b style="display:inline">⎋</b> تحت بسفاري، بعدين «إضافة إلى الشاشة الرئيسية». هيك بتوصلك الإشعارات (iOS 16.4 وطالع).</div>`;
  else if (!(await pushOn())) h += `<div class="banner"><b>🔔 فعّل الإشعارات</b>لنذكّرك بمواقيت الصلاة، ونبعتلك إذا ما قريت الأذكار، وتوصلك تذكيرات أصحابك.<div style="margin-top:10px"><button class="btn sm" id="pushBtn">فعّل هلّق</button></div></div>`;
  if (S.deferredInstall) h += `<div class="banner" style="background:#e7f4ec;border-color:#bfe0cc"><b>📲 نزّل التطبيق</b>حطّو عالشاشة الرئيسية متل أي تطبيق.<div style="margin-top:10px"><button class="btn sm" id="instBtn">تنزيل</button></div></div>`;
  box.innerHTML = h;
  if ($('#pushBtn')) $('#pushBtn').onclick = async () => { try { await enablePush(); toast('تفعّلت الإشعارات ✓'); renderBanners(); } catch (e) { toast(e.message); } };
  if ($('#instBtn')) $('#instBtn').onclick = async () => { S.deferredInstall.prompt(); await S.deferredInstall.userChoice; S.deferredInstall = null; renderBanners(); };
}
// الأسبوع من الاثنين للأحد (من اليمين للشمال). الأيام الجاية بتبيّن باهتة.
function weekMonSun(week) {
  const byDay = Object.fromEntries(week.map(d => [d.day, d]));
  const today = week[week.length - 1].day;
  const t = new Date(today + 'T12:00:00Z');
  const sinceMon = (t.getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(t); d.setUTCDate(t.getUTCDate() - sinceMon + i);
    const key = d.toISOString().slice(0, 10);
    return { day: key, morning: !!byDay[key]?.morning, evening: !!byDay[key]?.evening, today: key === today, future: key > today };
  });
}
function weekHtml(week, labels) {
  const days = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const w = weekMonSun(week);
  if (!labels) return `<div class="week">${w.map(d => `<i class="${d.morning && d.evening ? 'f' : d.morning || d.evening ? 'h' : ''}${d.today ? ' t' : ''}${d.future ? ' fu' : ''}" title="${d.day}"></i>`).join('')}</div>`;
  return `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;text-align:center">${w.map(d => {
    const wd = days[new Date(d.day + 'T12:00:00Z').getUTCDay()];
    const box = d.today ? 'background:var(--gold2);border-radius:10px;padding:2px 0' : d.future ? 'opacity:.35' : '';
    const ic = (on, e) => on ? e : `<span style="opacity:.2">${e}</span>`;
    return `<div style="${box}"><div style="font-size:11px;color:${d.today ? 'var(--green)' : 'var(--muted)'};font-weight:${d.today ? 800 : 400}">${d.today ? 'اليوم' : wd}</div><div style="font-size:17px;margin-top:4px">${ic(d.morning, '☀️')}</div><div style="font-size:17px">${ic(d.evening, '🌙')}</div></div>`;
  }).join('')}</div>`;
}

// ============ قارئ الأذكار ============
function progKey(kind) { return `prog:${kind}:${localDay()}`; }
function renderReader(kind) {
  const list = adhkarFor(kind);
  const prog = JSON.parse(localStorage.getItem(progKey(kind)) || '{}');
  const isDone = S.stats.today[kind];
  app.innerHTML = `
  <div class="rhead"><div class="wrap">
    <div class="row"><h1>${kind === 'morning' ? '🌅 أذكار الصباح' : '🌙 أذكار المساء'}</h1>
    <div class="seg"><a href="#read-morning" class="${kind === 'morning' ? 'on' : ''}">الصباح</a><a href="#read-evening" class="${kind === 'evening' ? 'on' : ''}">المساء</a></div></div>
    <div class="bar"><i id="pb"></i></div>
  </div></div>
  <div class="wrap" id="list">
    ${isDone ? `<div class="banner" style="background:#e7f4ec;border-color:#bfe0cc;margin-top:12px">✓ قريتها اليوم، الله يتقبّل منك 🤍 فيك تعيدها إذا حابب.</div>` : ''}
    ${list.map(d => { const left = prog[d.id] ?? d.count; return `
      <div class="dk ${left === 0 ? 'fin' : ''}" data-id="${d.id}">
        ${d.title ? `<div class="tt">${esc(d.title)}</div>` : ''}
        <div class="tx">${esc(d.text)}</div>
        ${d.note ? `<div class="nt">💡 ${esc(d.note)}</div>` : ''}
        <div class="ft"><span class="tap">${d.count > 1 ? `التكرار: ${d.count} مرّات · اكبس للعدّ` : 'اكبس بعد القراءة'}</span><span class="cnt">${left === 0 ? '✓' : left}</span></div>
      </div>`; }).join('')}
    <div style="padding:8px 0 20px"><button class="btn gold block" id="finish">${isDone ? 'تم ✓' : 'خلّصت الأذكار ✓'}</button></div>
  </div>`;
  const total = list.reduce((a, d) => a + d.count, 0);
  const upd = () => { const left = list.reduce((a, d) => a + (prog[d.id] ?? d.count), 0); $('#pb').style.width = ((total - left) / total * 100) + '%'; return left; };
  upd();
  app.querySelectorAll('.dk').forEach(el => el.onclick = () => {
    const d = list.find(x => x.id === el.dataset.id); let left = prog[d.id] ?? d.count;
    if (left === 0) return;
    left--; prog[d.id] = left; localStorage.setItem(progKey(kind), JSON.stringify(prog));
    if (navigator.vibrate) navigator.vibrate(left === 0 ? [30, 40, 30] : 12);
    el.querySelector('.cnt').textContent = left === 0 ? '✓' : left;
    if (left === 0) { el.classList.add('fin'); const nx = el.nextElementSibling; if (nx?.classList.contains('dk')) setTimeout(() => nx.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250); }
    if (upd() === 0) finish(kind);
  });
  $('#finish').onclick = () => finish(kind);
}
async function finish(kind) {
  try {
    if (!S.stats.today[kind]) {
      try { const r = await api('/complete', { method: 'POST', body: { kind } }); S.stats = r.stats; }
      catch (e) {
        if (!e.offline) throw e;
        localStorage.setItem('queue', JSON.stringify([...queue(), { kind, day: localDay() }]));
        S.stats.today[kind] = true; const w = S.stats.week[S.stats.week.length - 1]; if (w) w[kind] = true;
        if (S.stats.today.morning && S.stats.today.evening) S.stats.streak++;
        toast('انحفظت — رح تتزامن لمّا يرجع النت ✓');
      }
      cacheMe();
    }
    nativeSchedule();
    const msgs = ['الله يتقبّل منك 🤍', 'تحصّنت بإذن الله 🛡️', 'ما شاء الله عليك! كمّل هيك ✨', 'سبقت الشيطان اليوم 💪'];
    $('#list').innerHTML = `<div class="card celebrate" style="margin-top:16px"><div class="big">${kind === 'morning' ? '🌅' : '🌙'}</div><h3>${msgs[Math.floor(Math.random() * msgs.length)]}</h3>
      <p style="color:var(--muted)">سلسلتك هلّق: 🔥 <b>${S.stats.streak}</b> يوم${S.stats.today.morning && S.stats.today.evening ? ' — خلّصت الصباح والمسا اليوم!' : ''}</p>
      <div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><a class="btn" href="#friends">ذكّر أصحابك 🤝</a><a class="btn ghost" href="#home">الرئيسية</a></div></div>`;
    $('#pb').style.width = '100%'; scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { toast(e.message); }
}

// ============ الأصحاب ============
async function renderFriends() {
  const u = S.user;
  app.innerHTML = `
  <div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>🤝 الأصحاب</h1><div class="sub">ذكّروا بعض — «الدالّ على الخير كفاعله»</div></div></div>
  <div class="wrap pull">
    <div class="card">
      <div style="font-size:14px;color:var(--muted);margin-bottom:8px">كودك — ابعتو لأصحابك ليضيفوك</div>
      <div class="code"><span class="c">${esc(u.invite_code)}</span><button class="btn sm" id="share">شارك 📤</button></div>
      <form class="inrow" id="addf"><input class="in" name="code" placeholder="حطّ كود صاحبك" dir="ltr" autocapitalize="characters" required maxlength="10"><button class="btn">أضف</button></form>
    </div>
    <h2 class="sec">🏆 مين ملتزم؟</h2>
    <div class="card" id="board"><div class="empty">عم نحمّل…</div></div>
    <div style="font-size:12px;color:var(--muted);text-align:center;margin-top:-4px">🟩 الصباح والمسا · 🟢 واحد منهن · ⬜ ولا شي — هالأسبوع (اثنين ← أحد)</div>
  </div>`;
  $('#share').onclick = async () => {
    const link = `${SITE_URL}?invite=${u.invite_code}`;
    const text = `تعا نذكّر بعض بأذكار الصباح والمسا 🤍 نزّل تطبيق ذِكر وضيفني: ${u.invite_code}\n${link}`;
    if (NATIVE) return NP.Share.share({ title: 'ذِكر', text }).catch(() => {});
    if (navigator.share) navigator.share({ title: 'ذِكر', text }).catch(() => {}); else { await navigator.clipboard?.writeText(text); toast('انسخ الرابط ✓'); }
  };
  $('#addf').onsubmit = async e => { e.preventDefault(); try { const r = await api('/friends', { method: 'POST', body: { code: e.target.code.value } }); toast(`انضاف ${r.friend.name} ✓`); e.target.reset(); loadBoard(); } catch (err) { toast(err.message); } };
  loadBoard();
}
async function loadBoard() {
  const { people } = await api('/dashboard');
  const medals = ['🥇', '🥈', '🥉'];
  if (people.length === 1) { $('#board').innerHTML = boardRow(people[0], 0, medals) + `<div class="empty">لسّا ما ضفت حدا 🙂<br>شارك كودك مع أصحابك وأهلك لتشوفوا مين ملتزم وتذكّروا بعض.</div>`; }
  else $('#board').innerHTML = people.map((p, i) => boardRow(p, i, medals)).join('');
  app.querySelectorAll('[data-nudge]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { const r = await api(`/friends/${b.dataset.nudge}/nudge`, { method: 'POST', body: {} }); toast(r.delivered ? 'وصلو التذكير 💌' : 'انبعت — بس صاحبك ما مفعّل الإشعارات'); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('أكيد بدك تشيلو من أصحابك؟')) return; await api(`/friends/${b.dataset.del}`, { method: 'DELETE' }); loadBoard(); });
}
function boardRow(p, i, medals) {
  const pending = !p.today.morning || !p.today.evening;
  return `<div class="p">
    <div class="av">${esc(p.name.trim()[0] || '؟')}${medals[i] && p.streak > 0 ? `<span class="rank">${medals[i]}</span>` : ''}</div>
    <div class="info">
      <div class="nm">${esc(p.name)} ${p.me ? '<small>(إنت)</small>' : ''}</div>
      <div class="meta"><span>🔥 ${p.streak} يوم</span><span>📈 ${p.pct30}%</span><span>🏅 أطول: ${p.best}</span></div>
      <div class="today"><span class="pill ${p.today.morning ? 'y' : 'n'}">☀️ ${p.today.morning ? 'قرا' : 'لسّا'}</span><span class="pill ${p.today.evening ? 'y' : 'n'}">🌙 ${p.today.evening ? 'قرا' : 'لسّا'}</span></div>
      ${weekHtml(p.week)}
    </div>
    ${p.me ? '' : `<div style="display:flex;flex-direction:column;gap:6px">${pending ? `<button class="btn sm gold" data-nudge="${p.id}">ذكّرو 💌</button>` : `<span style="font-size:22px;text-align:center">🌟</span>`}<button class="btn sm ghost" style="padding:4px 8px;font-size:12px" data-del="${p.id}">شيل</button></div>`}
  </div>`;
}

// ============ الإعدادات ============
async function renderSettings() {
  const u = S.user; const on = await pushOn();
  app.innerHTML = `
  <div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>⚙️ الإعدادات</h1><div class="sub" dir="ltr" style="text-align:right">${esc(S.email)}</div></div></div>
  <div class="wrap pull">
    <div class="card">
      <div class="field"><label>الاسم</label><input class="in" id="sName" value="${esc(u.name)}" maxlength="40"></div>
      <div class="field"><label>📍 الموقع ${u.lat != null ? `(${u.lat}, ${u.lng})` : ''}</label>
        <button class="btn ghost block" id="sLoc">حدّد موقعي تلقائيًا</button>
        <div class="inrow"><input class="in" id="sLat" placeholder="Latitude" value="${u.lat ?? ''}" dir="ltr" inputmode="decimal"><input class="in" id="sLng" placeholder="Longitude" value="${u.lng ?? ''}" dir="ltr" inputmode="decimal"></div>
        <input class="in" id="sCity" placeholder="اسم المدينة" value="${esc(u.city || '')}" style="margin-top:8px">
      </div>
      <div class="field"><label>طريقة حساب المواقيت</label><select class="in" id="sMethod">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${u.method === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label>وقت العصر</label><select class="in" id="sMadhab"><option value="Shafi" ${u.madhab === 'Shafi' ? 'selected' : ''}>الجمهور (شافعي/مالكي/حنبلي)</option><option value="Hanafi" ${u.madhab === 'Hanafi' ? 'selected' : ''}>حنفي</option></select></div>
      <button class="btn block" id="sSave">حفظ</button>
    </div>
    <div class="card">
      <div class="sw"><div><b>🔔 الإشعارات عهالجهاز</b><div style="font-size:13px;color:var(--muted)">${on ? 'مفعّلة ✓' : 'مش مفعّلة'}</div></div><button class="btn sm ${on ? 'ghost' : ''}" id="sPush">${on ? 'تجربة' : 'فعّل'}</button></div>
      <div class="sw"><div><b>🕌 إشعار كل صلاة</b><div style="font-size:13px;color:var(--muted)">إشعار عند دخول الوقت</div></div><input type="checkbox" class="tg" id="sNP" ${u.notify_prayers ? 'checked' : ''}></div>
      <div class="sw"><div><b>📿 تذكير الأذكار</b><div style="font-size:13px;color:var(--muted)">بعد الفجر والعصر، ومرّة تانية إذا ما قريتها</div></div><input type="checkbox" class="tg" id="sNA" ${u.notify_adhkar ? 'checked' : ''}></div>
    </div>
    ${NATIVE ? `<h2 class="sec">⏰ منبّه الصلاة</h2>
    <div class="card" id="alarmCard">
      <div style="font-size:14px;color:var(--muted);margin-bottom:6px">بيضل يرنّ متل منبّه الساعة لحتى تكبس «غفوة ٥ دقايق» أو «إيقاف». اختار الصلوات:</div>
      ${PRAYERS5.map(([k, n]) => `<div class="sw"><b>${n}</b><input type="checkbox" class="tg" data-alarm="${k}" ${alarmPrefs()[k] ? 'checked' : ''}></div>`).join('')}
      <div id="alarmWarn"></div>
      <button class="btn ghost block" id="alarmTest" style="margin-top:12px">جرّب المنبّه (بيرنّ بعد ١٠ ثواني)</button>
    </div>` : ''}
    <h2 class="sec">${NATIVE ? '📅 الإشعارات الجاية' : '📬 آخر الإشعارات يلّي وصلت عهالتلفون'}</h2>
    <div class="card" id="inbox"><div class="empty">عم نحمّل…</div></div>
    <button class="btn ghost block" id="sOut" style="margin-bottom:20px">تسجيل خروج</button>
  </div>`;
  $('#sLoc').onclick = async () => { try { await detectLocation(); toast('تم ✓'); renderSettings(); } catch (e) { toast(e.message); } };
  $('#sSave').onclick = async () => {
    try {
      const body = { name: $('#sName').value, city: $('#sCity').value, method: $('#sMethod').value, madhab: $('#sMadhab').value, tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
      if ($('#sLat').value && $('#sLng').value) { body.lat = $('#sLat').value; body.lng = $('#sLng').value; }
      S.user = (await api('/me', { method: 'PUT', body })).user; cacheMe(); nativeSchedule(); toast('انحفظ ✓');
    } catch (e) { toast(e.message); }
  };
  const tg = async (k, v) => { S.user = (await api('/me', { method: 'PUT', body: { [k]: v } })).user; cacheMe(); nativeSchedule(); toast('انحفظ ✓'); };
  $('#sNP').onchange = e => tg('notify_prayers', e.target.checked);
  $('#sNA').onchange = e => tg('notify_adhkar', e.target.checked);
  $('#sPush').onclick = async () => {
    try {
      if (!on) { await enablePush(); toast('تفعّلت ✓'); renderSettings(); }
      else if (NATIVE) {
        const perm = await NP.LN.checkPermissions();
        if (perm.display !== 'granted') { await nativeEnable(); }
        // فوراً (بلا توقيت) — أضمن عالتلفونات يلّي بتأخّر الإشعارات
        await NP.LN.schedule({ notifications: [{ id: 999, title: '✅ الإشعارات شغّالة', body: 'رح نذكّرك بالصلاة والأذكار إن شاء الله 🤍', channelId: 'prayers', smallIcon: 'ic_stat_icon' }] });
        toast('انبعت إشعار تجربة ✓ (شوف فوق)');
        // وكمان من السيرفر (Firebase) — لنتأكّد إنو تذكير الأصحاب بيوصل
        setTimeout(() => api('/push/test', { method: 'POST' }).then(r => toast(r.sent ? 'ووصل كمان إشعار من السيرفر ✓' : 'إشعار السيرفر ما وصل — Firebase لسّا مش مربوط')).catch(e => toast('السيرفر: ' + e.message)), 2500);
        setTimeout(renderInbox, 1500);
      } else { const r = await api('/push/test', { method: 'POST' }); toast(r.sent ? 'انبعت إشعار تجربة ✓' : 'ما وصل — جرّب فعّلها من جديد'); }
    }
    catch (e) { toast('ما زبط: ' + (e.message || e)); }
  };
  $('#sOut').onclick = logout;
  if (NATIVE) {
    app.querySelectorAll('[data-alarm]').forEach(el => el.onchange = async () => {
      const ap = alarmPrefs(); ap[el.dataset.alarm] = el.checked; localStorage.setItem('alarms', JSON.stringify(ap));
      await nativeSchedule(); toast(el.checked ? 'تفعّل المنبّه ⏰' : 'انطفى المنبّه'); renderAlarmWarn(); renderInbox();
    });
    $('#alarmTest').onclick = async () => {
      if (!(await pushOn())) { try { await nativeEnable(); } catch (e) { return toast(e.message); } }
      await NP.Alarm.test({ seconds: 10 }); toast('رح يرنّ بعد ١٠ ثواني ⏰ (فيك تسكّر الشاشة)');
    };
    renderAlarmWarn();
  }
  renderInbox();
  // إذا وصل إشعار وإنت فاتح الصفحة، منحدّث اللائحة
  navigator.serviceWorker?.addEventListener('message', ev => { if (ev.data === 'inbox' && $('#inbox')) renderInbox(); });
}

// تنبيهات إذا التلفون مانع المنبّه
async function renderAlarmWarn() {
  const box = $('#alarmWarn'); if (!box) return;
  let st; try { st = await NP.Alarm.status(); } catch { return; }
  let h = '';
  if (!st.notifications) h += `<div class="banner" style="margin:12px 0 0"><b>🔕 الإشعارات مسكّرة</b>اسمح بالإشعارات للتطبيق، وإلّا المنبّه ما بيطلع.<div style="margin-top:8px"><button class="btn sm" id="aw1">اسمح</button></div></div>`;
  if (!st.exact) h += `<div class="banner" style="margin:12px 0 0"><b>⏱️ المنبّه ممكن يتأخّر</b>اسمح للتطبيق بـ «المنبّهات والتذكيرات» ليرنّ بالدقيقة.<div style="margin-top:8px"><button class="btn sm" id="aw2">فتح الإعدادات</button></div></div>`;
  if (!st.fullScreen) h += `<div class="banner" style="margin:12px 0 0"><b>📱 شاشة المنبّه</b>ليطلع المنبّه عالشاشة كلّها وهي مقفولة، اسمح بـ «إشعارات الشاشة الكاملة».<div style="margin-top:8px"><button class="btn sm" id="aw3">فتح الإعدادات</button></div></div>`;
  box.innerHTML = h;
  if ($('#aw1')) $('#aw1').onclick = async () => { try { await nativeEnable(); renderAlarmWarn(); } catch (e) { toast(e.message); } };
  if ($('#aw2')) $('#aw2').onclick = () => NP.Alarm.openExactAlarmSettings();
  if ($('#aw3')) $('#aw3').onclick = () => NP.Alarm.openFullScreenSettings();
}

// ============ سجلّ الإشعارات (محفوظ عالتلفون نفسو) ============
async function renderInbox() {
  if (NATIVE) return renderUpcoming();
  let list = [];
  try { const r = await (await caches.open('thikr-inbox')).match('inbox'); if (r) list = await r.json(); } catch {}
  const box = $('#inbox'); if (!box) return;
  if (!list.length) { box.innerHTML = `<div class="empty">لسّا ما وصل ولا إشعار عهالتلفون.<br>اكبس «تجربة» فوق، وإذا وصل بيطلع هون ✓</div>`; return; }
  const when = t => new Date(t).toLocaleString('ar-LB', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  box.innerHTML = list.slice(0, 15).map(n => `<div class="p" style="align-items:flex-start"><div style="font-size:20px">✅</div><div class="info"><div class="nm" style="font-size:14px">${esc(n.title)}</div><div class="meta" style="margin-top:2px">${esc(n.body)}</div><div style="font-size:11px;color:var(--muted);margin-top:3px">${when(n.at)}</div></div></div>`).join('');
}

// بالتطبيق: منورجي الإشعارات والمنبّهات المبرمجة (للتأكّد إنّها جايي)
async function renderUpcoming() {
  const box = $('#inbox'); if (!box) return;
  let notes = [];
  try { notes = (await NP.LN.getPending()).notifications || []; } catch {}
  const alarms = buildNativeSchedule().alarms;
  const items = [
    ...notes.map(n => ({ title: n.title, body: n.body, at: +new Date(n.schedule?.at), alarm: false })),
    ...alarms.map(a => ({ title: a.title, body: 'منبّه ⏰', at: a.at, alarm: true })),
  ].filter(x => x.at > Date.now()).sort((a, b) => a.at - b.at);
  if (!items.length) { box.innerHTML = `<div class="empty">ما في إشعارات مبرمجة.<br>تأكّد إنك حدّدت موقعك وفعّلت الإشعارات.</div>`; return; }
  const when = t => new Date(t).toLocaleString('ar-LB', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  box.innerHTML = `<div style="font-size:13px;color:var(--muted);margin-bottom:6px">مبرمج ${items.length} — بيتجدّدوا كل ما تفتح التطبيق</div>` +
    items.slice(0, 12).map(n => `<div class="p" style="align-items:flex-start"><div style="font-size:20px">${n.alarm ? '⏰' : '🔔'}</div><div class="info"><div class="nm" style="font-size:14px">${esc(n.title)}</div><div style="font-size:12px;color:var(--muted);margin-top:3px">${when(n.at)}</div></div></div>`).join('');
}

// ============ التنقّل ============
async function route() {
  if (!S.user) return;
  window.__booted = true;
  const h = location.hash.slice(1) || 'home';
  const tab = h.startsWith('read') ? 'read' : h;
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  clearInterval(S.timer); scrollTo(0, 0);
  try {
    if (h === 'read-morning' || h === 'read-evening') return renderReader(h.slice(5));
    if ((h === 'friends' || h === 'settings') && !navigator.onLine) return renderNeedNet(h === 'friends' ? '🤝 الأصحاب' : '⚙️ الإعدادات');
    if (h === 'friends') return await renderFriends();
    if (h === 'settings') return await renderSettings();
    try { const r = await api('/me'); S.user = r.user; S.stats = r.stats; cacheMe(); } catch (e) { if (!e.offline) throw e; }
    return await renderHome();
  } catch (e) { if (e.offline && (h === 'friends' || h === 'settings')) return renderNeedNet(h === 'friends' ? '🤝 الأصحاب' : '⚙️ الإعدادات'); toast(e.message); }
}
function renderNeedNet(title) {
  app.innerHTML = `<div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>${title}</h1></div></div>
  <div class="wrap pull"><div class="card empty">📶 هالصفحة بدها نت<br>بس الأذكار ومواقيت الصلاة شغّالين بلا نت.<br><br><a class="btn" href="#read-morning">افتح الأذكار</a></div></div>`;
}
addEventListener('hashchange', route);
// وقت الكتابة منخبّي الشريط تحت (الكيبورد كان يطلّعو لفوق)
const isField = el => el && el.matches && el.matches('input:not([type=checkbox]),textarea,select');
document.addEventListener('focusin', e => { if (isField(e.target)) document.body.classList.add('kb'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('kb'); }, 120));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.deferredInstall = e; if ((location.hash || '#home') === '#home' && $('#banners')) renderBanners(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user && (location.hash || '#home') === '#home') route(); });

async function boot() {
  if (!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  await withTimeout(nativeInit(), 6000);
  if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('XXXX')) { window.__booted = true; app.innerHTML = `<div class="auth"><div class="wrap"><div class="card empty">⚙️ لازم تعبّي <b>config.js</b> بمعلومات Supabase (شوف دليل التنصيب)</div></div></div>`; return; }
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderAuth(new URLSearchParams(location.search).get('invite') ? 'register' : 'login');
  S.token = session.access_token; S.uid = session.user.id; S.email = session.user.email || '';
  try {
    try { const r = await api('/me'); if (!r.user) throw new Error('ما لقينا حسابك'); S.user = r.user; S.stats = r.stats; cacheMe(); }
    catch (e) {
      const c = JSON.parse(localStorage.getItem('cache:me') || 'null');
      if (!e.offline || !c) throw e;
      S.user = c.user; S.stats = c.stats;
      $('#nav').classList.remove('hidden'); nativeSchedule(); return route();
    }
    await withTimeout(takeWidgetCompletions(), 4000);
    flushQueue();
    nativeSchedule();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz !== S.user.tz) S.user = (await api('/me', { method: 'PUT', body: { tz } })).user;
    const inv = new URLSearchParams(location.search).get('invite') || localStorage.getItem('invite');
    if (inv) { localStorage.removeItem('invite'); api('/friends', { method: 'POST', body: { code: inv } }).then(x => toast(`انضاف ${x.friend.name} ✓`)).catch(() => {}); }
    $('#nav').classList.remove('hidden');
    if (location.search) history.replaceState(null, '', location.pathname + (location.hash || '#home'));
    route();
  } catch (e) { window.__booted = true; app.innerHTML = `<div class="auth"><div class="wrap"><div class="card empty">📶 ${esc(e.message)}<br><br><button class="btn" onclick="location.reload()">جرّب مرّة تانية</button> <button class="btn ghost" id="lo">خروج</button></div></div></div>`; const lo = $('#lo'); if (lo) lo.onclick = logout; }
}
sb.auth.onAuthStateChange((ev, session) => { if (session) { S.token = session.access_token; S.uid = session.user.id; } });
boot();

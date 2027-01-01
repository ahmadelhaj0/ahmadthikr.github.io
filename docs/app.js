// تطبيق ذِكر — الواجهة
const $ = s => document.querySelector(s);
const app = $('#app');
const CFG = window.THIKR_CONFIG || {};
const sb = window.supabase && CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY ? window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
const S = { token: null, uid: null, email: '', user: null, stats: null, vapid: CFG.VAPID_PUBLIC_KEY, times: null, timer: null };
const PR = [['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء']];
const METHODS = { MuslimWorldLeague: 'رابطة العالم الإسلامي', Egyptian: 'الهيئة المصرية', UmmAlQura: 'أم القرى (مكة)', Karachi: 'كراتشي', Dubai: 'دبي', Qatar: 'قطر', Kuwait: 'الكويت', Turkey: 'تركيا (ديانت)', Tehran: 'طهران', Singapore: 'سنغافورة', NorthAmerica: 'أمريكا الشمالية (ISNA)', MoonsightingCommittee: 'لجنة رؤية الهلال' };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

// الوضع الليلي وحجم الخط (محفوظين عالجهاز)
function applyLook() {
  const th = localStorage.getItem('theme') || 'auto';
  const dark = th === 'dark' || (th === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0b1f18' : '#0f3d2e');
  document.documentElement.style.setProperty('--dk-fs', (+localStorage.getItem('fs') || 21) + 'px');
}
applyLook();
try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyLook); } catch {}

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
  if (!sb || !navigator.onLine || S.localOnly || !S.token) throw new Offline();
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
  if (!sb || !navigator.onLine || S.localOnly || !S.token) throw new Offline();
  const m = opts.method || 'GET', b = opts.body || {};
  let x;
  if (path === '/me' && m === 'GET') { const r = await rpc('me'); return { user: r.user, stats: r.stats, vapidPublicKey: CFG.VAPID_PUBLIC_KEY }; }
  if (path === '/me' && m === 'PUT') {
    const allowed = ['name', 'lat', 'lng', 'city', 'tz', 'method', 'madhab', 'notify_prayers', 'notify_adhkar', 'prefs'];
    const upd = Object.fromEntries(Object.entries(b).filter(([k, v]) => allowed.includes(k) && v !== undefined));
    if ('lat' in upd) { upd.lat = Number(upd.lat); upd.lng = Number(upd.lng); if (isNaN(upd.lat) || isNaN(upd.lng) || Math.abs(upd.lat) > 90 || Math.abs(upd.lng) > 180) throw new Error('موقع غير صحيح'); }
    let r; try { r = await sb.from('profiles').update(upd).eq('id', S.uid).select('id,name,invite_code,lat,lng,city,tz,method,madhab,notify_prayers,notify_adhkar,prefs').single(); } catch (e) { fail(e); }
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
  if (path === '/groups') return rpc('my_groups');
  if (path === '/groups/create') return rpc('create_group', { gname: b.name });
  if (path === '/groups/join') return rpc('join_group', { gcode: b.code });
  if ((x = path.match(/^\/groups\/([\w-]+)\/leave$/))) { await rpc('leave_group', { gid: x[1] }); return { ok: true }; }
  if ((x = path.match(/^\/groups\/([\w-]+)$/))) return { people: (await rpc('group_dashboard', { gid: x[1] })).map(flat) };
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

// ============ إعدادات إضافية (محفوظة بالحساب) ============
const PREF_DEFAULTS = { adj: {}, before: 0, after_prayer: false, sleep: null, friday: true, fasting: false };
const P = () => ({ ...PREF_DEFAULTS, ...(S.user?.prefs || {}) });
async function savePrefs(patch) {
  const prefs = { ...P(), ...patch };
  S.user = (await api('/me', { method: 'PUT', body: { prefs } })).user; cacheMe(); nativeSchedule();
}
// التاريخ الهجري (أم القرى)
function hijri(offsetDays = 0, opts = { day: 'numeric', month: 'long', year: 'numeric' }) {
  try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { ...opts, timeZone: S.user?.tz || undefined }).format(new Date(Date.now() + offsetDays * 86400e3)); } catch { return ''; }
}
function hijriDay(offsetDays = 0) {
  try { return parseInt(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', timeZone: S.user?.tz || undefined }).format(new Date(Date.now() + offsetDays * 86400e3)), 10); } catch { return 0; }
}
function weekdayOf(offsetDays = 0) { // 0=أحد … 5=جمعة
  const k = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: S.user?.tz || undefined }).format(new Date(Date.now() + offsetDays * 86400e3));
  return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(k);
}

// ============ المواقيت (محسوبة عالجهاز — بتشتغل بلا نت) ============
function localPrayerTimes(dateOffsetDays = 0) {
  const u = S.user; if (u.lat == null || !window.adhan) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: u.tz || undefined }).format(new Date(Date.now() + dateOffsetDays * 86400e3)).split('-').map(Number);
  const params = (adhan.CalculationMethod[u.method] || adhan.CalculationMethod.MuslimWorldLeague)();
  params.madhab = u.madhab === 'Hanafi' ? adhan.Madhab.Hanafi : adhan.Madhab.Shafi;
  const adj = (u.prefs && u.prefs.adj) || {};
  params.adjustments = { fajr: +adj.fajr || 0, sunrise: 0, dhuhr: +adj.dhuhr || 0, asr: +adj.asr || 0, maghrib: +adj.maghrib || 0, isha: +adj.isha || 0 };
  const pt = new adhan.PrayerTimes(new adhan.Coordinates(u.lat, u.lng), new Date(parts[0], parts[1] - 1, parts[2]), params);
  return { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
}

// ============ حفظ محلي + مزامنة لمّا يرجع النت ============
function cacheMe() { S.dataVersion = (S.dataVersion || 0) + 1; try { localStorage.setItem('cache:me', JSON.stringify({ uid: S.uid, email: S.email, user: S.user, stats: S.stats, vapid: S.vapid })); localStorage.setItem('offline:owner', S.uid); } catch {} }
function cachedMe(expectedUid) {
  try {
    const c = JSON.parse(localStorage.getItem('cache:me') || 'null'), owner = localStorage.getItem('offline:owner');
    const uid = c?.uid || c?.user?.id;
    if (!uid || !c.user || !c.stats?.today || !Array.isArray(c.stats.week) || (c.user.id && c.user.id !== uid) || (expectedUid && uid !== expectedUid) || (owner && owner !== uid)) return null;
    return { ...c, uid };
  } catch { return null; }
}
const accountKey = key => `${key}:${S.uid}`;
function queue() { try { return JSON.parse(localStorage.getItem(accountKey('queue')) || '[]'); } catch { return []; } }
async function flushQueue() {
  const q = queue(); if (!q.length || !S.token || S.localOnly || !navigator.onLine || S.flushing) return;
  const account = S.uid, flight = {}; S.flushing = flight;
  try {
    for (const item of q) {
      try {
        const r = await api('/complete', { method: 'POST', body: item });
        if (S.uid !== account) return;
        S.stats = r.stats; S.meFetched = Date.now();
        localStorage.setItem(accountKey('queue'), JSON.stringify(queue().filter(x => x.kind !== item.kind || x.day !== item.day)));
        applyQueuedStats(); cacheMe();
      } catch { break; } // Keep unacknowledged completions, including transient server errors.
    }
  } finally { if (S.flushing === flight) S.flushing = null; }
}
function applyQueuedStats() {
  if (!S.stats) return;
  for (const item of queue()) {
    if (item.day === localDay()) S.stats.today[item.kind] = true;
    const w = S.stats.week?.find(x => x.day === item.day); if (w) w[item.kind] = true;
  }
}
function alignStatsDay() {
  if (!S.stats?.week?.length) return;
  const day = localDay(), last = S.stats.week.at(-1).day;
  if (day > last) {
    S.stats.today = { morning: false, evening: false };
    S.stats.week = [...S.stats.week, { day, morning: false, evening: false }].slice(-7);
    S.meFetched = 0; applyQueuedStats();
  }
}
addEventListener('online', () => {
  if (S.localOnly || !S.user) boot();
  else flushQueue().then(() => { if (S.user) route(); });
  if (S.offlineShell !== 'ready') registerOfflineShell();
  toast('رجع النت ✓');
});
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
      ${mode === 'login' ? `<button class="linkbtn" id="forgot">نسيت كلمة السر؟</button>` : ''}
    </div>
  </div></div>`;
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => renderAuth(b.dataset.m));
  if ($('#forgot')) $('#forgot').onclick = async () => {
    const email = String($('#af').email.value || '').trim().toLowerCase();
    if (!email) { $('#aerr').textContent = 'اكتب إيميلك فوق أوّل، وبعدين اكبس «نسيت كلمة السر؟»'; return; }
    try {
      const r = await sb.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL });
      if (r.error) throw r.error;
      $('#aerr').style.color = 'var(--ok)'; $('#aerr').textContent = '📧 إذا الإيميل مسجّل، بيوصلك رابط لتغيّر كلمة السر (شيّك الـ Spam كمان).';
    } catch (e) { $('#aerr').textContent = authMsg(e); }
  };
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
// لما يفتح رابط «تغيير كلمة السر» من الإيميل
function renderRecovery() {
  window.__booted = true; $('#nav').classList.add('hidden');
  app.innerHTML = `<div class="auth"><div class="wrap" style="width:100%"><div class="logo"><div class="mk">ذِكر</div></div>
    <div class="card"><h3 style="margin-top:0">🔑 كلمة سر جديدة</h3>
    <form id="rf"><div class="field"><label>كلمة السر الجديدة</label><input class="in" name="p1" type="password" required minlength="6" dir="ltr" autocomplete="new-password"></div>
    <div class="field"><label>عيدها</label><input class="in" name="p2" type="password" required minlength="6" dir="ltr" autocomplete="new-password"></div>
    <div class="err" id="rerr"></div><button class="btn block">حفظ</button></form></div></div></div>`;
  $('#rf').onsubmit = async e => {
    e.preventDefault(); const f = e.target;
    if (f.p1.value !== f.p2.value) return $('#rerr').textContent = 'الكلمتين مش متل بعض';
    const r = await sb.auth.updateUser({ password: f.p1.value });
    if (r.error) return $('#rerr').textContent = authMsg(r.error);
    S.recovery = false; toast('تغيّرت كلمة السر ✓'); history.replaceState(null, '', location.pathname + '#home'); boot();
  };
}
function logout() { Garden.reset(); clearInterval(S.timer); S.qio?.disconnect(); S.bootVersion = (S.bootVersion || 0) + 1; S.routeVersion = (S.routeVersion || 0) + 1; S.token = null; S.uid = null; S.user = null; S.stats = null; S.localOnly = false; S.meFetched = 0; S.meFlight = null; S.flushing = null; localStorage.removeItem('cache:me'); localStorage.removeItem('offline:owner'); sb?.auth.signOut({ scope: 'local' }).catch(() => {}); renderAuth(); }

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
  // getRegistration resolves even if the service worker failed to install.
  const reg = await navigator.serviceWorker.getRegistration(); return !!(reg && await reg.pushManager.getSubscription());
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
const SITE_URL = CFG.SITE_URL || (NATIVE ? 'https://ahmadelhaj0.github.io/ahmadthikr.github.io/' : location.origin + location.pathname);
const REPO = CFG.REPO || 'ahmadelhaj0/ahmadthikr.github.io';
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
    for (const x of extraReminders(d, t)) if (x.at > now) notes.push(x);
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
      days.push({ d: key, h: hijri(d), t: ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(k => +t[k]) });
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
    localStorage.setItem(accountKey('queue'), JSON.stringify([...queue(), ...items].filter((x, i, all) => all.findIndex(y => y.day === x.day && y.kind === x.kind) === i)));
    for (const it of items) if (KINDS[it.kind]) Garden.recordDhikr(it.kind, adhkarFor(it.kind).reduce((sum, d) => sum + d.count, 0), it.day);
    for (const it of items) if (it.day === localDay() && S.stats?.today) S.stats.today[it.kind] = true;
    await flushQueue();
  } catch (e) { console.error('widget sync', e); }
}
// تذكيرات إضافية: قبل الصلاة، أذكار بعد الصلاة، النوم، الجمعة، الصيام (بتستعملها التطبيق والمتصفح)
function extraReminders(d, t) {
  const p = P(), out = [];
  PRAYERS5.forEach(([k, name], i) => {
    const at = +t[k];
    if (p.before > 0) out.push({ id: d * 100 + 20 + i, title: `⏳ باقي ${p.before} دقايق لصلاة ${name}`, body: 'تجهّز للصلاة 🤍', at: at - p.before * 60e3, url: '#home' });
    if (p.after_prayer) out.push({ id: d * 100 + 30 + i, title: '🕌 أذكار بعد الصلاة', body: `لا تنسى أذكار بعد صلاة ${name} 🤍`, at: at + 15 * 60e3, url: '#read-prayer' });
  });
  if (p.sleep && /^\d{1,2}:\d{2}$/.test(p.sleep)) {
    const [hh, mm] = p.sleep.split(':').map(Number);
    const [y, m, dd] = new Intl.DateTimeFormat('en-CA', { timeZone: S.user?.tz || undefined }).format(new Date(Date.now() + d * 86400e3)).split('-').map(Number);
    out.push({ id: d * 100 + 40, title: '😴 أذكار النوم', body: 'قبل ما تنام، حصّن حالك بأذكار النوم 🤍', at: +new Date(y, m - 1, dd, hh, mm), url: '#read-sleep' });
  }
  if (p.friday && weekdayOf(d) === 5) {
    out.push({ id: d * 100 + 50, title: '📖 يوم الجمعة — سورة الكهف', body: 'من قرأ سورة الكهف يوم الجمعة أضاء له من النور ما بين الجمعتين ✨', at: +t.sunrise + 2 * 36e5, url: '#home' });
    out.push({ id: d * 100 + 51, title: '🤍 الصلاة على النبي ﷺ', body: 'أكثروا من الصلاة عليّ يوم الجمعة — اللهم صلّ وسلّم على نبينا محمد', at: +t.dhuhr + 2 * 36e5, url: '#tasbih' });
    out.push({ id: d * 100 + 52, title: '🤲 ساعة الاستجابة', body: 'آخر ساعة من يوم الجمعة — ادعُ لنفسك ولأهلك ولأصحابك', at: +t.maghrib - 50 * 60e3, url: '#home' });
  }
  if (p.fasting) {
    const wd = weekdayOf(d + 1), h = hijriParts(d + 1), hd = h.d;
    const occ = occasionTomorrow(d);
    const why = (noFastDay(h) || h.m === 9) ? '' : occ ? '' : wd === 1 ? 'بكرا الاثنين' : wd === 4 ? 'بكرا الخميس' : [13, 14, 15].includes(hd) ? `بكرا ${hd} من الشهر الهجري (الأيام البيض)` : '';
    if (occ) out.push({ id: d * 100 + 60, title: '🌙 مناسبة بكرا', body: `${occ} — ناوي تصوم؟ لا تنسى السحور 🤍`, at: +t.isha + 30 * 60e3, url: '#home' });
    else if (why) out.push({ id: d * 100 + 60, title: '🌙 صيام سنّة', body: `${why} — ناوي تصوم؟ لا تنسى السحور 🤍`, at: +t.isha + 30 * 60e3, url: '#home' });
  }
  return out;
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
function renderHome() {
  const u = S.user, st = S.stats;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'صباح الخير' : 'مسا الخير';
  app.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="top"><div><h1>${greet}، ${esc(u.name)} 🤍</h1><div class="sub">📍 ${esc(u.city || (u.lat != null ? 'موقعك' : 'ما حدّدت موقعك بعد'))} · 🌙 ${esc(hijri())}</div></div>
    <div class="streak" title="أيام متتالية قريت فيها الصباح والمسا">🔥 ${st.streak}</div></div>
    <div class="next" id="next"></div>
  </div></div>
  <div class="wrap pull">
    <div id="banners"></div>
    <div id="offlineStatus" class="offline-state" role="status">${offlineStatusHtml()}</div>
    ${Garden.homeCard()}
    <div class="card" id="timesCard"></div>
    <div class="card daycard" id="today"></div>
    <div class="adh">
      <a class="m" href="#read-morning"><div class="ic">🌅</div><div><div class="h">أذكار الصباح</div><div class="s ${st.today.morning ? 'done' : 'pend'}">${st.today.morning ? '✓ قريتها اليوم' : 'لسّا ما قريتها'}</div></div></a>
      <a class="e" href="#read-evening"><div class="ic">🌙</div><div><div class="h">أذكار المساء</div><div class="s ${st.today.evening ? 'done' : 'pend'}">${st.today.evening ? '✓ قريتها اليوم' : 'لسّا ما قريتها'}</div></div></a>
    </div>
    <h2 class="sec">أذكار وأدوات</h2>
    <div class="tools">
      <a href="#quran"><b>📖</b><span>القرآن</span></a>
      <a href="#read-prayer"><b>🕌</b><span>بعد الصلاة</span></a>
      <a href="#read-sleep"><b>😴</b><span>النوم</span></a>
      <a href="#read-wake"><b>☀️</b><span>الاستيقاظ</span></a>
      <a href="#tasbih"><b>📿</b><span>السبحة</span><small>${tasbihToday() ? 'اليوم: ' + tasbihToday().toLocaleString('ar-EG') : ''}</small></a>
      <a href="#qibla"><b>🧭</b><span>القبلة</span></a>
    </div>
    <h2 class="sec">هالأسبوع</h2>
    <div class="card">${weekHtml(st.week, true)}<div style="display:flex;justify-content:space-between;margin-top:12px;font-size:14px;color:var(--muted)"><span>أطول سلسلة: <b style="color:var(--ink)">${st.best}</b> يوم</span><span>التزام ٣٠ يوم: <b style="color:var(--ink)">${st.pct30}%</b></span></div></div>
    <h2 class="sec">🏅 أوسمتك</h2>
    <div class="card">${badgesHtml(st)}</div>
  </div>`;
  paintToday().catch(console.error);
  renderBanners().catch(console.error);
  if (u.lat == null) { $('#timesCard').innerHTML = `<div class="empty">حدّد موقعك لنعرض مواقيت الصلاة 🕌<br><br><button class="btn" id="loc">📍 حدّد موقعي</button></div>`; $('#loc').onclick = async () => { try { await detectLocation(); toast('تم تحديد موقعك ✓'); route(); } catch (e) { toast(e.message); } }; $('#next').innerHTML = ''; return; }
  const todayTimes = localPrayerTimes(0), tomorrowTimes = localPrayerTimes(1);
  if (!todayTimes || !tomorrowTimes) { $('#timesCard').innerHTML = '<div class="empty">مكتبة المواقيت مش محفوظة. افتح التطبيق مرّة مع النت ليتجهّز للاستخدام بلا نت.</div>'; return; }
  S.times = { times: todayTimes, tomorrowFajr: tomorrowTimes.fajr };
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
// ============ «اليوم»: مناسبة + آية + اسم + دعاء ============
async function paintToday() {
  const box = $('#today'); if (!box) return;
  const occ = occasionToday(weekdayOf(0));
  try { await loadQuran(); } catch { box.remove(); return; }
  if (!box.isConnected || $('#today') !== box) return;
  const tab = S.todayTab || 'ayah';
  const ay = pickOf(DAILY_AYAT), du = pickOf(DAILY_DUAS, 7), nm = pickOf(DAILY_NAMES);
  const qHtml = r => ayahRange(r).map(x => `${esc(x.t)} <span class="anum">﴿${arNum(x.a)}﴾</span>`).join(' ');
  const body = {
    ayah: `<div class="t-q">${qHtml(ay)}</div><div class="t-ref">${esc(refText(ay))}</div>
      <div class="t-act"><button class="btn sm" data-play>▶️ اسمع</button><a class="btn sm ghost" href="#quran-${ay[0]}-${ay[1]}">📖 افتح</a><button class="btn sm ghost" data-img>📤 صورة</button></div>`,
    name: `<div class="t-name">${esc(nm[0])}</div><div class="t-mean">${esc(nm[1])}</div>
      <div class="t-ref">من أسماء الله الحسنى — «ولله الأسماء الحسنى فادعوه بها»</div>
      <div class="t-act"><button class="btn sm ghost" data-img>📤 صورة</button></div>`,
    dua: `<div class="t-q">${qHtml(du)}</div><div class="t-ref">${esc(refText(du))}</div>
      <div class="t-act"><button class="btn sm" data-play>▶️ اسمع</button><button class="btn sm ghost" data-img>📤 صورة</button></div>`,
  };
  box.innerHTML = `${occ ? `<div class="t-occ"><b>${occ.e} ${esc(occ.t)}</b><span>${esc(occ.s)}</span>${occ.link ? `<a class="btn sm" href="${occ.link}" style="margin-top:8px">${occ.btn}</a>` : ''}</div>` : ''}
    <div class="chips t-tabs">${[['ayah', '📖 آية اليوم'], ['name', '✨ اسم اليوم'], ['dua', '🤲 دعاء اليوم']].map(([k, n]) => `<button class="chip ${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>
    <div class="t-body">${body[tab]}</div>`;
  box.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { S.todayTab = b.dataset.tab; todayStop(); paintToday(); });
  const r = tab === 'dua' ? du : ay;
  const pb = box.querySelector('[data-play]');
  if (pb) pb.onclick = () => {
    if (S.todayPlaying) return todayStop();
    const list = ayahRange(r).map(x => x.a); let i = 0;
    S.todayPlaying = true; pb.textContent = '⏹️ وقّف';
    const next = () => { if (!S.todayPlaying) return; if (i >= list.length) return todayStop(); playOnce(r[0], list[i++], next); };
    next();
  };
  const ib = box.querySelector('[data-img]');
  if (ib) ib.onclick = () => shareImage(tab === 'name'
    ? { title: 'اسم اليوم', big: nm[0], text: nm[1], ref: 'من أسماء الله الحسنى' }
    : { title: tab === 'dua' ? 'دعاء اليوم' : 'آية اليوم', quran: ayahRange(r).map(x => x.t).join(' '), ref: refText(r) });
}
function todayStop() {
  S.todayPlaying = false;
  try { if (typeof TS !== 'undefined' && TS.audio) TS.audio.pause(); } catch {}
  const pb = document.querySelector('#today [data-play]'); if (pb) pb.textContent = '▶️ اسمع';
}

// صورة حلوة (١٠٨٠×١٣٥٠) للمشاركة عالواتساب وغيرو
async function makeCardImage(o) {
  try { await Promise.all([document.fonts.load('60px "KFGQPC Hafs"'), document.fonts.load('60px "Amiri Quran"')]); } catch {}
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0f3d2e'); g.addColorStop(1, '#155a43');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#c9a54a'; x.lineWidth = 6; x.strokeRect(40, 40, W - 80, H - 80);
  x.lineWidth = 2; x.strokeRect(58, 58, W - 116, H - 116);
  x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#e9cf8a'; x.font = '56px "Amiri Quran", serif'; x.fillText(o.title, W / 2, 150);
  // نص ملفوف على أسطر
  const wrap = (text, font, maxW) => {
    x.font = font; const words = text.split(/\s+/), lines = []; let ln = '';
    for (const w of words) { const t = ln ? ln + ' ' + w : w; if (x.measureText(t).width > maxW && ln) { lines.push(ln); ln = w; } else ln = t; }
    if (ln) lines.push(ln); return lines;
  };
  x.fillStyle = '#ffffff';
  if (o.big) {
    x.font = '150px "Amiri Quran", serif'; x.fillText(o.big, W / 2, 520);
    const ls = wrap(o.text, '58px "Amiri Quran", serif', W - 240);
    ls.forEach((l, i) => x.fillText(l, W / 2, 760 + i * 95));
  } else {
    let size = 64, ls;
    for (; size >= 36; size -= 4) { ls = wrap(o.quran, `${size}px "KFGQPC Hafs", serif`, W - 220); if (ls.length * size * 1.9 < H - 520) break; }
    const lh = size * 1.9, top = (H - ls.length * lh) / 2 + lh / 2;
    ls.forEach((l, i) => x.fillText(l, W / 2, top + i * lh));
  }
  x.fillStyle = '#e9cf8a'; x.font = '40px "Amiri Quran", serif'; x.fillText(o.ref, W / 2, H - 200);
  x.fillStyle = 'rgba(255,255,255,.75)'; x.font = '36px "Amiri Quran", serif'; x.fillText('تطبيق ذِكر 🤍', W / 2, H - 120);
  return c;
}
async function shareImage(o) {
  try {
    const c = await makeCardImage(o);
    const url = c.toDataURL('image/png');
    if (NATIVE) {
      const r = await Capacitor.registerPlugin('Tasmee3').saveShareImage({ data: url.split(',')[1] });
      await NP.Share.share({ title: 'ذِكر', files: [r.url] });
      return;
    }
    const blob = await (await fetch(url)).blob(), file = new File([blob], 'thikr.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], title: 'ذِكر' });
    const a = document.createElement('a'); a.href = url; a.download = 'thikr.png'; a.click(); toast('انحفظت الصورة ✓');
  } catch (e) { if (e && e.name !== 'AbortError') toast('ما زبطت الصورة — جرّب مرّة تانية'); }
}

async function renderBanners() {
  const box = $('#banners'); if (!box) return; let h = '';
  if (isIOS && !standalone) h += `<div class="banner"><b>📲 نزّل التطبيق عالآيفون</b>اكبس زر المشاركة <b style="display:inline">⎋</b> تحت بسفاري، بعدين «إضافة إلى الشاشة الرئيسية». هيك بتوصلك الإشعارات (iOS 16.4 وطالع).</div>`;
  else if (!(await withTimeout(pushOn(), 1500))) h += `<div class="banner"><b>🔔 فعّل الإشعارات</b>لنذكّرك بمواقيت الصلاة، ونبعتلك إذا ما قريت الأذكار، وتوصلك تذكيرات أصحابك.<div style="margin-top:10px"><button class="btn sm" id="pushBtn">فعّل هلّق</button></div></div>`;
  if (!box.isConnected || $('#banners') !== box) return;
  if (!navigator.onLine) h = `<div class="banner"><b>📶 إنت بلا نت</b>الأذكار والمواقيت والحديقة شغّالين. إتمام الأذكار بيتزامن لمّا يرجع النت، والحديقة بتنحفظ على هالجهاز فقط.</div>` + h;
  if (S.deferredInstall) h += `<div class="banner" style="background:#e7f4ec;border-color:#bfe0cc"><b>📲 نزّل التطبيق</b>حطّو عالشاشة الرئيسية متل أي تطبيق.<div style="margin-top:10px"><button class="btn sm" id="instBtn">تنزيل</button></div></div>`;
  if (S.update) h = `<div class="banner" style="background:#e7f4ec;border-color:#bfe0cc"><b>🆕 في نسخة جديدة من ذِكر (${esc(S.update.v)})</b>فيها تحسينات وتصليحات. نزّلها وركّبها فوق القديمة، وما بيروح شي.<div style="margin-top:10px"><button class="btn sm" id="updBtn">نزّلها</button></div></div>` + h;
  box.innerHTML = h;
  if ($('#updBtn')) $('#updBtn').onclick = () => { location.href = S.update.url; };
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

// ============ الأوسمة ============
const BADGES = [
  { e: '🌱', t: 'البداية', d: 'أوّل يوم كامل', ok: s => s.best >= 1 },
  { e: '🔥', t: '٣ أيام', d: '٣ أيام ورا بعض', ok: s => s.best >= 3 },
  { e: '⭐', t: 'أسبوع', d: '٧ أيام ورا بعض', ok: s => s.best >= 7 },
  { e: '🌟', t: 'أسبوعين', d: '١٤ يوم ورا بعض', ok: s => s.best >= 14 },
  { e: '🏆', t: 'شهر', d: '٣٠ يوم ورا بعض', ok: s => s.best >= 30 },
  { e: '💎', t: '١٠٠ يوم', d: '١٠٠ يوم ورا بعض', ok: s => s.best >= 100 },
  { e: '📿', t: '١٠٠ مرّة', d: 'قريت الأذكار ١٠٠ مرّة', ok: s => s.total >= 100 },
  { e: '👑', t: '٥٠٠ مرّة', d: 'قريت الأذكار ٥٠٠ مرّة', ok: s => s.total >= 500 },
];
const myBadges = st => BADGES.filter(b => b.ok(st));
function badgesHtml(st) {
  const got = myBadges(st), next = BADGES.find(b => !b.ok(st));
  return `<div class="badges">${BADGES.map(b => `<div class="bd ${b.ok(st) ? 'on' : ''}" title="${b.d}"><b>${b.e}</b><span>${b.t}</span></div>`).join('')}</div>
    <div style="font-size:13px;color:var(--muted);margin-top:10px;text-align:center">${got.length ? `عندك ${got.length.toLocaleString('ar-EG')} من ${BADGES.length.toLocaleString('ar-EG')}` : 'كمّل يوم كامل (صباح ومسا) لتاخد أوّل وسام 🌱'}${next ? ` · الجاي: ${next.e} ${next.d}` : ' · خلّصتن كلّن! 🎉'}</div>`;
}

// ============ «في نسخة جديدة» (تطبيق الأندرويد) ============
// منشيّك كل ما ينفتح التطبيق أو يرجع من الخلفية (مرّة بالساعة بالكتير).
// المصدر الأوّل: version.json عالموقع (بيكتبو android-apk بعد كل نسخة)، والاحتياط: GitHub.
async function latestRelease() {
  try {
    const r = await fetch(SITE_URL + 'version.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) { const j = await r.json(); if (j && j.build) return { build: +j.build, v: String(j.v || ('1.' + j.build)), url: j.url || `https://github.com/${REPO}/releases/latest/download/thikr.apk` }; }
  } catch {}
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!r.ok) return null;
  const j = await r.json(), build = parseInt(String(j.tag_name).split('.').pop(), 10);
  return build ? { build, v: String(j.tag_name).replace(/^v/, ''), url: `https://github.com/${REPO}/releases/latest/download/thikr.apk` } : null;
}
async function checkUpdate(force) {
  if (!NATIVE) return;
  try {
    const last = +localStorage.getItem('updChecked') || 0;
    let rel = JSON.parse(localStorage.getItem('updRel2') || 'null');
    if (force || !rel || Date.now() - last > 36e5) {
      const x = await latestRelease();
      if (x) { rel = x; localStorage.setItem('updRel2', JSON.stringify(rel)); localStorage.setItem('updChecked', String(Date.now())); }
    }
    if (!rel) return;
    const info = await NP.App.getInfo(), mine = parseInt(info.build, 10);
    if (!(rel.build > mine)) { S.update = null; return; }
    S.update = { v: rel.v, url: rel.url };
    if ($('#banners')) renderBanners();
    updatePopup();
  } catch (e) { console.error('update', e); }
}
// نافذة بتطلع لكل الناس — مرّة باليوم لكل نسخة، لحتى ينزّلوها
function updatePopup() {
  if (!S.update || document.getElementById('updMdl')) return;
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('updSeen') || '{}'); } catch {}
  if (seen.v === S.update.v && Date.now() - seen.t < 864e5) return;
  localStorage.setItem('updSeen', JSON.stringify({ v: S.update.v, t: Date.now() }));
  const m = document.createElement('div'); m.id = 'updMdl'; m.className = 'upd-mdl';
  m.innerHTML = `<div class="upd-box"><div style="font-size:44px">🆕</div><h3>في نسخة جديدة من ذِكر</h3>
    <p>النسخة ${esc(S.update.v)} جاهزة، فيها تحسينات وتصليحات.<br>نزّلها وركّبها فوق القديمة — ما بيروح شي من حسابك ولا من أذكارك.</p>
    <button class="btn" id="updGo">⬇️ نزّلها هلّق</button><button class="btn ghost" id="updLater" style="margin-top:8px">بعدين</button></div>`;
  document.body.appendChild(m);
  $('#updGo').onclick = () => { m.remove(); location.href = S.update.url; };
  $('#updLater').onclick = () => m.remove();
  m.onclick = e => { if (e.target === m) m.remove(); };
}

// ============ السبحة ============
const TASBIH = ['سبحان الله', 'الحمد لله', 'الله أكبر', 'لا إله إلا الله', 'أستغفر الله', 'اللهم صلّ وسلّم على نبينا محمد', 'لا حول ولا قوة إلا بالله', 'سبحان الله وبحمده، سبحان الله العظيم'];
function tasbihState() {
  let st; try { st = JSON.parse(localStorage.getItem(accountKey('tasbih')) || '{}'); } catch { st = {}; }
  return { i: 0, goal: 33, count: 0, totals: {}, ...st };
}
function tasbihSave(st) { localStorage.setItem(accountKey('tasbih'), JSON.stringify(st)); }
function tasbihToday() { return tasbihState().totals[localDay()] || 0; }
function renderTasbih() {
  const st = tasbihState();
  const goals = [33, 100, 1000, 0];
  app.innerHTML = `
  <div class="rhead"><div class="wrap"><div class="row"><h1>📿 السبحة</h1><a class="seg" href="#home" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div></div></div>
  <div class="wrap">
    <div class="chips" style="margin-top:14px">${TASBIH.map((t, i) => `<button class="chip ${i === st.i ? 'on' : ''}" data-i="${i}">${t}</button>`).join('')}</div>
    <div class="chips">${goals.map(g => `<button class="chip ${g === st.goal ? 'on' : ''}" data-g="${g}">${g ? g.toLocaleString('ar-EG') + ' مرّة' : 'بلا حدّ'}</button>`).join('')}</div>
    <div class="tz-wrap">
      <div class="tz-text">${TASBIH[st.i]}</div>
      <button class="tz-btn" id="tzBtn"><span id="tzN">${st.count.toLocaleString('ar-EG')}</span><small>${st.goal ? 'من ' + st.goal.toLocaleString('ar-EG') : 'اكبس'}</small></button>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:16px"><button class="btn ghost sm" id="tzReset">↺ صفّر</button></div>
      <div class="tz-total">مجموع اليوم: <b id="tzT">${tasbihToday().toLocaleString('ar-EG')}</b></div>
    </div>
  </div>`;
  const upd = () => { $('#tzN').textContent = st.count.toLocaleString('ar-EG'); $('#tzT').textContent = (st.totals[localDay()] || 0).toLocaleString('ar-EG'); };
  $('#tzBtn').onclick = () => {
    st.count++; const day = localDay(); st.totals = { [day]: (st.totals[day] || 0) + 1 }; // منخلّي اليوم بس
    const done = st.goal && st.count % st.goal === 0;
    if (navigator.vibrate) navigator.vibrate(done ? [60, 60, 60] : 10);
    if (done) toast(`ما شاء الله! خلّصت ${st.goal.toLocaleString('ar-EG')} 🤍`);
    tasbihSave(st); Garden.tasbih(); upd();
  };
  $('#tzReset').onclick = () => { st.count = 0; tasbihSave(st); upd(); };
  app.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { st.i = +b.dataset.i; st.count = 0; tasbihSave(st); renderTasbih(); });
  app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.goal = +b.dataset.g; st.count = 0; tasbihSave(st); renderTasbih(); });
}

// ============ القبلة ============
function qiblaBearing(lat, lng) {
  const k = { lat: 21.4225 * Math.PI / 180, lng: 39.8262 * Math.PI / 180 }, a = lat * Math.PI / 180, d = k.lng - lng * Math.PI / 180;
  return (Math.atan2(Math.sin(d), Math.cos(a) * Math.tan(k.lat) - Math.sin(a) * Math.cos(d)) * 180 / Math.PI + 360) % 360;
}
function renderQibla() {
  const u = S.user;
  const head = `<div class="rhead"><div class="wrap"><div class="row"><h1>🧭 القبلة</h1><a class="seg" href="#home" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div></div></div>`;
  if (u.lat == null) { app.innerHTML = head + `<div class="wrap"><div class="card empty" style="margin-top:16px">حدّد موقعك أوّل من الإعدادات 📍</div></div>`; return; }
  const q = qiblaBearing(u.lat, u.lng);
  const dirs = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];
  app.innerHTML = head + `<div class="wrap"><div class="card" style="margin-top:16px;text-align:center">
    <div class="compass" id="cmp"><div class="dial" id="dial"><span class="nN">ش</span><div class="qarrow" style="transform:rotate(${q}deg)"><i>🕋</i></div></div><div class="needle"></div></div>
    <div style="font-size:18px;font-weight:800;margin-top:14px">القبلة: ${Math.round(q).toLocaleString('ar-EG')}° من الشمال</div>
    <div style="color:var(--muted);margin-top:4px">باتجاه ${dirs[Math.round(q / 45) % 8]}</div>
    <div id="qHint" style="color:var(--muted);font-size:13px;margin-top:12px">حطّ التلفون مسطّح، ولفّ لحتى يصير 🕋 فوق عند الخطّ الذهبي.</div>
    <button class="btn ghost sm" id="qStart" style="margin-top:12px">شغّل البوصلة</button>
  </div></div>`;
  const dial = $('#dial');
  const onOri = e => {
    let h = null;
    if (typeof e.webkitCompassHeading === 'number') h = e.webkitCompassHeading;
    else if (e.absolute && typeof e.alpha === 'number') h = 360 - e.alpha;
    if (h == null || !$('#dial')) return;
    dial.style.transform = `rotate(${-h}deg)`;
    const diff = Math.abs(((q - h + 540) % 360) - 180);
    $('#qHint').textContent = diff < 5 ? '✅ إنت باتجاه القبلة' : `لفّ ${Math.round(diff).toLocaleString('ar-EG')}°`;
    $('#cmp').classList.toggle('ok', diff < 5);
  };
  const start = async () => {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {}
    removeEventListener('deviceorientationabsolute', S.qh); removeEventListener('deviceorientation', S.qh);
    S.qh = onOri;
    if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', onOri); else addEventListener('deviceorientation', onOri);
    $('#qStart').style.display = 'none';
  };
  $('#qStart').onclick = start;
  if (!(typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission)) start();
}

// ============ قارئ الأذكار ============
function progKey(kind) { return accountKey(`prog:${kind}:${localDay()}`); }
function renderReader(kind) {
  const list = adhkarFor(kind);
  const prog = JSON.parse(localStorage.getItem(progKey(kind)) || '{}');
  const main = kind === 'morning' || kind === 'evening';
  const isDone = main ? S.stats.today[kind] : !!localStorage.getItem(accountKey(`xdone:${kind}:${localDay()}`));
  app.innerHTML = `
  <div class="rhead"><div class="wrap">
    <div class="row"><h1>${KINDS[kind].e} ${KINDS[kind].t}</h1>
    ${main ? `<div class="seg"><a href="#read-morning" class="${kind === 'morning' ? 'on' : ''}">الصباح</a><a href="#read-evening" class="${kind === 'evening' ? 'on' : ''}">المساء</a></div>` : `<a class="seg" href="#home" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a>`}</div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:10px"><div class="bar" style="flex:1;margin-top:0"><i id="pb"></i></div><span id="pc" style="font-size:13px;opacity:.85;white-space:nowrap"></span></div>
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
  // الخط الأصفر: كل ذكر إلو نفس الوزن (الأذكار يلّي بتنقال ١٠٠ مرّة ما عادت تبطّئو)
  const upd = () => {
    let left = 0, done = 0, finished = 0;
    for (const d of list) { const l = prog[d.id] ?? d.count; left += l; done += (d.count - l) / d.count; if (l === 0) finished++; }
    $('#pb').style.width = (done / list.length * 100) + '%';
    const pc = $('#pc'); if (pc) pc.textContent = `${finished.toLocaleString('ar-EG')} من ${list.length.toLocaleString('ar-EG')}`;
    return left;
  };
  upd();
  app.querySelectorAll('.dk').forEach(el => el.onclick = () => {
    const d = list.find(x => x.id === el.dataset.id); let left = prog[d.id] ?? d.count;
    if (left === 0) return;
    left--; prog[d.id] = left; localStorage.setItem(progKey(kind), JSON.stringify(prog));
    Garden.recordDhikr(kind, list.reduce((sum, item) => sum + item.count - (prog[item.id] ?? item.count), 0));
    if (navigator.vibrate) navigator.vibrate(left === 0 ? [30, 40, 30] : 12);
    el.querySelector('.cnt').textContent = left === 0 ? '✓' : left;
    if (left === 0) { el.classList.add('fin'); const nx = el.nextElementSibling; if (nx?.classList.contains('dk')) setTimeout(() => { if (nx.isConnected) nx.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 250); }
    if (upd() === 0) finish(kind);
  });
  $('#finish').onclick = () => finish(kind);
}
async function finish(kind) {
  const list = $('#list'), bar = $('#pb'), account = S.uid, day = localDay();
  if (!list || list.dataset.finishing) return;
  list.dataset.finishing = '1';
  try {
    Garden.recordDhikr(kind, adhkarFor(kind).reduce((sum, item) => sum + item.count, 0));
    if (!(kind === 'morning' || kind === 'evening')) {
      localStorage.setItem(accountKey(`xdone:${kind}:${day}`), '1');
      list.innerHTML = `<div class="card celebrate" style="margin-top:16px"><div class="big">${KINDS[kind].e}</div><h3>الله يتقبّل منك 🤍</h3>
        <p>🌱 تركت أثر حلو بحديقتك</p><div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><a class="btn" href="#garden">شوف حديقتك</a><a class="btn ghost" href="#home">الرئيسية</a></div></div>`;
      bar.style.width = '100%'; scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (!S.stats.today[kind]) {
      const pending = queue(); if (!pending.some(x => x.kind === kind && x.day === day)) pending.push({ kind, day });
      localStorage.setItem(accountKey('queue'), JSON.stringify(pending));
      S.stats.today[kind] = true; const w = S.stats.week.find(x => x.day === day); if (w) w[kind] = true;
      if (S.stats.today.morning && S.stats.today.evening) S.stats.streak++;
      cacheMe();
      flushQueue();
    }
    // Let navigation and the completion card paint before native scheduling work.
    setTimeout(() => { if (S.uid === account) nativeSchedule(); }, 0);
    const msgs = ['الله يتقبّل منك 🤍', 'تحصّنت بإذن الله 🛡️', 'ما شاء الله عليك! كمّل هيك ✨', 'سبقت الشيطان اليوم 💪'];
    list.innerHTML = `<div class="card celebrate" style="margin-top:16px"><div class="big">${kind === 'morning' ? '🌅' : '🌙'}</div><h3>${esc(cheer())}</h3>
      <p style="color:var(--muted)">سلسلتك هلّق: 🔥 <b>${S.stats.streak}</b> يوم${S.stats.today.morning && S.stats.today.evening ? ' — خلّصت الصباح والمسا اليوم!' : ''}</p>
      <p>🌱 حديقتك عم تكبر معك</p><div style="display:flex;gap:8px;justify-content:center;margin-top:14px"><a class="btn" href="#garden">شوف حديقتك</a><a class="btn ghost" href="#home">الرئيسية</a></div></div>`;
    bar.style.width = '100%'; scrollTo({ top: 0, behavior: 'smooth' });
  } catch (e) { delete list.dataset.finishing; toast(e.message); }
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
      <form class="inrow" id="addf"><input class="in" name="code" placeholder="كود صاحب أو مجموعة" dir="ltr" autocapitalize="characters" required maxlength="10"><button class="btn">أضف</button></form>
    </div>
    <div class="chips" id="gtabs"></div>
    <div id="ginfo"></div>
    <div class="seg2"><button data-sort="streak" class="${S.sort !== 'week' ? 'on' : ''}">🔥 السلسلة</button><button data-sort="week" class="${S.sort === 'week' ? 'on' : ''}">📅 تحدّي هالأسبوع</button></div>
    <div class="card" id="board"><div class="empty">عم نحمّل…</div></div>
    <div style="font-size:12px;color:var(--muted);text-align:center;margin-top:-4px">🟩 الصباح والمسا · 🟢 واحد منهن · ⬜ ولا شي — هالأسبوع (اثنين ← أحد)</div>
  </div>`;
  $('#share').onclick = () => shareText(`تعا نذكّر بعض بأذكار الصباح والمسا 🤍 نزّل تطبيق ذِكر وضيفني: ${u.invite_code}\n${SITE_URL}?invite=${u.invite_code}`);
  $('#addf').onsubmit = async e => {
    e.preventDefault(); const code = e.target.code.value.trim().toUpperCase();
    try {
      if (/^G[0-9A-F]{5}$/.test(code)) { const g = await api('/groups/join', { method: 'POST', body: { code } }); toast(`فتت على مجموعة «${g.name}» ✓`); S.group = g.id; }
      else { const r = await api('/friends', { method: 'POST', body: { code } }); toast(`انضاف ${r.friend.name} ✓`); }
      e.target.reset(); loadGroups();
    } catch (err) { toast(err.message); }
  };
  app.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => { S.sort = b.dataset.sort; app.querySelectorAll('[data-sort]').forEach(x => x.classList.toggle('on', x === b)); loadBoard(); });
  loadGroups();
}
function shareText(text) {
  if (NATIVE) return NP.Share.share({ title: 'ذِكر', text }).catch(() => {});
  if (navigator.share) return navigator.share({ title: 'ذِكر', text }).catch(() => {});
  navigator.clipboard?.writeText(text).then(() => toast('انسخ ✓'));
}
async function loadGroups() {
  const target = $('#gtabs'), version = S.routeVersion;
  let groups = [];
  try { groups = await api('/groups'); } catch (e) { console.error(e); }
  if (!target?.isConnected || version !== S.routeVersion) return;
  S.groups = groups;
  if (S.group && !groups.find(g => g.id === S.group)) S.group = null;
  $('#gtabs').innerHTML = `<button class="chip ${!S.group ? 'on' : ''}" data-g="">👥 كل الأصحاب</button>` +
    groups.map(g => `<button class="chip ${S.group === g.id ? 'on' : ''}" data-g="${g.id}">${esc(g.name)} <small>(${g.count})</small></button>`).join('') +
    `<button class="chip add" id="newG">＋ مجموعة</button>`;
  app.querySelectorAll('#gtabs [data-g]').forEach(b => b.onclick = () => { S.group = b.dataset.g || null; loadGroups(); });
  $('#newG').onclick = async () => {
    const name = prompt('اسم المجموعة (مثلاً: العيلة، الشباب، المسجد):'); if (!name) return;
    try { const g = await api('/groups/create', { method: 'POST', body: { name } }); S.group = g.id; toast('انعملت المجموعة ✓ شارك الكود'); loadGroups(); } catch (e) { toast(e.message); }
  };
  const g = groups.find(x => x.id === S.group);
  $('#ginfo').innerHTML = g ? `<div class="card" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
      <div style="flex:1"><b>${esc(g.name)}</b><div style="font-size:13px;color:var(--muted)">كود المجموعة: <b dir="ltr" style="letter-spacing:2px;color:var(--green)">${esc(g.code)}</b></div></div>
      <button class="btn sm" id="gShare">دعوة 📤</button><button class="btn sm ghost" id="gLeave">طلاع</button></div>` : '';
  if (g) {
    $('#gShare').onclick = () => shareText(`انضمّ لمجموعتنا «${g.name}» بتطبيق ذِكر 🤍 ونذكّر بعض بالأذكار\nحطّ هالكود بصفحة الأصحاب: ${g.code}\n${SITE_URL}`);
    $('#gLeave').onclick = async () => { if (!confirm(`أكيد بدّك تطلع من «${g.name}»؟`)) return; await api(`/groups/${g.id}/leave`, { method: 'POST' }); S.group = null; loadGroups(); };
  }
  loadBoard();
}
const weekCount = p => weekMonSun(p.week).reduce((a, d) => a + (d.morning ? 1 : 0) + (d.evening ? 1 : 0), 0);
async function loadBoard() {
  const target = $('#board'), version = S.routeVersion, group = S.group;
  const { people } = S.group ? await api(`/groups/${S.group}`) : await api('/dashboard');
  if (!target?.isConnected || version !== S.routeVersion || group !== S.group) return;
  const medals = ['🥇', '🥈', '🥉'];
  if (S.sort === 'week') people.sort((a, b) => weekCount(b) - weekCount(a) || b.streak - a.streak);
  const champ = people.length > 1 && weekCount(people.reduce((a, b) => weekCount(b) > weekCount(a) ? b : a)) > 0 ? people.reduce((a, b) => weekCount(b) > weekCount(a) ? b : a).id : null;
  if (people.length === 1) { $('#board').innerHTML = boardRow(people[0], 0, medals, champ) + `<div class="empty">لسّا ما ${S.group ? 'انضمّ حدا للمجموعة' : 'ضفت حدا'} 🙂<br>شارك الكود لتشوفوا مين ملتزم وتذكّروا بعض.</div>`; }
  else $('#board').innerHTML = people.map((p, i) => boardRow(p, i, medals, champ)).join('');
  app.querySelectorAll('[data-nudge]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try { const r = await api(`/friends/${b.dataset.nudge}/nudge`, { method: 'POST', body: {} }); toast(r.delivered ? 'وصلو التذكير 💌' : 'انبعت — بس صاحبك ما مفعّل الإشعارات'); }
    catch (e) { toast(e.message); b.disabled = false; }
  });
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('أكيد بدك تشيلو من أصحابك؟')) return; await api(`/friends/${b.dataset.del}`, { method: 'DELETE' }); loadBoard(); });
}
function boardRow(p, i, medals, champ) {
  const pending = !p.today.morning || !p.today.evening;
  const wk = weekCount(p), bdg = myBadges(p).slice(-3).map(b => b.e).join('');
  const showMedal = S.sort === 'week' ? wk > 0 : p.streak > 0;
  return `<div class="p">
    <div class="av">${esc(p.name.trim()[0] || '؟')}${medals[i] && showMedal ? `<span class="rank">${medals[i]}</span>` : ''}</div>
    <div class="info">
      <div class="nm">${esc(p.name)} ${p.me ? '<small>(إنت)</small>' : ''} ${champ === p.id ? '<span class="champ">🏆 بطل الأسبوع</span>' : ''}</div>
      <div class="meta"><span>🔥 ${p.streak} يوم</span><span>📅 ${wk.toLocaleString('ar-EG')}/١٤</span><span>📈 ${p.pct30}%</span>${bdg ? `<span>${bdg}</span>` : ''}</div>
      <div class="today"><span class="pill ${p.today.morning ? 'y' : 'n'}">☀️ ${p.today.morning ? 'قرا' : 'لسّا'}</span><span class="pill ${p.today.evening ? 'y' : 'n'}">🌙 ${p.today.evening ? 'قرا' : 'لسّا'}</span></div>
      ${weekHtml(p.week)}
    </div>
    ${p.me ? '' : `<div style="display:flex;flex-direction:column;gap:6px">${pending ? `<button class="btn sm gold" data-nudge="${p.id}">ذكّرو 💌</button>` : `<span style="font-size:22px;text-align:center">🌟</span>`}${S.group ? '' : `<button class="btn sm ghost" style="padding:4px 8px;font-size:12px" data-del="${p.id}">شيل</button>`}</div>`}
  </div>`;
}

// ============ الإعدادات ============
async function renderSettings() {
  const u = S.user, version = S.routeVersion; const on = await withTimeout(pushOn(), 1500);
  if (version !== S.routeVersion || !S.user) return;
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
    <h2 class="sec">🔔 تذكيرات إضافية</h2>
    <div class="card">
      <div class="sw"><div><b>⏳ قبل الصلاة</b><div style="font-size:13px;color:var(--muted)">إشعار قبل الأذان</div></div><select class="in" id="pBefore" style="width:auto">${[0, 5, 10, 15, 20, 30].map(m => `<option value="${m}" ${P().before == m ? 'selected' : ''}>${m ? m.toLocaleString('ar-EG') + ' د' : 'لا'}</option>`).join('')}</select></div>
      <div class="sw"><div><b>🕌 أذكار بعد الصلاة</b><div style="font-size:13px;color:var(--muted)">تذكير بعد كل صلاة بربع ساعة</div></div><input type="checkbox" class="tg" id="pAfter" ${P().after_prayer ? 'checked' : ''}></div>
      <div class="sw"><div><b>😴 أذكار النوم</b><div style="font-size:13px;color:var(--muted)">كل ليلة بالوقت يلّي بتختارو</div></div><div style="display:flex;gap:8px;align-items:center"><input type="time" class="in" id="pSleepT" value="${esc(P().sleep || '22:30')}" style="width:auto;padding:8px" ${P().sleep ? '' : 'disabled'}><input type="checkbox" class="tg" id="pSleep" ${P().sleep ? 'checked' : ''}></div></div>
      <div class="sw"><div><b>📖 يوم الجمعة</b><div style="font-size:13px;color:var(--muted)">الكهف، الصلاة على النبي ﷺ، ساعة الاستجابة</div></div><input type="checkbox" class="tg" id="pFri" ${P().friday ? 'checked' : ''}></div>
      <div class="sw"><div><b>🌙 صيام السنّة</b><div style="font-size:13px;color:var(--muted)">الليلة يلّي قبل الاثنين والخميس والأيام البيض</div></div><input type="checkbox" class="tg" id="pFast" ${P().fasting ? 'checked' : ''}></div>
    </div>
    <h2 class="sec">🕐 تعديل المواقيت</h2>
    <div class="card">
      <div style="font-size:13px;color:var(--muted);margin-bottom:6px">إذا المواقيت مختلفة شوي عن مسجد منطقتك، زيد أو نقّص دقايق لكل صلاة:</div>
      ${PRAYERS5.map(([k, n]) => `<div class="sw"><b>${n}</b><div class="stepper"><button data-adj="${k}" data-d="-1">−</button><span id="adj-${k}">${(+P().adj[k] || 0).toLocaleString('ar-EG')}</span><button data-adj="${k}" data-d="1">+</button></div></div>`).join('')}
    </div>
    <h2 class="sec">🎨 الشكل</h2>
    <div class="card">
      <div class="sw"><b>الوضع</b><select class="in" id="lTheme" style="width:auto">${[['auto', 'تلقائي (متل التلفون)'], ['light', 'فاتح ☀️'], ['dark', 'ليلي 🌙']].map(([v, t]) => `<option value="${v}" ${(localStorage.getItem('theme') || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="sw"><b>حجم خط الأذكار</b><div class="stepper"><button id="fsM">ا−</button><span id="fsV">${(+localStorage.getItem('fs') || 21).toLocaleString('ar-EG')}</span><button id="fsP">ا+</button></div></div>
      <div class="dk" style="cursor:default;margin:8px 0 0"><div class="tx">سبحان الله وبحمده، سبحان الله العظيم</div></div>
    </div>
    <h2 class="sec">🔑 كلمة السر</h2>
    <div class="card"><form class="inrow" id="pwF" style="margin-top:0"><input class="in" name="pw" type="password" placeholder="كلمة سر جديدة" minlength="6" required dir="ltr" autocomplete="new-password"><button class="btn">غيّر</button></form></div>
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
  // --- التذكيرات الإضافية ---
  const sp = async (patch, msg = 'انحفظ ✓') => { try { await savePrefs(patch); toast(msg); if (NATIVE) renderInbox(); } catch (e) { toast(e.message); } };
  $('#pBefore').onchange = e => sp({ before: +e.target.value });
  $('#pAfter').onchange = e => sp({ after_prayer: e.target.checked });
  $('#pFri').onchange = e => sp({ friday: e.target.checked });
  $('#pFast').onchange = e => sp({ fasting: e.target.checked });
  $('#pSleep').onchange = e => { $('#pSleepT').disabled = !e.target.checked; sp({ sleep: e.target.checked ? $('#pSleepT').value || '22:30' : null }); };
  $('#pSleepT').onchange = e => { if ($('#pSleep').checked) sp({ sleep: e.target.value }); };
  // --- تعديل المواقيت ---
  let adjTimer;
  app.querySelectorAll('[data-adj]').forEach(b => b.onclick = () => {
    const adj = { ...P().adj }, k = b.dataset.adj;
    adj[k] = Math.max(-30, Math.min(30, (+adj[k] || 0) + +b.dataset.d));
    S.user.prefs = { ...P(), adj }; $('#adj-' + k).textContent = adj[k].toLocaleString('ar-EG');
    clearTimeout(adjTimer); adjTimer = setTimeout(() => sp({ adj }, 'تعدّلت المواقيت ✓'), 700);
  });
  // --- الشكل ---
  $('#lTheme').onchange = e => { localStorage.setItem('theme', e.target.value); applyLook(); };
  const fs = d => { const v = Math.max(15, Math.min(32, (+localStorage.getItem('fs') || 21) + d)); localStorage.setItem('fs', v); $('#fsV').textContent = v.toLocaleString('ar-EG'); applyLook(); };
  $('#fsM').onclick = () => fs(-1); $('#fsP').onclick = () => fs(1);
  // --- كلمة السر ---
  $('#pwF').onsubmit = async e => { e.preventDefault(); const r = await sb.auth.updateUser({ password: e.target.pw.value }); if (r.error) return toast(authMsg(r.error)); e.target.reset(); toast('تغيّرت كلمة السر ✓'); };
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
async function refreshHome() {
  if (!navigator.onLine || S.localOnly || !S.token || S.meFlight || Date.now() - (S.meFetched || 0) < 300000) return;
  const account = S.uid, version = S.dataVersion, routeVersion = S.routeVersion, flight = {};
  S.meFlight = flight; S.meFetched = Date.now();
  try {
    const r = await api('/me');
    if (S.uid !== account || S.dataVersion !== version || !r.user) return;
    S.user = r.user; S.stats = r.stats; alignStatsDay(); applyQueuedStats(); cacheMe();
    if (S.routeVersion === routeVersion && (location.hash || '#home') === '#home') {
      const top = window.scrollY; renderHome(); scrollTo(0, top);
    }
  } catch (e) { if (!e.offline && S.uid === account) console.error('home refresh', e); }
  finally { if (S.meFlight === flight) S.meFlight = null; }
}
async function route() {
  if (!S.user) return;
  window.__booted = true;
  $('#nav').classList.remove('hidden'); document.body.classList.remove('kb');
  S.routeVersion = (S.routeVersion || 0) + 1;
  alignStatsDay();
  const h = location.hash.slice(1) || 'home';
  const tab = h === 'garden' ? 'home' : h.startsWith('read') ? 'read' : (h.startsWith('quran') || h.startsWith('tasmee3')) ? 'quran' : h;
  if (S.qio) { S.qio.disconnect(); S.qio = null; }
  if (!h.startsWith('tasmee3') && typeof TS !== 'undefined' && TS.on) tsStop();
  S.qsn = 0;
  if (h !== 'qibla' && S.qh) { removeEventListener('deviceorientationabsolute', S.qh); removeEventListener('deviceorientation', S.qh); S.qh = null; }
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  clearInterval(S.timer); scrollTo(0, 0);
  try {
    if (S.recovery) return renderRecovery();
    if (h === 'garden') return Garden.render();
    if (h.startsWith('read-') && KINDS[h.slice(5)]) return renderReader(h.slice(5));
    if (h === 'tasbih') return renderTasbih();
    let qm;
    if ((qm = h.match(/^tasmee3p-(\d+)$/))) return await renderTasmee3(0, 0, +qm[1]);
    if (h === 'quran') return await renderQuran();
    if ((qm = h.match(/^quran-(\d+)(?:-(\d+))?$/))) return await renderSurah(+qm[1], +(qm[2] || 1));
    if ((qm = h.match(/^tasmee3(?:-(\d+)-(\d+))?$/))) return await renderTasmee3(qm[1] ? +qm[1] : 0, +(qm[2] || 1));
    if (h === 'qibla') return renderQibla();
    if ((h === 'friends' || h === 'settings') && !navigator.onLine) return renderNeedNet(h === 'friends' ? '🤝 الأصحاب' : '⚙️ الإعدادات');
    if (h === 'friends') return await renderFriends();
    if (h === 'settings') return await renderSettings();
    renderHome();
    refreshHome();
  } catch (e) { if (e.offline && (h === 'friends' || h === 'settings')) return renderNeedNet(h === 'friends' ? '🤝 الأصحاب' : '⚙️ الإعدادات'); toast(e.message); }
}
function renderNeedNet(title) {
  app.innerHTML = `<div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>${title}</h1></div></div>
  <div class="wrap pull"><div class="card empty">📶 هالصفحة بدها نت<br>بس الأذكار ومواقيت الصلاة شغّالين بلا نت.<br><br><a class="btn" href="#read-morning">افتح الأذكار</a></div></div>`;
}
addEventListener('hashchange', route);
// الشريط تحت: بيتخبّى بس وقت الكيبورد مفتوح فعلاً وعم تكتب. أيّ شي تاني (قوائم الاختيار، الأزرار،
// سكّرت الكيبورد بزرّ الرجوع…) بيرجع يبيّن لحالو.
const isTyping = el => !!(el && el.matches && el.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit]):not([type=reset]):not([type=color]):not([type=file])'));
let kbMaxH = 0;
function kbCheck() {
  const h = window.visualViewport ? visualViewport.height : innerHeight;
  if (h > kbMaxH) kbMaxH = h;
  document.body.classList.toggle('kb', isTyping(document.activeElement) && h < kbMaxH * 0.8);
}
document.addEventListener('focusin', () => { kbCheck(); setTimeout(kbCheck, 350); });
document.addEventListener('focusout', () => setTimeout(kbCheck, 120));
if (window.visualViewport) visualViewport.addEventListener('resize', kbCheck);
addEventListener('resize', kbCheck);
addEventListener('orientationchange', () => { kbMaxH = 0; setTimeout(kbCheck, 400); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.deferredInstall = e; if ((location.hash || '#home') === '#home' && $('#banners')) renderBanners(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) { checkUpdate(); if ((location.hash || '#home') === '#home') route(); } });

function offlineStatusHtml() {
  if (NATIVE) return '';
  if (S.offlineShell === 'ready') return '✓ ملفات القراءة والحديقة محفوظة للاستخدام بلا نت';
  if (S.offlineShell === 'failed') return '⚠ ما اكتمل حفظ الملفات بلا نت. افتح التطبيق مع النت وأعد تحميله.';
  return 'عم نجهّز ملفات القراءة للاستخدام بلا نت…';
}
function setOfflineShell(status) {
  S.offlineShell = status;
  const el = $('#offlineStatus'); if (el) el.innerHTML = offlineStatusHtml();
}
async function registerOfflineShell() {
  if (NATIVE || S.shellRegistering) return;
  if (!('serviceWorker' in navigator)) { setOfflineShell('failed'); return; }
  S.shellRegistering = true; setOfflineShell('saving');
  try {
    const reg = await networkDeadline(navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }), 12000);
    const check = worker => {
      if (!worker) return;
      const channel = new MessageChannel();
      const timeout = setTimeout(() => { channel.port1.close(); setOfflineShell('failed'); }, 4000);
      channel.port1.onmessage = e => {
        clearTimeout(timeout); channel.port1.close();
        setOfflineShell(e.data?.ready && e.data?.version === 'thikr-v12-sequential-plots' ? 'ready' : 'failed');
      };
      worker.postMessage({ type: 'OFFLINE_STATUS' }, [channel.port2]);
    };
    const watch = worker => {
      if (!worker) return;
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') check(worker);
        else if (worker.state === 'redundant') setOfflineShell('failed');
      });
      if (worker.state === 'activated') check(worker);
    };
    if (reg.installing || reg.waiting) watch(reg.installing || reg.waiting);
    else check(reg.active);
    reg.addEventListener('updatefound', () => { setOfflineShell('saving'); watch(reg.installing); });
  } catch (e) { setOfflineShell('failed'); console.error('offline setup', e); }
  finally { S.shellRegistering = false; }
}
// Unlike an auth refresh, opening already saved reading content must not wait on
// the network. A cached account is local-only until the SDK confirms its session.
function restoreLocalAccount() {
  const c = cachedMe(); if (!c) return false;
  Object.assign(S, { uid: c.uid, email: c.email || '', user: c.user, stats: c.stats, token: null, localOnly: true, meFetched: 0 });
  migrateAccountStorage(); Garden.init(S.uid); applyQueuedStats(); $('#nav').classList.remove('hidden'); route();
  return true;
}
function networkDeadline(promise, ms = 8000) {
  let timeout;
  return Promise.race([promise, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Offline()), ms); })]).finally(() => clearTimeout(timeout));
}
function renderOfflineStart() {
  window.__booted = true; $('#nav').classList.add('hidden');
  app.innerHTML = '<div class="auth"><div class="wrap"><div class="card empty">📶 ما في حساب محفوظ على هالجهاز بعد.<br>افتح التطبيق وسجّل دخول مرّة مع النت، واستنّى علامة «محفوظة للاستخدام بلا نت».<br><br><button class="btn" id="offlineRetry">حاول من جديد</button></div></div></div>';
  $('#offlineRetry').onclick = boot;
}
function migrateAccountStorage() {
  // Preserve this installation's old local progress only for its known owner.
  try {
    const c = JSON.parse(localStorage.getItem('cache:me') || 'null');
    if (!localStorage.getItem('account-storage-owner') && (c?.uid || c?.user?.id) === S.uid) {
      for (const k of Object.keys(localStorage)) if (/^(queue|tasbih|q:.+|prog:[^:]+:\d{4}-\d{2}-\d{2}|xdone:[^:]+:\d{4}-\d{2}-\d{2})$/.test(k) && !localStorage.getItem(accountKey(k))) localStorage.setItem(accountKey(k), localStorage.getItem(k));
      localStorage.setItem('account-storage-owner', S.uid);
    }
  } catch {}
}
async function boot() {
  const attempt = S.bootVersion = (S.bootVersion || 0) + 1;
  registerOfflineShell();
  if (!S.nativeStarted) { S.nativeStarted = true; withTimeout(nativeInit(), 6000); }
  const restored = restoreLocalAccount();
  if (restored) { migrateAccountStorage(); setTimeout(() => { if (S.bootVersion === attempt) nativeSchedule(); }, 0); }
  if (!navigator.onLine) { if (!restored) renderOfflineStart(); return; }
  if (!sb || !CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('XXXX')) {
    if (restored) return;
    window.__booted = true; app.innerHTML = '<div class="auth"><div class="wrap"><div class="card empty">⚙️ تأكّد من وجود config.js ومكتبات vendor ومعلومات Supabase قبل نشر التطبيق.</div></div></div>'; return;
  }
  try {
    const auth = await networkDeadline(sb.auth.getSession());
    if (S.bootVersion !== attempt) return;
    if (auth.error) throw auth.error;
    const session = auth.data?.session;
    if (!session) { logout(); return; }
    const account = session.user.id, previousAccount = S.user?.id || S.uid;
    if (previousAccount && previousAccount !== account) {
      Garden.reset(); S.user = null; S.stats = null; clearInterval(S.timer); S.qio?.disconnect();
      S.routeVersion = (S.routeVersion || 0) + 1;
      $('#nav').classList.add('hidden'); app.innerHTML = '<div class="empty">عم نحمّل حسابك…</div>';
    }
    S.token = session.access_token; S.uid = account; S.email = session.user.email || ''; S.localOnly = false;
    try { localStorage.setItem('offline:owner', account); } catch {}
    migrateAccountStorage();
    const version = S.dataVersion, routeVersion = S.routeVersion;
    let r;
    try { r = await networkDeadline(api('/me')); }
    catch (e) {
      // Keep only the same account's saved reading view. No fallback across users.
      if (S.bootVersion !== attempt || S.uid !== account) return;
      if (!S.user || previousAccount !== account) throw e;
      if (!isNetErr(e) && !e.offline) throw e;
      S.localOnly = true; return;
    }
    if (S.bootVersion !== attempt || S.uid !== account) return;
    if (!r.user || (r.user.id && r.user.id !== account)) throw new Error('ما لقينا حسابك');
    S.user = r.user;
    if (!S.stats || S.dataVersion === version) S.stats = r.stats;
    S.meFetched = Date.now(); applyQueuedStats(); cacheMe();
    Garden.init(S.uid);
    Garden.resumeSync();
    $('#nav').classList.remove('hidden');
    const inv = new URLSearchParams(location.search).get('invite') || localStorage.getItem('invite');
    if (location.search) history.replaceState(null, '', location.pathname + (location.hash || '#home'));
    // Do not jump back or reset a reader that was used while auth was refreshing.
    if (!restored || previousAccount !== account || (S.routeVersion === routeVersion && (location.hash || '#home') === '#home')) route();
    withTimeout(takeWidgetCompletions(), 4000);
    flushQueue();
    setTimeout(() => { if (S.uid === account) nativeSchedule(); }, 0);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz !== S.user.tz) api('/me', { method: 'PUT', body: { tz } }).then(x => { if (S.uid === account) { S.user = x.user; cacheMe(); } }).catch(() => {});
    if (inv) { localStorage.removeItem('invite'); api('/friends', { method: 'POST', body: { code: inv } }).then(x => toast(`انضاف ${x.friend.name} ✓`)).catch(() => {}); }
    checkUpdate();
  } catch (e) {
    if (S.bootVersion !== attempt) return;
    if (restored && S.user && cachedMe(S.uid) && (isNetErr(e) || e.offline)) { S.localOnly = true; return; }
    window.__booted = true; app.innerHTML = `<div class="auth"><div class="wrap"><div class="card empty">📶 ${esc(e.message)}<br><br><button class="btn" onclick="location.reload()">جرّب مرّة تانية</button> <button class="btn ghost" id="lo">خروج</button></div></div></div>`; const lo = $('#lo'); if (lo) lo.onclick = logout;
  }
}
sb?.auth.onAuthStateChange((ev, session) => {
  if (session) {
    // Record the selected identity before its profile arrives, preventing a stale
    // previous-account profile from being used during a later offline launch.
    try { localStorage.setItem('offline:owner', session.user.id); } catch {}
    if (!S.localOnly || S.uid === session.user.id) { S.token = session.access_token; S.uid = session.user.id; }
  }
  if (ev === 'PASSWORD_RECOVERY') { S.recovery = true; setTimeout(renderRecovery, 0); }
});
boot();

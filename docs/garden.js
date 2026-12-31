// حديقة ذِكر: رسم محلّي، وتقدّم محفوظ لكل حساب. لا طلبات شبكة عند العدّ.
(function (root) {
  'use strict';
  const SYNC_MS = 120000;
  const MAX = 1000000000;
  const num = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const blank = () => ({ version: 1, quran: 0, dhikr: 0, otherQuran: 0, otherDhikr: 0, days: {}, dirty: false, synced: 0, night: false });
  function normalize(value) {
    const s = { ...blank(), ...(value && typeof value === 'object' ? value : {}) };
    for (const k of ['quran', 'dhikr', 'otherQuran', 'otherDhikr', 'synced']) s[k] = num(s[k]);
    s.quran = Math.min(s.quran, MAX); s.dhikr = Math.min(s.dhikr, MAX);
    // Timestamps are larger than activity counters.
    s.synced = Number.isSafeInteger(value?.synced) && value.synced > 0 ? value.synced : 0;
    s.days = s.days && typeof s.days === 'object' && !Array.isArray(s.days) ? s.days : {};
    return s;
  }
  function dayState(s, day) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const keys = Object.keys(s.days).sort();
    // Old widget retries must not recreate a pruned day's rewards.
    if (keys.length >= 31 && day < keys[keys.length - 31]) return null;
    if (!s.days[day] || typeof s.days[day] !== 'object') s.days[day] = { q: '', d: {} };
    for (const key of Object.keys(s.days).sort().slice(0, -31)) delete s.days[key];
    const d = s.days[day];
    if (typeof d.q !== 'string' || !/^[0-9a-f]{0,1559}$/.test(d.q)) d.q = '';
    if (!d.d || typeof d.d !== 'object') d.d = {};
    return d;
  }
  function creditQuran(s, day, from, to) {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > 6236 || to < from) return 0;
    const d = dayState(s, day); if (!d) return 0;
    // Four ayahs per hexadecimal digit: at most 1.6 KB/day, even for a full khatma.
    const bits = d.q.padEnd(1559, '0').split('').map(ch => parseInt(ch, 16)); let added = 0;
    for (let a = from; a <= to; a++) {
      const i = Math.floor((a - 1) / 4), mask = 1 << ((a - 1) % 4);
      if (!(bits[i] & mask)) { bits[i] |= mask; added++; }
    }
    d.q = bits.map(b => b.toString(16)).join('');
    s.quran = Math.min(MAX, s.quran + added);
    if (added) s.dirty = true;
    return added;
  }
  function creditDhikr(s, day, kind, completed) {
    if (!['morning', 'evening', 'prayer', 'sleep', 'wake'].includes(kind)) return 0;
    const d = dayState(s, day); if (!d) return 0;
    const previous = num(d.d[kind]), next = Math.max(previous, Math.min(MAX, num(completed)));
    d.d[kind] = next;
    s.dhikr = Math.min(MAX, s.dhikr + next - previous);
    if (next > previous) s.dirty = true;
    return next - previous;
  }
  const milestones = [
    { at: 0, name: 'بذرة البداية', icon: '🌱', detail: 'لكل رحلة بذرة' },
    { at: 12, name: 'أوّل شجرة', icon: '🌳', detail: 'أغصان جديدة وحياة' },
    { at: 90, name: 'البيت الأوّل', icon: '🏡', detail: 'صار لحديقتك بيت' },
    { at: 240, name: 'عين الميّ', icon: '⛲', detail: 'ركن هادئ بين الشجر' },
    { at: 600, name: 'جسر الوصل', icon: '🌉', detail: 'الضفتان صاروا أقرب' },
    { at: 1200, name: 'ركن السكينة', icon: '🏛️', detail: 'قبّة بين البيوت' },
    { at: 2400, name: 'قرية مزهرة', icon: '🌸', detail: 'ألوان على كل درب' },
    { at: 5000, name: 'مدينة خضراء', icon: '🌿', detail: 'حكاية بتكبر معك' },
  ];
  function metrics(s) {
    const quran = num(s.quran) + num(s.otherQuran), dhikr = num(s.dhikr) + num(s.otherDhikr);
    const points = quran * 3 + Math.floor(dhikr / 5);
    const stage = milestones.filter(m => points >= m.at).at(-1);
    const next = milestones.find(m => points < m.at) || { at: 5000 + (Math.floor((points - 5000) / 1000) + 1) * 1000, name: 'حيّ جديد', icon: '🏘️' };
    const start = points >= 5000 ? next.at - 1000 : stage.at;
    return { quran, dhikr, points, stage, next, progress: Math.min(100, Math.floor((points - start) / (next.at - start) * 100)), trees: Math.floor(points / 12), houses: Math.floor(points / 90) };
  }
  // Seeded variation is visual only; no generated images or assets are stored remotely.
  function seedOf(id) { let n = 0; for (const ch of id) n = (Math.imul(n, 31) + ch.charCodeAt(0)) >>> 0; return n; }
  function scene(s, id, compact = false) {
    const m = metrics(s), seed = seedOf(id), night = !!s.night;
    const roof = ['#b87555', '#77999a', '#a38cba', '#c39557'][seed % 4];
    const trees = Math.min(40, m.trees), houses = Math.min(14, m.houses);
    let objects = [];
    const tree = (x, y, k) => `<g transform="translate(${x} ${y})"><ellipse cy="4" rx="14" ry="5" fill="#265f45" opacity=".14"/><path d="M0 2V-30" stroke="#997656" stroke-width="4" stroke-linecap="round"/>${k % 3 === 0 ? '<path d="M0-57L-15-25H-10L-18-12H18L10-25H15Z" fill="#347b63"/><path d="M0-57V-12H18L10-25H15Z" fill="#24644f"/>' : `<ellipse cy="-30" rx="18" ry="23" fill="${k % 3 === 1 ? '#79a86a' : '#4f9270'}"/><ellipse cx="-5" cy="-36" rx="10" ry="13" fill="#fff" opacity=".12"/>${m.points >= 2400 ? '<circle cx="-8" cy="-32" r="3" fill="#f4d1bd"/><circle cx="7" cy="-39" r="3" fill="#f4d1bd"/>' : ''}`}</g>`;
    const house = (x, y, k) => `<g transform="translate(${x} ${y})"><ellipse cy="5" rx="26" ry="8" fill="#265f45" opacity=".14"/><path d="M-19-29L0-20V7L-19-2Z" fill="#e2cba8"/><path d="M0-20L22-30V-3L0 7Z" fill="#fbefd5"/><path d="M-25-29L-4-47L27-31L0-18Z" fill="${roof}"/><path d="M-4-47L27-31L0-18L-10-33Z" fill="#fff" opacity=".12"/><path d="M7 4V-9Q11-16 15-12V0" fill="#8a735c"/><path d="M-13-23V-15L-6-12V-20Z" fill="${night ? '#ffdb87' : '#8ab6b0'}"/><path d="M11-25V-19L17-22V-28Z" fill="${night ? '#ffdb87' : '#8ab6b0'}"/>${k % 2 ? '<path d="M-12-40V-51H-6V-43" fill="#c9b18f"/>' : ''}</g>`;
    const houseSites = [[238,178],[294,187],[345,213],[397,235],[267,230],[324,257],[376,287],[224,273],[290,306],[183,232],[432,267],[202,315],[348,329],[143,271]];
    for (let i = 0; i < houses; i++) { const [x,y] = houseSites[i]; objects.push({ y, svg: house(x, y, i) }); }
    for (let i = 0; i < trees; i++) {
      const row = Math.floor(i / 10), col = i % 10;
      const x = 100 + col * 36 + ((seed + i * 7) % 13), y = 177 + row * 51 + Math.abs(col - 4) * 4;
      if (houseSites.slice(0, houses).some(([hx,hy]) => Math.abs(hx-x) < 29 && Math.abs(hy-y) < 33)) continue;
      objects.push({ y, svg: tree(x, y, i + seed) });
    }
    if (m.points < 12) objects.push({ y: 240, svg: '<g transform="translate(274 235)"><ellipse cy="6" rx="18" ry="6" fill="#6e9360" opacity=".25"/><path d="M0 6V-15" stroke="#497e55" stroke-width="3"/><path d="M0-6Q-25-5-19-24Q1-25 0-6M0-12Q0-33 19-28Q21-9 0-12" fill="#75a763"/></g>' });
    if (m.points >= 240) objects.push({ y: 262, svg: '<g transform="translate(245 250)"><ellipse cy="10" rx="22" ry="11" fill="#d4c7a6"/><ellipse cy="6" rx="17" ry="7" fill="#87c9c4"/><path d="M0 4V-15" stroke="#eadfc2" stroke-width="7"/><ellipse cy="-16" rx="12" ry="5" fill="#efe5cd"/><path d="M-8-15Q-18-11-13 2M8-15Q18-11 13 2" fill="none" stroke="#c8eeee" stroke-width="2"/></g>' });
    if (m.points >= 1200) objects.push({ y: 208, svg: '<g transform="translate(183 190)"><path d="M-24-21V14L0 25L24 12V-22" fill="#f6e5c4"/><path d="M-29-23Q-23-57 0-59Q25-57 29-23Z" fill="#64a698"/><path d="M-32-22L0-8L33-23" fill="none" stroke="#397b70" stroke-width="5"/><path d="M-3 24V5Q4-8 11 3V19" fill="#a1beb1"/><path d="M0-59V-68" stroke="#b7a361" stroke-width="3"/></g>' });
    objects.sort((a,b) => a.y-b.y);
    return `<svg class="garden-scene${compact ? ' compact' : ''}" viewBox="0 0 560 400" role="img" aria-label="حديقتك: ${m.trees} شجرة و${m.houses} بيت، ${m.stage.name}" xmlns="http://www.w3.org/2000/svg">
      <rect width="560" height="400" rx="24" fill="${night ? '#1c3447' : '#e8f1ee'}"/>
      <circle cx="448" cy="69" r="26" fill="${night ? '#f6e9b9' : '#f2dba3'}"/>${night ? '<circle cx="459" cy="60" r="23" fill="#1c3447"/><g fill="#f5e4b5"><circle cx="100" cy="48" r="2"/><circle cx="220" cy="80" r="2"/><circle cx="349" cy="38" r="2"/><circle cx="477" cy="130" r="2"/></g>' : ''}
      <g class="garden-cloud" fill="${night ? '#516b79' : '#fff'}" opacity=".65"><path d="M74 91Q70 76 86 76Q92 55 112 65Q130 59 137 78Q157 76 158 91Z"/><path d="M320 114Q310 103 326 99Q330 79 350 86Q367 82 371 100Q389 99 389 114Z"/></g>
      <path d="M0 180Q82 119 177 165Q263 106 357 157Q464 118 560 167V400H0Z" fill="${night ? '#304f54' : '#d9e7dc'}"/>
      <ellipse cx="280" cy="355" rx="220" ry="27" fill="#173d36" opacity=".12"/>
      <path d="M57 252Q81 179 224 153Q367 129 475 220Q519 262 468 316Q401 378 244 369Q109 361 65 300Z" fill="#8ba27b"/>
      <path d="M57 240Q81 167 224 141Q367 117 475 208Q519 250 468 304Q401 366 244 357Q109 349 65 288Z" fill="${night ? '#638b79' : '#b9ce98'}"/>
      <path d="M64 255Q161 280 220 224T428 235" fill="none" stroke="#dce1b8" stroke-width="17" stroke-linecap="round"/>
      <path d="M123 179Q185 216 153 257Q128 300 187 345" fill="none" stroke="#7cbbbc" stroke-width="24"/>
      <path d="M122 179Q184 216 152 257Q127 300 186 345" fill="none" stroke="#b9e4df" stroke-width="13"/>
      <path d="M147 210l8 5m-13 63l9 5m15 44l8 5" fill="none" stroke="#e7f6e9" stroke-width="3" stroke-linecap="round"/>
      ${m.points >= 600 ? '<g transform="translate(152 258) rotate(-12)"><path d="M-30 5Q0-14 30 5V15Q0-3-30 15Z" fill="#b38d66"/><path d="M-30-1Q0-20 30-1M-30 12V-7M-15 4V-15M0 1V-18M15 4V-15M30 12V-7" fill="none" stroke="#f2dfb7" stroke-width="3"/></g>' : ''}
      <g fill="#8da975" opacity=".7"><ellipse cx="393" cy="324" rx="22" ry="8"/><ellipse cx="95" cy="260" rx="13" ry="6"/><ellipse cx="318" cy="160" rx="13" ry="5"/></g>
      ${objects.map(o => o.svg).join('')}
      <g fill="${m.points >= 2400 ? '#f6c1ab' : '#f5ebbd'}"><circle cx="207" cy="327" r="3"/><circle cx="214" cy="322" r="3"/><circle cx="430" cy="290" r="3"/><circle cx="439" cy="296" r="3"/><circle cx="111" cy="238" r="3"/></g>
      <path d="M265 85q7-8 14 0q7-8 14 0" fill="none" stroke="${night ? '#a8c1c0' : '#78958b'}" stroke-width="2" stroke-linecap="round"/>
    </svg>`;
  }

  // Pure functions are also used by the dependency-free regression tests.
  if (typeof module !== 'undefined' && module.exports) module.exports = { blank, normalize, creditQuran, creditDhikr, metrics, scene, SYNC_MS };
  if (!root?.document) return;
  let uid = null, state = blank(), device = null, timer = null, inflight = null, lastAttempt = 0, unavailable = false, storageWarned = false;
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { if (!storageWarned) { storageWarned = true; toast('مساحة الحفظ ممتلئة؛ خلّي التطبيق مفتوح ليتزامن تقدّم الحديقة'); } return false; } };
  const key = () => 'garden:v1:' + uid;
  const n = value => value.toLocaleString('ar-EG');
  function persist() { if (uid) write(key(), state); }
  function absorbStored() {
    const saved = normalize(read(key()));
    if (saved.quran >= state.quran && saved.dhikr >= state.dhikr) {
      const night = state.night;
      Object.assign(state, saved); state.night = night;
    }
  }
  function refreshView() {
    if ((location.hash || '#home') === '#garden') render();
    else { const card = document.getElementById('homeGarden'); if (card) card.outerHTML = homeCard(); }
  }
  const locked = (account, work) => navigator.locks?.request ? navigator.locks.request('thikr-garden:' + account, work) : Promise.resolve().then(work);
  function mutate(change) {
    const account = uid;
    if (!account) return Promise.resolve(0);
    const work = () => {
      if (uid !== account) return 0;
      absorbStored();
      const added = change(state);
      if (added) { changed(); refreshView(); }
      return added;
    };
    // Browsers serialize tabs sharing one installation/device counter.
    return locked(account, work)
      .catch(e => { console.error('garden save', e); toast('تعذّر حفظ تقدّم الحديقة، جرّب مرّة تانية'); return 0; });
  }
  function status() { return unavailable === '54000' ? 'محفوظة على هالجهاز · وصلت لحدّ الأجهزة بالمزامنة' : unavailable ? 'محفوظة على هالجهاز · المزامنة بحاجة لتفعيل' : state.dirty ? 'محفوظة على هالجهاز · بانتظار المزامنة' : state.synced ? 'تقدّمك محفوظ بحسابك' : 'حديقتك جاهزة لتنمو'; }
  function paintStatus() { const el = document.getElementById('gardenSync'); if (el) el.textContent = status(); }
  function schedule() {
    if (!uid || !state.dirty || unavailable || timer) return;
    timer = setTimeout(() => { timer = null; sync(); }, Math.max(SYNC_MS, lastAttempt + SYNC_MS - Date.now()));
  }
  function changed() { persist(); schedule(); }
  function init(id) {
    if (!id || uid === id) return;
    reset(); uid = id;
    state = normalize(read(key()));
    device = read('garden:device');
    if (typeof device !== 'string' || !/^[0-9a-f-]{36}$/i.test(device)) {
      device = crypto.randomUUID();
      write('garden:device', device);
    }
    // A read/merge at login; subsequent writes only follow actual reading activity.
    sync(true);
  }
  function reset() { clearTimeout(timer); timer = null; uid = null; state = blank(); device = null; inflight = null; lastAttempt = 0; unavailable = false; }
  async function sync(initial = false) {
    if (!uid || !navigator.onLine || !S.token || S.localOnly || unavailable || inflight || (!initial && !state.dirty)) return;
    if (initial && lastAttempt && Date.now() - lastAttempt < SYNC_MS) { schedule(); return; }
    if (!initial && Date.now() - lastAttempt < SYNC_MS) { schedule(); return; }
    const account = uid, current = state, sent = { quran: state.quran, dhikr: state.dhikr };
    const flight = {}; inflight = flight; lastAttempt = Date.now();
    try {
      const { data, error } = await sb.rpc('sync_garden', { device_id: device, quran_total: sent.quran, dhikr_total: sent.dhikr });
      if (account !== uid || current !== state) return;
      if (error) {
        if (['PGRST202', '42883', '54000'].includes(error.code)) unavailable = error.code;
        return;
      }
      if (!data || !Number.isSafeInteger(data.quran) || !Number.isSafeInteger(data.dhikr)) return;
      // The server returns sums and this device's monotonic counters. New taps
      // during the request remain pending; retrying a snapshot cannot duplicate it.
      await locked(account, () => {
        if (account !== uid || current !== state) return;
        absorbStored();
        state.quran = Math.max(state.quran, num(data.device_quran));
        state.dhikr = Math.max(state.dhikr, num(data.device_dhikr));
        state.otherQuran = Math.max(0, data.quran - num(data.device_quran));
        state.otherDhikr = Math.max(0, data.dhikr - num(data.device_dhikr));
        state.synced = Date.now();
        state.dirty = state.quran > num(data.device_quran) || state.dhikr > num(data.device_dhikr);
        persist();
      });
      if (account !== uid || current !== state) return;
      refreshView();
    } catch { /* Local progress remains pending; a later batch retries it. */ }
    finally { if (inflight === flight) { inflight = null; paintStatus(); if (state.dirty && !document.hidden) schedule(); } }
  }
  function homeCard() {
    const m = metrics(state);
    return `<a class="garden-home" id="homeGarden" href="#garden" aria-label="افتح حديقتك، ${m.stage.name}"><div class="garden-home-copy"><span class="garden-eyebrow">مساحة بتكبر معك</span><h2>حديقتك، حكاية خير</h2><p>${m.points ? `${n(m.trees)} شجرة · ${n(m.houses)} بيت` : 'ابدأ بآية… وشوف بذرتك تكبر'}</p><span class="garden-home-link">زور حديقتك <span aria-hidden="true">←</span></span></div><div class="garden-home-art">${scene(state, uid || '', true)}</div></a>`;
  }
  function render() {
    const m = metrics(state);
    app.innerHTML = `<div class="garden-header"><div class="wrap"><a class="garden-back" href="#home">→ الرئيسية</a><span class="garden-eyebrow">قليلٌ دائم، وأثرٌ يكبر</span><h1>حديقة ${esc(S.user.name)}</h1><p>كل آية وذِكر، بيتركوا أثر حلو هون.</p></div></div>
      <div class="wrap garden-page"><div class="garden-canvas"><div class="garden-scene-top"><span class="garden-stage">${m.stage.icon} ${m.stage.name}</span><button id="gardenLight" class="garden-light" aria-label="${state.night ? 'عرض الحديقة بالنهار' : 'عرض الحديقة بالليل'}" aria-pressed="${!!state.night}">${state.night ? '☀ نهار' : '☾ ليل'}</button></div>${scene(state, uid || '')}<div class="garden-caption"><span>جزيرتك الصغيرة، على مهلك</span><span>🌳 ${n(m.trees)} <span class="garden-dot">·</span> 🏡 ${n(m.houses)}</span></div></div>
      <div class="garden-growth card"><div class="garden-next"><div><span class="garden-eyebrow">الفرحة الجاية</span><h2>${m.next.icon} ${m.next.name}</h2></div><span class="garden-remaining">باقي ${n(m.next.at - m.points)} نقطة نمو</span></div><div class="garden-meter" role="progressbar" aria-label="التقدّم للمعلم التالي" aria-valuenow="${m.progress}" aria-valuemin="0" aria-valuemax="100"><i style="width:${m.progress}%"></i></div><p>كل آية بتضيف ٣ نقاط نمو، وكل ٥ أذكار بتضيف نقطة.</p></div>
      <div class="garden-stats"><div><span>📖</span><b>${n(m.quran)}</b><small>آية قرأتها</small></div><div><span>📿</span><b>${n(m.dhikr)}</b><small>ذِكر وتسبيحة</small></div><div><span>🌱</span><b>${n(m.points)}</b><small>نقطة نمو</small></div></div>
      <div class="garden-actions"><a class="btn" href="#quran">📖 اقرأ قرآن</a><a class="btn ghost" href="#read-morning">📿 اقرأ أذكار</a></div>
      <div class="garden-section-title"><h2>من بذرة… لمدينة</h2><span>رحلتك الخاصة</span></div><div class="garden-milestones">${milestones.map(x => `<div class="garden-milestone ${m.points >= x.at ? 'unlocked' : ''}"><span>${x.icon}</span><div><b>${x.name}</b><small>${m.points >= x.at ? x.detail : `عند ${n(x.at)} نقطة نمو`}</small></div><span class="garden-lock" aria-label="${m.points >= x.at ? 'مفتوح' : 'لم يُفتح بعد'}">${m.points >= x.at ? '✓' : '○'}</span></div>`).join('')}</div>
      <details class="garden-help"><summary>كيف بتكبر حديقتي؟</summary><p>بعد قراءة القرآن، افتح «أضف قراءتك للحديقة» بسورة القرآن وحدّد الآيات اللي قرأتها. الآية بتنحسب مرّة باليوم على هالجهاز، وفتح الصفحة لحاله ما بيزيد التقدّم.</p><p>الأذكار بتزيد مع العدّ أو تأكيد إتمام الورد، والسبحة مع كل تسبيحة. التأكيد ما بيحسب الأذكار المعدودة مرّة تانية. بتقدر تكمّل بلا نت، وحديقتك ما بتخسر شي إذا غبت.</p><p>النمو هون تشجيع بصري على الاستمرار، مش مقياس للأجر أو للإيمان. التقدّم بيبدأ من وقت إضافة الحديقة.</p></details><p class="garden-sync" id="gardenSync" role="status">${status()}</p></div>`;
    document.getElementById('gardenLight').onclick = () => {
      const account = uid;
      locked(account, () => { if (account !== uid) return; absorbStored(); state.night = !state.night; persist(); render(); }).catch(console.error);
    };
  }
  root.Garden = {
    init, reset, render, homeCard,
    resumeSync() { sync(true); },
    recordQuran(from, to) { const day = localDay(); return mutate(s => creditQuran(s, day, from, to)); },
    recordDhikr(kind, completed, day = localDay()) { return mutate(s => creditDhikr(s, day, kind, completed)); },
    tasbih() { return mutate(s => { if (s.dhikr === MAX) return 0; s.dhikr++; s.dirty = true; return 1; }); },
  };
  addEventListener('online', () => { if (state.dirty) schedule(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && uid) { absorbStored(); schedule(); refreshView(); } });
  addEventListener('storage', e => { if (uid && e.key === key()) { absorbStored(); refreshView(); } });
})(typeof window !== 'undefined' ? window : null);

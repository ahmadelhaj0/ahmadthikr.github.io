// حديقة ذِكر: رسم محلّي، وتقدّم محفوظ لكل حساب. لا طلبات شبكة عند العدّ.
(function (root) {
  'use strict';
  const SYNC_MS = 120000;
  const MAX = 1000000000000;
  const num = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const blank = () => ({ version: 1, quran: 0, dhikr: 0, otherQuran: 0, otherDhikr: 0, days: {}, dirty: false, synced: 0, night: false });
  function normalize(value) {
    const s = blank();
    for (const k of ['quran', 'dhikr', 'otherQuran', 'otherDhikr']) s[k] = Math.min(MAX,num(value?.[k]));
    s.night = value?.night === true;
    // Timestamps are larger than activity counters.
    s.synced = Number.isSafeInteger(value?.synced) && value.synced > 0 ? value.synced : 0;
    const days=value?.days;
    if(days && typeof days==='object' && !Array.isArray(days)) for(const day of Object.keys(days).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-31)) {
      const v=days[day]; if(!v || typeof v!=='object') continue;
      const d={q:typeof v.q==='string' && /^[0-9a-f]{0,1559}$/.test(v.q)?v.q:'',d:{}};
      for(const k of ['morning','evening','prayer','sleep','wake'])if(num(v.d?.[k]))d.d[k]=Math.min(MAX,num(v.d[k]));
      s.days[day]=d;
    }
    return s;
  }
  function mergeBackup(current, backup) {
    const a=normalize(current),b=normalize(backup);
    for(const k of ['quran','dhikr','otherQuran','otherDhikr'])a[k]=Math.max(a[k],b[k]);
    for(const day of Object.keys(b.days)){
      const x=a.days[day] || {q:'',d:{}},y=b.days[day];
      x.q=Array.from({length:Math.max(x.q.length,y.q.length)},(_,i)=>((parseInt(x.q[i]||'0',16))|(parseInt(y.q[i]||'0',16))).toString(16)).join('');
      for(const k of Object.keys(y.d))x.d[k]=Math.max(x.d[k]||0,y.d[k]);
      a.days[day]=x;
    }
    return normalize(a);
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
  if (typeof module !== 'undefined' && module.exports) module.exports = { blank, normalize, mergeBackup, creditQuran, creditDhikr, metrics, scene, SYNC_MS };
  if (!root?.document) return;
  let uid = null, state = blank(), storageWarned = false, worldView = {}, worldCleanup = null;
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { if (!storageWarned) { storageWarned = true; toast('تعذّر الحفظ على الجهاز؛ صدّر نسخة احتياطية من صفحة الحديقة قبل الإغلاق'); } return false; } };
  const key = () => 'garden:v1:' + uid;
  const n = value => value.toLocaleString('ar-EG');
  function persist() { return uid ? write(key(), state) : false; }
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
  function status() { return storageWarned ? '⚠ تعذّر الحفظ على الجهاز. صدّر نسخة احتياطية الآن.' : 'محفوظة على هالجهاز فقط · الحديقة لا تتصل بـ Supabase'; }
  function changed() { state.dirty = false; persist(); }
  function init(id) {
    if (!id || uid === id) return;
    reset(); uid = id; state = normalize(read(key())); state.dirty = false;
    persist();
  }
  function reset() { worldCleanup?.(); worldCleanup=null; worldView={}; uid = null; state = blank(); storageWarned = false; }
  function homeCard() {
    const m = metrics(state);
    return `<a class="garden-home" id="homeGarden" href="#garden" aria-label="افتح حديقتك، ${m.stage.name}"><div class="garden-home-copy"><span class="garden-eyebrow">مساحة بتكبر معك</span><h2>حديقتك، حكاية خير</h2><p>${m.points ? `${n(m.trees)} شجرة · ${n(m.houses)} بيت` : 'ابدأ بآية… وشوف بذرتك تكبر'}</p><span class="garden-home-link">زور حديقتك <span aria-hidden="true">←</span></span></div><div class="garden-home-art">${scene(state, uid || '', true)}</div></a>`;
  }
  function render() {
    worldCleanup?.(); worldCleanup=null;
    const m = metrics(state), world = GardenWorld, count = world.unlocked(m.points), next = world.threshold(count);
    app.innerHTML = `<div class="garden-header"><div class="wrap"><a class="garden-back" href="#home">→ الرئيسية</a><span class="garden-eyebrow">عالم واسع، وخطوة كل يوم</span><h1>عالم ${esc(S.user.name)} الأخضر</h1><p>وراء كل غيمة، حيّ جديد بينتظر أثرك.</p></div></div>
      <div class="wrap garden-page"><div class="world-summary"><span>🗺️ ${n(count)} حيّ مفتوح</span><span>🌱 ${n(m.points)} نقطة</span><button id="gardenLight" class="garden-light" aria-pressed="${!!state.night}">${state.night ? '☀ نهار' : '☾ ليل'}</button></div><div id="gardenWorld" class="world-shell ${state.night?'world-night':''}"></div>
      <div class="garden-growth card"><div class="garden-next"><div><span class="garden-eyebrow">وراء الغيوم</span><h2>${count < world.COUNT ? 'الحيّ '+n(count+1) : m.points < next ? 'اكتمال الحيّ الأخير' : 'اكتملت أراضي عالمك'}</h2></div><span class="garden-remaining">${m.points < next ? 'باقي '+n(next-m.points)+' نقطة' : 'رحلتك بالقراءة مستمرّة'}</span></div><div class="garden-meter" role="progressbar" aria-label="فتح الحي التالي" aria-valuenow="${m.points < next ? Math.floor(100*(m.points-world.threshold(count-1))/(next-world.threshold(count-1))) : 100}" aria-valuemin="0" aria-valuemax="100"><i style="width:${m.points < next ? Math.min(100,100*(m.points-world.threshold(count-1))/(next-world.threshold(count-1))) : 100}%"></i></div><p>كل آية ٣ نقاط، وكل ٥ أذكار نقطة. الأحياء تنفتح تلقائياً، والنقاط ما بتنصرف.</p></div>
      <div class="garden-stats"><div><span>📖</span><b>${n(m.quran)}</b><small>آية قرأتها</small></div><div><span>📿</span><b>${n(m.dhikr)}</b><small>ذِكر وتسبيحة</small></div><div><span>🏘️</span><b>${n(world.plots(count-1))}</b><small>مساحة بآخر حيّ</small></div></div>
      <div class="garden-actions"><a class="btn" href="#quran">📖 اقرأ قرآن</a><a class="btn ghost" href="#read-morning">📿 اقرأ أذكار</a></div>
      <details class="garden-help"><summary>كيف بستكشف عالمي؟</summary><p>اسحب الخريطة أو استعمل الأسهم والتكبير. اضغط على حيّ مفتوح لتدخل مساحاته، وعلى مساحة لتشوفها عن قرب. زر «الخريطة» بيرجّعك للأحياء. الغيوم بتختفي تلقائياً لما تجمع النقاط المطلوبة.</p><p>في ١٠ آلاف حيّ و٨ بيئات متنوّعة. أول حيّ فيه ٤ مساحات، وكل حيّ جديد فيه ٤ مساحات إضافية. كل أرض بتبدأ فاضية: بذور، بعدها شجر، بعدها بيوت وزهور. بتكتمل أرض قبل ما تبلّش اللي بعدها، وبعد اكتمال كل الأراضي بينفتح الحيّ التالي. زر «روح للأرض الحالية» بيوصّلك لمكان النمو.</p><p>بعد قراءة القرآن، حدّد الآيات من «أضف قراءتك للحديقة» ضمن السورة. الآية بتنحسب مرّة باليوم على هالجهاز. الأذكار والسبحة بتنحسب مع العدّ، والتأكيد ما بيحسب نفس الورد مرّتين.</p><p>النمو تشجيع على الاستمرار، مش مقياس للأجر أو الإيمان. غيابك ما بيحذف التقدّم.</p></details>
      <div class="card world-backup"><h2>نسخة من عالمك 💾</h2><p>حديقتك على هالجهاز فقط. حذف بيانات التطبيق أو المتصفّح بيمسحها، وما بتنتقل تلقائياً لجهاز تاني. صدّر نسخة واحتفظ فيها، واسترجعها بنفس الحساب.</p><button class="btn sm" id="gardenExport">صدّر نسخة احتياطية</button> <button class="btn sm ghost" id="gardenImport">استرجع نسخة</button><input id="gardenFile" type="file" accept="application/json,.json" hidden><p id="gardenBackupResult" role="status"></p></div><p class="garden-sync" id="gardenSync" role="status">${status()}</p></div>`;
    worldCleanup = world.mount(document.getElementById('gardenWorld'), {points:m.points,night:state.night,view:worldView,onSelect(target,plot){
      const growth=plot.growth, drawing=world.art(plot.district*101+plot.plot,growth.progress,state.night,true).replace('aria-hidden="true"',`role="img" aria-label="${growth.stage}"`);
      target.innerHTML=`<article class="plot-showcase" tabindex="-1" aria-label="المساحة المختارة: ${esc(plot.title)}"><header class="plot-title"><div><span class="plot-eyebrow">المساحة المختارة</span><h3>${esc(plot.title)}</h3></div><span class="plot-number">${n(plot.plot+1)}</span></header><div class="plot-illustration ${worldView.still?'is-still':''}">${drawing}<span class="plot-stage">${growth.stage}</span></div><div class="plot-footer"><div class="plot-progress-label"><b>${growth.stage}</b><span>${n(Math.floor(growth.progress*100))}٪</span></div><progress max="100" value="${Math.floor(growth.progress*100)}" aria-label="اكتمال المساحة المختارة"></progress><p>${growth.status==='complete'?'✓ اكتملت هالأرض وبتضلّ عامرة. التقدّم بيكمّل على الأرض اللي بعدها.':growth.status==='waiting'?`هالأرض بعدها فاضية. بيبلّش دورها عند ${n(growth.start)} نقطة، بعد اكتمال الأراضي اللي قبلها.`:`باقي ${n(growth.remaining)} نقطة لتكتمل هالأرض، وبعدها مننتقل تلقائياً للي بعدها.`}</p><div class="plot-controls"><button class="btn sm ghost" data-return-map>↑ رجوع للخريطة</button><button class="btn sm ghost" data-calm-toggle aria-pressed="${!worldView.still}">${worldView.still?'تشغيل الحركة':'إيقاف الحركة'}</button></div></div></article>`;
      target.querySelector('[data-calm-toggle]').onclick=e=>{worldView.still=!worldView.still;target.querySelector('.plot-illustration').classList.toggle('is-still',worldView.still);e.currentTarget.textContent=worldView.still?'تشغيل الحركة':'إيقاف الحركة';e.currentTarget.setAttribute('aria-pressed',String(!worldView.still));};
    }});
    document.getElementById('gardenLight').onclick = () => {
      const account = uid;
      locked(account, () => { if (account !== uid) return; absorbStored(); state.night = !state.night; persist(); render(); }).catch(console.error);
    };
    const backupBox=document.createElement('details');backupBox.className='garden-help';
    backupBox.innerHTML='<summary>نسخة نصية للموبايل أو إذا التنزيل ما اشتغل</summary><p>صدّر نسخة ليظهر النص هون، أو الصق نسخة سابقة ثم اضغط استرجاع النص. النسخ والاسترجاع بينقلوا لقطة من التقدّم؛ ما بيدمجوا نشاط جهازين منفصلين.</p><textarea class="in" id="gardenBackupText" dir="ltr" rows="4" aria-label="نص النسخة الاحتياطية" spellcheck="false"></textarea><button class="btn sm ghost" id="gardenRestoreText">استرجاع النص</button>';
    document.getElementById('gardenBackupResult').before(backupBox);
    document.getElementById('gardenExport').onclick = async () => {
      const payload={format:'thikr-local-world-v1',account:uid,savedAt:new Date().toISOString(),state};
      const text=JSON.stringify(payload);document.getElementById('gardenBackupText').value=text;backupBox.open=true;
      if(typeof NATIVE!=='undefined' && NATIVE){document.getElementById('gardenBackupResult').textContent='انسخ النص واحفظه عندك كنسخة احتياطية، أو شاركه من النافذة.';try{await NP.Share.share({title:'نسخة حديقة ذِكر',text});}catch{}return;}
      const url=URL.createObjectURL(new Blob([text],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='thikr-garden-backup.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
      document.getElementById('gardenBackupResult').textContent='إذا اكتمل التنزيل، احتفظ بالملف بمكان آمن. فيه تقدّم الحديقة فقط.';
    };
    document.getElementById('gardenImport').onclick=()=>document.getElementById('gardenFile').click();
    async function restoreText(text,account){
      if(text.length>100000)throw new Error('ملف النسخة كبير أو غير صالح.');
      const backup=JSON.parse(text);
      if(backup.format!=='thikr-local-world-v1'||backup.account!==account||!backup.state||typeof backup.state!=='object')throw new Error('اختار نسخة حديقة خاصة بنفس الحساب.');
      await locked(account,()=>{if(uid!==account)return;absorbStored();state=mergeBackup(state,backup.state);if(!persist())throw new Error('تعذّر حفظ النسخة على الجهاز؛ احتفظ بملف النسخة.');render();toast('تم استرجاع النسخة مع الاحتفاظ بتقدّمك الحالي ✓');});
    }
    document.getElementById('gardenRestoreText').onclick=async()=>{const account=uid;try{await restoreText(document.getElementById('gardenBackupText').value,account);}catch(e){if(uid===account)toast(e.message||'نص النسخة غير صالح');}};
    document.getElementById('gardenFile').onchange=async e=>{
      const file=e.target.files?.[0],account=uid;if(!file)return;
      try{
        if(file.size>100000)throw new Error('ملف النسخة كبير أو غير صالح.');
        await restoreText(await file.text(),account);
      }catch(error){if(uid===account)toast(error.message||'تعذّر قراءة النسخة الاحتياطية');}
    };
  }

  root.Garden = {
    init, reset, render, homeCard,
    resumeSync() { /* Local-only: retained for existing app lifecycle callers. */ },
    recordQuran(from, to) { const day = localDay(); return mutate(s => creditQuran(s, day, from, to)); },
    recordDhikr(kind, completed, day = localDay()) { return mutate(s => creditDhikr(s, day, kind, completed)); },
    tasbih() { return mutate(s => { if (s.dhikr === MAX) return 0; s.dhikr++; s.dirty = true; return 1; }); },
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && uid) { absorbStored(); refreshView(); } });
  addEventListener('storage', e => { if (uid && e.key === key()) { absorbStored(); refreshView(); } });
})(typeof window !== 'undefined' ? window : null);

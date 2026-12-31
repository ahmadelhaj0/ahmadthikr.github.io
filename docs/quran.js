// ============ القرآن الكريم: المصحف صفحة صفحة، التلاوة، والتسميع ============
// النصّ: بيانات مجمّع الملك فهد لطباعة المصحف الشريف (حفص، الإصدار ١٨) مع خطّ المجمّع.
// ترتيب الصفحات والأسطر: مصحف المدينة (٦٠٤ صفحات). التفاصيل: quran/SOURCES.txt
let QURAN = null, PAGES = null;
async function loadQuran() {
  if (QURAN) return QURAN;
  const r = await fetch('quran/quran.json');
  if (!r.ok) throw new Error('ما قدرنا نحمّل المصحف');
  const Q = await r.json();
  Q.offsets = []; let n = 0;
  for (const s of Q) { Q.offsets.push(n); n += s.v.length; }
  QURAN = Q;
  return QURAN;
}
async function loadPages() {
  if (PAGES) return PAGES;
  await loadQuran();
  const r = await fetch('quran/pages.json');
  if (!r.ok) throw new Error('ما قدرنا نحمّل صفحات المصحف');
  const P = await r.json();
  P.ayahPage = {}; P.first = [];
  P.pages.forEach((lines, i) => lines.forEach(l => {
    if (typeof l[0] !== 'number') return;
    for (let k = 0; k < l.length; k += 4) {
      const key = l[k] + ':' + l[k + 1];
      if (!(key in P.ayahPage)) P.ayahPage[key] = i + 1;
      if (!P.first[i]) P.first[i] = [l[k], l[k + 1]];
    }
  }));
  PAGES = P;
  return PAGES;
}
const TOK = {};
const toks = (s, a) => TOK[s + ':' + a] || (TOK[s + ':' + a] = QURAN[s - 1].v[a - 1].split(' '));
const pageOf = (s, a) => (PAGES && PAGES.ayahPage[s + ':' + a]) || 1;
const juzOf = p => { let j = 1; PAGES.juz.forEach((pg, i) => { if (p >= pg) j = i + 1; }); return j; };
const arNum = n => Number(n).toLocaleString('ar-EG', { useGrouping: false });
const p3 = n => String(n).padStart(3, '0');
const qGet = (k, d) => { try { return JSON.parse(localStorage.getItem((k === 'dl' ? 'q:dl' : accountKey('q:' + k)))) ?? d; } catch { return d; } };
const qSet = (k, v) => localStorage.setItem((k === 'dl' ? 'q:dl' : accountKey('q:' + k)), JSON.stringify(v));

// ---------- القرّاء ----------
// كل قارئ إلو أكتر من مصدر: إذا الأوّل وقف، منجرّب اللي بعدو لحالنا.
// ayah: ملف لكل آية · hosted: نسختنا على GitHub (سورة + توقيت) · timed: سورة + توقيت · surah: سورة بس
const SITE_Q = 'https://ahmadelhaj0.github.io/ahmadthikr.github.io/quran/';
const REL_DL = 'https://github.com/ahmadelhaj0/ahmadthikr.github.io/releases/download/';
const IN = (br, id) => ({ t: 'ayah', url: (s, a, g) => `https://cdn.islamic.network/quran/audio/${br}/${id}/${g}.mp3` });
const EA = folder => ({ t: 'ayah', url: (s, a) => `https://everyayah.com/data/${folder}/${p3(s)}${p3(a)}.mp3` });
// أوّل مصدر لكل قارئ: السورة كاملة بملف واحد + توقيت كل آية (mp3quran.net).
// ملف واحد = ما في انتقال بين الآيات أبداً، فما في ولا تقطيشة. ملفات الآيات بتضلّ احتياط.
const TM = key => ({ t: 'timed', key });
const RECITERS = [
  { id: 'ar.alafasy', n: 'مشاري العفاسي', src: [TM('alafasy'), IN(128, 'ar.alafasy'), EA('Alafasy_128kbps')] },
  { id: 'ar.husary', n: 'محمود خليل الحصري', src: [TM('husary'), IN(128, 'ar.husary'), EA('Husary_128kbps')] },
  { id: 'ar.minshawi', n: 'محمد صدّيق المنشاوي', src: [TM('minshawi'), IN(128, 'ar.minshawi'), EA('Minshawy_Murattal_128kbps')] },
  { id: 'ar.abdulbasit', n: 'عبد الباسط عبد الصمد', src: [TM('abdulbasit'), EA('Abdul_Basit_Murattal_192kbps'), IN(192, 'ar.abdulbasitmurattal')] },
  { id: 'shatri', n: 'أبو بكر الشاطري', src: [TM('shatri'), IN(128, 'ar.shaatree'), EA('Abu_Bakr_Ash-Shaatree_128kbps')] },
  { id: 'ayyoub', n: 'محمد أيوب', src: [TM('ayyoub'), { t: 'hosted', id: 'ayyoub' }, EA('Muhammad_Ayyoub_128kbps'), IN(128, 'ar.muhammadayyoub')] },
  { id: 'islamsobhi', n: 'إسلام صبحي', src: [TM('islamsobhi')] },
  { id: 'ouldzein', n: 'محمد سالم ولد زين (رواية قالون)', src: [{ t: 'surah' }] },
];
const recNow = () => RECITERS.find(r => r.id === qGet('rec', 'ar.alafasy')) || RECITERS[0];
const isKind = (rec, t) => rec.src.some(x => x.t === t);
// منجيب آخر نسخة من الموقع (إذا تغيّر رابط قارئ بيتصلّح بلا تحديث للتطبيق)، وإلّا النسخة اللي بالتطبيق
const JCACHE = {};
async function loadJ(name) {
  if (name in JCACHE) return JCACHE[name];
  let d = null;
  if (navigator.onLine) try { const r = await fetch(SITE_Q + name, { cache: 'no-cache' }); if (r.ok) d = await r.json(); } catch {}
  if (!d) try { const r = await fetch('quran/' + name); if (r.ok) d = await r.json(); } catch {}
  return (JCACHE[name] = d);
}
const loadRData = () => loadJ('reciters.json');
// السورة كاملة + توقيت الآيات لقارئ: { server, surahs, timing } أو null
async function timedData(key) {
  const D = await loadRData(); if (!D) return null;
  const info = D.timed && D.timed[key];
  if (info) { const T = await loadJ(`timing-${key}.json`); return T && T.timing ? { server: info.server, surahs: info.surahs, timing: T.timing } : null; }
  if (key === 'islamsobhi' && D.islamSobhi) return D.islamSobhi;   // نسخة البيانات القديمة
  return null;
}
// مصادر فشلت: منتركها ٣ دقايق بس (يمكن النت قطع لحظة)، وبعدين منرجع منجرّبها
const BAD = { m: new Map(),
  add(k) { this.m.set(k, Date.now()); },
  has(k) { const t = this.m.get(k); if (t && Date.now() - t > 180000) this.m.delete(k); return this.m.has(k); },
  clear(id) { for (const k of [...this.m.keys()]) if (k.startsWith(id + ':')) this.m.delete(k); } };
const DL = () => qGet('dl', {});
const localSrc = p => Capacitor.convertFileSrc(AUDIO_DIR + '/' + p);
let AUDIO_DIR = '';
// وين منبلّش بملف السورة الكاملة: الآية الأولى من أوّل الملف (مع الاستعاذة والبسملة)،
// وغيرها قبل بداية الآية بشوي (لحدّ ٠٫٤ ثانية) — بس أبداً مش قبل ما تخلص الآية اللي قبلها،
// يعني منبلّش بالسكتة اللي بين الآيتين: ما بتنقصّ أوّل كلمة، وما بتسمع شي من الآية اللي قبل
function tStart(T, a) {
  const t = T && T[a - 1]; if (a === 1 || !t) return 0;
  const prevEnd = T[a - 2] ? T[a - 2][1] : 0;
  return Math.max(0, prevEnd, t[0] - 400) / 1000;
}
// شو منشغّل لآية: { src, kind, start, end, timing, idx } أو { err }
async function audioFor(rec, s, a, opts = {}) {
  // ١) محفوظة عالتلفون
  const d = !opts.noLocal && NATIVE && AUDIO_DIR && DL()[rec.id] && DL()[rec.id][s];
  if (d) {
    const L = p => opts.raw ? AUDIO_DIR + '/' + p : localSrc(p);
    if (d.kind === 'ayah') return { kind: 'ayah', src: L(`${rec.id}/${p3(s)}${p3(a)}.mp3`), idx: 'local' };
    const t = d.timing && d.timing[a - 1];
    return { kind: d.kind, src: L(`${rec.id}/${p3(s)}.mp3`), start: tStart(d.timing, a), end: t ? t[1] / 1000 : 0, timing: d.timing, idx: 'local' };
  }
  let lastErr = 'ما قدرنا نشغّل الصوت — شيّك النت', skipped = 0;
  for (let i = 0; i < rec.src.length; i++) {
    const S = rec.src[i]; if (BAD.has(rec.id + ':' + i)) { skipped++; continue; }
    if (S.t === 'ayah') return { kind: 'ayah', src: S.url(s, a, QURAN.offsets[s - 1] + a), idx: i, S };
    if (S.t === 'hosted') {
      const H = await loadJ(`hosted-${S.id}.json`);
      if (!H || !H.timing || !H.timing[s]) continue;
      const t = H.timing[s][a - 1] || [0, 0];
      return { kind: 'timed', src: `${REL_DL}audio-${S.id}/${p3(s)}.mp3`, start: tStart(H.timing[s], a), end: t[1] / 1000, timing: H.timing[s], idx: i };
    }
    if (S.t === 'timed') {
      const T = await timedData(S.key);
      if (!T) { lastErr = `صوت ${rec.n} لسّا مش جاهز`; continue; }
      if (!T.timing[s]) { lastErr = `سورة ${QURAN[s - 1].n} مش متوفّرة بصوت ${rec.n}`; continue; }
      const t = T.timing[s][a - 1] || [0, 0];
      return { kind: 'timed', src: T.server + p3(s) + '.mp3', start: tStart(T.timing[s], a), end: t[1] / 1000, timing: T.timing[s], idx: i };
    }
    if (S.t === 'surah') {
      const D = await loadRData(), Z = D && D.ouldZein;
      if (!Z) { lastErr = 'صوت هالقارئ لسّا مش جاهز'; continue; }
      return { kind: 'surah', src: Z.server + p3(s) + '.mp3', start: 0, idx: i };
    }
  }
  // كل المصادر انعلّمت خربانة؟ غالباً النت قطع لحظة: منرجع منجرّب من الأوّل مرّة وحدة
  if (skipped && !opts.again && navigator.onLine) { BAD.clear(rec.id); return audioFor(rec, s, a, { ...opts, again: true }); }
  return { err: lastErr };
}
const mkRecSelect = id => `<select class="in recsel" id="${id}">${RECITERS.map(r => `<option value="${r.id}" ${recNow().id === r.id ? 'selected' : ''}>${r.n}</option>`).join('')}</select>`;

// ---------- لائحة السور ----------
async function renderQuran() {
  const version = S.routeVersion;
  app.innerHTML = `<div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>📖 القرآن الكريم</h1><div class="sub">قراءة · استماع · تسميع</div></div></div>
  <div class="wrap pull"><div class="card empty">عم نحمّل المصحف…</div></div>`;
  let Q; try { Q = await loadQuran(); } catch (e) { if (version === S.routeVersion) app.querySelector('.pull').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  if (version !== S.routeVersion) return;
  const last = qGet('last', null), mark = qGet('mark', null);
  const cont = (x, label, ic) => x ? `<a class="qcont" href="#quran-${x.s}-${x.a}"><b>${ic}</b><div><div style="font-weight:800">${label}</div><div style="font-size:13px;color:var(--muted)">سورة ${esc(Q[x.s - 1].n)} — آية ${arNum(x.a)}</div></div></a>` : '';
  app.querySelector('.pull').innerHTML = `
    ${cont(last, 'كمّل من وين وقفت', '📍')}${cont(mark, 'العلامة', '🔖')}
    <a class="qcont" href="#tasmee3"><b>🎤</b><div><div style="font-weight:800">سمّع حفظك</div><div style="font-size:13px;color:var(--muted)">اقرا بصوتك والتطبيق بيقلّك وين غلطت</div></div></a>
    ${NATIVE ? '<div id="qAll"></div>' : ''}
    <input class="in" id="qSearch" placeholder="🔎 دوّر على سورة (اسم أو رقم)" style="margin:6px 0 12px">
    <div class="card" id="qList" style="padding:6px 12px"></div>`;
  const list = q => Q.map((s, i) => ({ s, i })).filter(({ s, i }) => !q || s.n.includes(q) || String(i + 1) === q || arNum(i + 1) === q)
    .map(({ s, i }) => `<a class="qrow" href="#quran-${i + 1}"><span class="qn">${arNum(i + 1)}</span><span class="qname">${esc(s.n)}</span><span class="qmeta">${s.t === 'م' ? 'مكّية' : 'مدنيّة'} · ${arNum(s.v.length)} آية</span></a>`).join('') || '<div class="empty">ما في سورة بهالاسم</div>';
  $('#qList').innerHTML = list('');
  $('#qSearch').oninput = e => { $('#qList').innerHTML = list(e.target.value.trim().replace(/^سورة\s*/, '')); };
  if (NATIVE) saveAllCard();
}

// ---------- احفظ القرآن كامل بصوت قارئ (APK) ----------
async function surahsOf(rec) {
  if (rec.src.length === 1 && rec.src[0].t === 'timed') { const T = await timedData(rec.src[0].key); return T ? T.surahs : []; }
  return Array.from({ length: 114 }, (_, i) => i + 1);
}
async function saveAllCard() {
  const box = $('#qAll'); if (!box) return;
  const rec = recNow(), all = await surahsOf(rec), saved = all.filter(s => DL()[rec.id] && DL()[rec.id][s]).length;
  if (S.saveAll) {
    const p = S.saveAll;
    box.innerHTML = `<div class="mdl"><div style="font-weight:800">💾 عم نحفظ القرآن بصوت ${esc(p.rec.n)}… ${arNum(p.done)} / ${arNum(p.total)} سورة</div>
      <div class="bar" style="margin:8px 0"><i style="width:${p.total ? p.done / p.total * 100 : 0}%"></i></div>
      <div style="font-size:12px;color:var(--muted)">${p.now ? 'هلّق: سورة ' + esc(QURAN[p.now - 1].n) + ' ' + arNum(p.pct || 0) + '٪ — ' : ''}خلّي التطبيق مفتوح والأحسن عالـ WiFi. إذا انقطع، بيكمّل من وين وقف.</div>
      <button class="linkbtn" id="saStop" style="margin-top:6px">وقّف</button></div>`;
    $('#saStop').onclick = () => { S.saveAll.stop = true; toast('رح يوقف بعد هالسورة'); };
    return;
  }
  const done = saved >= all.length && all.length;
  box.innerHTML = `<div class="mdl">
    <div style="font-weight:800">💾 احفظ القرآن كامل عالتلفون</div>
    <div style="font-size:13px;color:var(--muted);line-height:1.8;margin:4px 0 8px">بصوت <b>${esc(rec.n)}</b> (بتغيّر القارئ من صفحة أيّ سورة) · محفوظ: ${arNum(saved)} من ${arNum(all.length)} سورة<br>بعدها بتسمع بلا نت وللأبد، حتى لو موقع القارئ سكّر. الحجم تقريباً ٦٠٠ ميغا لـ ١.٥ غيغا.</div>
    ${done ? '<div style="color:var(--ok);font-weight:700">✓ القرآن كلّو محفوظ بهالصوت</div>' : `<button class="btn block" id="saGo">${saved ? 'كمّل الحفظ' : 'احفظ القرآن كامل'}</button>`}
    ${saved ? '<button class="linkbtn" id="saDel" style="margin-top:8px">امسح كل سور هالقارئ</button>' : ''}</div>`;
  const go = $('#saGo'); if (go) go.onclick = () => saveAll(rec);
  const del = $('#saDel'); if (del) del.onclick = async () => {
    if (!confirm(`تمسح كل السور المحفوظة بصوت ${rec.n}؟`)) return;
    for (const s of Object.keys(DL()[rec.id] || {})) await rmSurah(rec, +s);
    toast('انمسحو'); saveAllCard();
  };
}
async function saveAll(rec) {
  if (S.saveAll) return;
  if (!navigator.onLine) return toast('الحفظ بدّو نت 📶');
  await loadQuran();
  const all = await surahsOf(rec);
  const todo = all.filter(s => !(DL()[rec.id] && DL()[rec.id][s]));
  S.saveAll = { rec, total: all.length, done: all.length - todo.length, now: 0, pct: 0, stop: false };
  saveAllCard();
  let failed = 0;
  for (const s of todo) {
    if (S.saveAll.stop) break;
    S.saveAll.now = s; S.saveAll.pct = 0; saveAllCard();
    try { await dlSurah(rec, s, (d, t) => { S.saveAll.pct = Math.round(d / Math.max(1, t) * 100); if (location.hash === '#quran') saveAllCard(); }); S.saveAll.done++; }
    catch (e) { failed++; if (!navigator.onLine) { toast('انقطع النت — كمّل بعدين من نفس المحل'); break; } if (failed >= 3) { toast(e.message || 'ما زبط الحفظ'); break; } }
  }
  const p = S.saveAll; S.saveAll = null;
  if (p.done >= p.total) toast(`✓ القرآن كلّو محفوظ بصوت ${p.rec.n}`);
  if (location.hash === '#quran') saveAllCard();
}

const toLatin = v => String(v || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

// ---------- رسم صفحة من المصحف (للتسميع) ----------
function pageHTML(p) {
  const lines = PAGES.pages[p - 1];
  let html = '';
  for (const l of lines) {
    if (l[0] === 'h') { html += `<div class="ml ml-h"><span>سورة ${esc(QURAN[l[1] - 1].n)}</span></div>`; continue; }
    if (l[0] === 'b') { html += `<div class="ml ml-b">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>`; continue; }
    let w = '';
    for (let k = 0; k < l.length; k += 4) {
      const [s, a, i0, i1] = [l[k], l[k + 1], l[k + 2], l[k + 3]], T = toks(s, a);
      for (let i = i0; i < i1; i++) w += `<span class="mw" data-s="${s}" data-a="${a}" data-i="${i}">${esc(T[i])}</span>`;
      if (i1 === T.length) w += `<span class="mw mw-end" data-s="${s}" data-a="${a}">${arNum(a)}</span>`;
    }
    html += `<div class="ml">${w}</div>`;
  }
  const f = PAGES.first[p - 1];
  return `<div class="mpage ${p <= 2 ? 'mp-open' : ''}" data-p="${p}">
    <div class="mp-top"><span>${esc(QURAN[f[0] - 1].n)}</span><span>الجزء ${arNum(juzOf(p))}</span></div>
    <div class="mp-body">${html}</div>
    <div class="mp-num">${arNum(p)}</div></div>`;
}
// منكبّر الخطّ قدّ ما بيساع أطول سطر، وكل سطر بيتوزّع عالعرض كلّو متل الورق
function fitPage(el) {
  const body = el.querySelector('.mp-body'); if (!body) return;
  // العرض المتاح من الصفحة نفسها (مش من السطر، لأنّو السطر الطويل بيكبّرو)
  const cs = getComputedStyle(el);
  const W = el.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 2; if (W <= 0) return;
  body.style.fontSize = '20px';
  const lines = [...body.querySelectorAll('.ml:not(.ml-h):not(.ml-b)')];
  let max = 0; const widths = lines.map(l => { let w = 0; for (const c of l.children) w += c.getBoundingClientRect().width; w += (l.children.length - 1) * 4; max = Math.max(max, w); return w; });
  const size = Math.max(12, Math.min(40, 20 * W / (max || W) * 0.97));
  body.style.fontSize = size.toFixed(1) + 'px';
  lines.forEach((l, i) => l.classList.toggle('short', widths[i] < max * 0.72));
}
// الخطّ لازم يكون محمّل قبل ما نقيس
function fitWhenReady(el) {
  fitPage(el);
  try { document.fonts.load('20px "KFGQPC Hafs"').then(() => fitPage(el)); } catch {}
}
if (typeof window !== 'undefined') addEventListener('resize', () => { const el = document.querySelector('.mpage'); if (el) fitPage(el); });
function swipe(el, onNext, onPrev) {
  let x0 = null, y0 = 0;
  el.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  el.addEventListener('touchend', e => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx > 0 ? onNext : onPrev)();   // متل المصحف: الصفحة الجاية من الشمال
  }, { passive: true });
}

// ---------- قراءة سورة ----------
async function renderSurah(sn, startAyah) {
  const version = S.routeVersion;
  const Q = await loadQuran(); if (version !== S.routeVersion) return; const s = Q[sn - 1]; if (!s) { location.hash = '#quran'; return; }
  startAyah = Math.max(1, Math.min(s.v.length, startAyah || 1));
  const mark = qGet('mark', null);
  S.qsn = sn;
  app.innerHTML = `
  <div class="rhead"><div class="wrap"><div class="row"><h1>📖 سورة ${esc(s.n)}</h1><a class="seg" href="#quran" style="padding:6px 12px;color:#fff;text-decoration:none">السور</a></div>
    <div style="display:flex;gap:8px;margin-top:10px;align-items:center">
      <button class="btn sm gold" id="qPlay">▶️ استمع</button>
      ${mkRecSelect('qRec')}
      <a class="btn sm ghost" href="#tasmee3-${sn}-1" style="color:#fff;border-color:rgba(255,255,255,.5)">🎤 سمّع</a>
    </div>${NATIVE ? `<div style="display:flex;justify-content:flex-start;margin-top:8px"><button class="btn sm ghost" id="qSave" style="color:#fff;border-color:rgba(255,255,255,.5)">⬇️ احفظ</button></div>` : ''}</div></div>
  <div class="wrap">
    <details class="qgarden"><summary>🌱 أضف قراءتك للحديقة</summary><p>بعد ما تقرأ، حدّد الآيات اللي خلّصتها. فتح السورة لحاله ما بيحسب قراءة.</p>
      <form id="qGardenForm" class="qgarden-range"><label>من آية<input class="in" name="from" type="number" min="1" max="${s.v.length}" value="${startAyah}" inputmode="numeric" required></label><label>لآية<input class="in" name="to" type="number" min="1" max="${s.v.length}" value="${startAyah}" inputmode="numeric" required></label><button class="btn sm" type="submit">قرأت هالآيات ✓</button></form><span class="qgarden-result" id="qGardenResult" role="status"></span>
    </details>
    <div class="mushaf" id="mushaf">
      ${sn !== 1 && sn !== 9 ? '<div class="basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>' : ''}
      <p class="qtext">${s.v.map((t, i) => `<span class="ayah ${mark && mark.s === sn && mark.a === i + 1 ? 'marked' : ''}" data-a="${i + 1}">${esc(t)} <span class="anum">﴿${arNum(i + 1)}﴾</span></span>`).join(' ')}</p>
    </div>
    <div style="display:flex;gap:8px;justify-content:space-between;padding:10px 0 24px">
      ${sn > 1 ? `<a class="btn ghost sm" href="#quran-${sn - 1}">السابقة: ${esc(Q[sn - 2].n)}</a>` : '<span></span>'}
      ${sn < 114 ? `<a class="btn ghost sm" href="#quran-${sn + 1}">التالية: ${esc(Q[sn].n)}</a>` : '<span></span>'}
    </div>
  </div>
  <div class="qsheet hidden" id="qSheet"></div>`;
  $('#qGardenForm').onsubmit = async e => {
    e.preventDefault();
    const form = e.currentTarget, from = Number(form.elements.from.value), to = Number(form.elements.to.value);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > s.v.length || to < from) { $('#qGardenResult').textContent = 'اختار مجال آيات صحيح ضمن السورة.'; return; }
    const added = await Garden.recordQuran(Q.offsets[sn - 1] + from, Q.offsets[sn - 1] + to);
    if (version !== S.routeVersion || !form.isConnected) return;
    $('#qGardenResult').innerHTML = added ? `🌱 انضافت ${arNum(added)} آية لحديقتك. <a href="#garden">شوفها تكبر ←</a>` : 'هالآيات محسوبة اليوم على هالجهاز ✓';
  };
  $('#qRec').onchange = e => { qSet('rec', e.target.value); if (QA.on) qaPlay(sn, QA.ayah); if (NATIVE) dlButton(sn); };
  $('#qPlay').onclick = () => {
    if (QA.on && QA.sn === sn) return qaStop();
    if (NATIVE && QA.paused && QA.sn === sn && QA.np) { QA.np.resume(); return; }   // وقفة من الإشعار: كمّل
    qaPlay(sn, 1);
  };
  if (NATIVE) dlButton(sn);
  // كبسة على آية: علامة، استماع، تسميع
  app.querySelectorAll('.ayah').forEach(el => el.onclick = () => {
    const a = +el.dataset.a, sh = $('#qSheet');
    sh.innerHTML = `<div class="qsheet-in"><div style="font-weight:800;margin-bottom:10px">سورة ${esc(s.n)} — آية ${arNum(a)}</div>
      <button class="btn block" data-act="mark">🔖 حطّ علامة هون</button>
      <button class="btn block ghost" data-act="play" style="margin-top:8px">▶️ اسمع من هون</button>
      <button class="btn block ghost" data-act="tsm" style="margin-top:8px">🎤 سمّع من هون</button>
      <button class="btn block ghost" data-act="close" style="margin-top:8px">إلغاء</button></div>`;
    sh.classList.remove('hidden');
    sh.onclick = ev => {
      const act = ev.target.dataset?.act; if (!act && ev.target !== sh) return;
      sh.classList.add('hidden');
      if (act === 'mark') { qSet('mark', { s: sn, a }); app.querySelectorAll('.ayah.marked').forEach(x => x.classList.remove('marked')); el.classList.add('marked'); toast('🔖 انحطّت العلامة'); }
      if (act === 'play') qaPlay(sn, a);
      if (act === 'tsm') location.hash = `#tasmee3-${sn}-${a}`;
    };
  });
  // آخر قراءة: أوّل آية ظاهرة عالشاشة
  const io = new IntersectionObserver(es => { const v = es.filter(e => e.isIntersecting).map(e => +e.target.dataset.a); if (v.length) qSet('last', { s: sn, a: Math.min(...v) }); }, { rootMargin: '-120px 0px -60% 0px' });
  app.querySelectorAll('.ayah').forEach(el => io.observe(el));
  S.qio = io;
  if (startAyah > 1) setTimeout(() => { if (version !== S.routeVersion) return; const el = app.querySelector(`.ayah[data-a="${startAyah}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }, 50);
  else qSet('last', { s: sn, a: 1 });
  qaSync();
}

// ---------- التلاوة بالصوت ----------
const QA = { on: false, sn: 0, ayah: 0, audio: null, mode: '', cur: null, els: null, next: null };
// مشغّلين صوت: واحد عم يقرا، والتاني عم يحضّر الآية الجاية، فبينتقل بلا وقفة
function mkAudio() {
  const au = new Audio(); au.preload = 'auto';
  au.onended = () => {
    if (au !== QA.audio || !QA.on) return;
    if (QA.mode === 'ayah') { if (QA.ayah < QURAN[QA.sn - 1].v.length) qaPlay(QA.sn, QA.ayah + 1); else qaStop(); }
    else qaStop();
  };
  au.ontimeupdate = () => {
    if (au !== QA.audio || !QA.on || QA.mode !== 'timed' || !QA.timing) return;
    const t = au.currentTime * 1000; let a = QA.ayah;
    for (let i = 0; i < QA.timing.length; i++) if (t + 450 >= QA.timing[i][0]) a = i + 1;
    if (a !== QA.ayah) { QA.ayah = a; qSet('last', { s: QA.sn, a }); qaSync(); }
  };
  au.onerror = () => {
    if (au !== QA.audio) { if (QA.next && QA.next.el === au) QA.next = null; return; }   // التحضير فشل: عادي
    if (!QA.on || !QA.cur) return;
    // المصدر وقف: منجرّب اللي بعدو
    if (QA.cur.idx !== 'local') { BAD.add(recNow().id + ':' + QA.cur.idx); if (qaTooMany()) return; qaPlay(QA.sn, QA.ayah, true); }
    else { toast('الملف المحفوظ خربان — امسحو ونزّلو من جديد'); qaStop(); }
  };
  return au;
}
// إذا ضلّ يفشل كتير ورا بعض، منوقّف بدل ما نضلّ نعيد للأبد
function qaTooMany() {
  const now = Date.now();
  QA.errs = (QA.errs || []).filter(t => now - t < 60000); QA.errs.push(now);
  if (QA.errs.length <= 4) return false;
  QA.errs = []; toast('الصوت ما عم يوصل — شيّك النت، أو احفظ السورة عالتلفون'); qaStop(); return true;
}
function qaAudio() {
  if (!QA.els) { QA.els = [mkAudio(), mkAudio()]; QA.audio = QA.els[0]; }
  return QA.audio;
}
// منحضّر الآية الجاية بالمشغّل التاني
async function qaPrepNext(rec, sn, a) {
  QA.next = null;
  if (a > QURAN[sn - 1].v.length) return;
  const x = await audioFor(rec, sn, a);
  if (x.err || x.kind !== 'ayah' || !QA.on) return;
  const other = QA.els.find(e => e !== QA.audio);
  other.src = x.src; other.load();
  QA.next = { src: x.src, el: other, rec: rec.id };
}
function qaSync() {
  const b = $('#qPlay'); if (b) b.textContent = QA.on && QA.sn === S.qsn ? '⏸️ وقّف' : (QA.paused && QA.sn === S.qsn ? '▶️ كمّل' : '▶️ استمع');
  app.querySelectorAll('.ayah.playing').forEach(x => x.classList.remove('playing'));
  if (QA.on && QA.ayah && QA.mode !== 'surah') { const el = app.querySelector(`.ayah[data-a="${QA.ayah}"]`); if (el && QA.sn === S.qsn) { el.classList.add('playing'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
}
async function qaPlay(sn, a, retry) {
  await loadQuran();
  if (NATIVE) return qaPlayNative(sn, a, retry);   // بالتطبيق: بيضلّ شغّال لو طفيت الشاشة
  const rec = recNow(); qaAudio();
  const x = await audioFor(rec, sn, a);
  if (x.err) { toast(x.err); return qaStop(); }
  if (x.idx !== 'local' && !navigator.onLine) { toast('الاستماع بدّو نت 📶 (أو احفظ السورة عالتلفون)'); return qaStop(); }
  Object.assign(QA, { on: true, sn, ayah: a, mode: x.kind, timing: x.timing || null, cur: x });
  if (x.kind === 'surah' && a > 1 && !retry) toast('هالقارئ بيقرا السورة كاملة من أوّلها');
  // إذا الآية محضّرة بالمشغّل التاني، منبدّل فوراً
  if (QA.next && QA.next.src === x.src && QA.next.rec === rec.id) {
    const old = QA.audio; QA.audio = QA.next.el; QA.next = null;
    try { old.pause(); } catch {}
  } else {
    QA.els.forEach(e => { if (e !== QA.audio) { try { e.pause(); } catch {} } });
    if (QA.audio.src !== x.src) QA.audio.src = x.src;
  }
  const au = QA.audio;
  if (x.start != null) { const seek = () => { try { au.currentTime = x.start; } catch {} }; if (au.readyState >= 1) seek(); else au.onloadedmetadata = seek; }
  else if (x.kind === 'ayah' && au.currentTime > 0) { try { au.currentTime = 0; } catch {} }
  au.play().catch(e => { if (e && e.name === 'NotAllowedError') { toast('اكبس ▶️ مرّة تانية'); qaStop(); } });
  if (x.kind === 'ayah') qaPrepNext(rec, sn, a + 1);
  qSet('last', { s: sn, a });
  qaSync();
}
function qaStop() { if (NATIVE && QA.np) { QA.paused = false; QA.np.stop().catch(() => {}); } QA.on = false; QA.next = null; (QA.els || []).forEach(e => { try { e.pause(); } catch {} }); qaSync(); }
// آية وحدة بس (للتصحيح). القارئ اللي بيقرا سور كاملة بلا توقيت منستبدلو بالعفاسي.
async function playOnce(s, a, onEnd) {
  await loadQuran();
  let rec = recNow();
  if (!isKind(rec, 'ayah') && !isKind(rec, 'hosted') && !isKind(rec, 'timed')) { rec = RECITERS[0]; toast('🔊 التصحيح بصوت العفاسي'); }
  let x = await audioFor(rec, s, a);
  if (x.err || x.kind === 'surah') { rec = RECITERS[0]; x = await audioFor(rec, s, a); }
  const au = TS.audio || (TS.audio = new Audio());
  au.onended = onEnd || null; au.ontimeupdate = null;
  au.onerror = () => { if (x.idx !== 'local' && x.idx != null) { BAD.add(rec.id + ':' + x.idx); playOnce(s, a, onEnd); } else toast('ما قدرنا نشغّل الصوت — شيّك النت'); };
  au.src = x.src;
  if (x.start != null) {
    au.onloadedmetadata = () => { try { au.currentTime = x.start; } catch {} };
    au.ontimeupdate = () => { if (x.end && au.currentTime >= x.end) { au.pause(); au.ontimeupdate = null; onEnd && onEnd(); } };
  }
  au.play().catch(() => {});
}

// ---------- التلاوة بالخلفية (تطبيق الأندرويد) ----------
const NA = () => QA.np || (QA.np = Capacitor.registerPlugin('QuranAudio'));
async function qaPlayNative(sn, a, retry) {
  const rec = recNow(), P = NA();
  await initAudioDir();
  if (!QA.npLis) {
    QA.npLis = true;
    P.addListener('item', d => {
      const it = QA.list && QA.list[d.index]; if (!it || !QA.on || !it.a) return;
      QA.ayah = it.a; qSet('last', { s: QA.sn, a: it.a }); qaSync();
    });
    P.addListener('progress', d => {
      if (!QA.on || QA.mode !== 'timed' || !QA.timing) return;
      let a2 = QA.ayah; for (let i = 0; i < QA.timing.length; i++) if (d.pos + 450 >= QA.timing[i][0]) a2 = i + 1;
      if (a2 !== QA.ayah) { QA.ayah = a2; qSet('last', { s: QA.sn, a: a2 }); qaSync(); }
    });
    P.addListener('state', d => {
      if (d.state === 'playing') { QA.on = true; QA.paused = false; }
      else if (d.state === 'paused') { QA.on = false; QA.paused = true; }
      else { QA.on = false; QA.paused = false; }
      qaSync();
    });
    P.addListener('error', d => {
      const it = QA.list && QA.list[d.index]; if (!it || !QA.on) return;
      if (it.idx !== 'local') { BAD.add(QA.recId + ':' + it.idx); if (qaTooMany()) return; qaPlay(QA.sn, (QA.mode !== 'timed' && it.a) || QA.ayah, true); }
      else { toast('الملف المحفوظ خربان — امسحو ونزّلو من جديد'); QA.on = false; qaSync(); }
    });
  }
  const x = await audioFor(rec, sn, a, { raw: true });
  if (x.err) { toast(x.err); return qaStop(); }
  if (x.idx !== 'local' && !navigator.onLine) { toast('الاستماع بدّو نت 📶 (أو احفظ السورة عالتلفون)'); return qaStop(); }
  if (x.kind === 'surah' && a > 1 && !retry) toast('هالقارئ بيقرا السورة كاملة من أوّلها');
  const name = QURAN[sn - 1].n, list = [];
  if (x.kind === 'ayah') {
    for (let k = a; k <= QURAN[sn - 1].v.length; k++) {
      const y = k === a ? x : await audioFor(rec, sn, k, { raw: true });
      if (y.err) break;
      list.push({ url: y.src, title: `سورة ${name} — آية ${arNum(k)}`, a: k, idx: y.idx });
    }
  } else {
    list.push({ url: x.src, title: `سورة ${name}`, startMs: Math.round((x.start || 0) * 1000), a: x.kind === 'timed' ? a : 0, idx: x.idx });
  }
  Object.assign(QA, { on: true, paused: false, sn, ayah: a, mode: x.kind, timing: x.timing || null, cur: x, list, recId: rec.id });
  try { await P.play({ items: list.map(i => ({ url: i.url, title: i.title, startMs: i.startMs || 0 })), index: 0, subtitle: rec.n }); }
  catch (e) { toast(e.message || 'ما قدرنا نشغّل التلاوة'); QA.on = false; }
  qSet('last', { s: sn, a });
  qaSync();
}

// ---------- حفظ السورة عالتلفون (بلا نت بعدها) ----------
const audioStore = () => NATIVE ? tsPlugin() : null;
async function initAudioDir() { if (!NATIVE || AUDIO_DIR) return; try { AUDIO_DIR = (await audioStore().audioDir()).path; } catch {} }
async function dlSurah(rec, s, onProgress) {
  await initAudioDir(); if (!AUDIO_DIR) throw new Error('الحفظ عالتلفون بتطبيق الأندرويد بس');
  const x = await audioFor(rec, s, 1, { noLocal: true });
  if (x.err) throw new Error(x.err);
  let items, rec2;
  if (x.kind === 'ayah') {
    items = QURAN[s - 1].v.map((_, i) => ({ url: x.S.url(s, i + 1, QURAN.offsets[s - 1] + i + 1), path: `${rec.id}/${p3(s)}${p3(i + 1)}.mp3` }));
    rec2 = { kind: 'ayah' };
  } else {
    items = [{ url: x.src, path: `${rec.id}/${p3(s)}.mp3` }];
    rec2 = { kind: x.kind, timing: x.timing || null };
  }
  const id = rec.id + ':' + s;
  const P = audioStore();
  if (!S.dlLis) { S.dlLis = {}; P.addListener('audioDl', d => { const f = S.dlLis[d.id]; f && f(d.done, d.total); }); }
  S.dlLis[id] = onProgress;
  try { await P.downloadFiles({ id, items }); } finally { delete S.dlLis[id]; }
  const all = DL(); (all[rec.id] = all[rec.id] || {})[s] = rec2; qSet('dl', all);
}
async function rmSurah(rec, s) {
  const d = DL(); const r = d[rec.id] && d[rec.id][s]; if (!r) return;
  const paths = r.kind === 'ayah' ? QURAN[s - 1].v.map((_, i) => `${rec.id}/${p3(s)}${p3(i + 1)}.mp3`) : [`${rec.id}/${p3(s)}.mp3`];
  try { await audioStore().deleteAudio({ paths }); } catch {}
  delete d[rec.id][s]; qSet('dl', d);
}
async function dlButton(sn) {
  const b = $('#qSave'); if (!b) return;
  await initAudioDir();
  const rec = recNow(), saved = DL()[rec.id] && DL()[rec.id][sn];
  b.textContent = saved ? '✓ محفوظة' : '⬇️ احفظ';
  b.title = saved ? 'السورة محفوظة عالتلفون بصوت ' + rec.n : 'احفظ السورة عالتلفون لتسمعها بلا نت';
  b.onclick = async () => {
    if (S.dlBusy) return;
    if (saved) { if (confirm(`تمسح سورة ${QURAN[sn - 1].n} (${rec.n}) من التلفون؟`)) { await rmSurah(rec, sn); toast('انمسحت'); dlButton(sn); } return; }
    if (!navigator.onLine) return toast('الحفظ بدّو نت 📶');
    S.dlBusy = true;
    try {
      await dlSurah(rec, sn, (d, t) => { const x = $('#qSave'); if (x) x.textContent = `⬇️ ${arNum(Math.round(d / Math.max(1, t) * 100))}٪`; });
      toast(`✓ سورة ${QURAN[sn - 1].n} محفوظة — بتشتغل بلا نت`);
    } catch (e) { toast(e.message || 'ما زبط الحفظ'); }
    S.dlBusy = false; dlButton(sn);
  };
}

// ---------- التسميع ----------
// منحوّل الكلمة لشكل بسيط: بلا تشكيل ولا علامات وقف، والهمزات والتاء المربوطة موحّدة
function qNorm(w, keepDaggerAlef) {
  let s = w;
  if (keepDaggerAlef) {
    // الرسم العثماني ← النطق: الصلوٰة = الصلاة، علىٰ = علا، إبرٰهـۧم = إبراهيم
    s = s.replace(/[وى][\u064B-\u065F\u06D6-\u06ED]*\u0670/g, 'ا').replace(/\u06E7/g, 'ي');
  }
  s = s.replace(/\u0670/g, keepDaggerAlef ? 'ا' : '');
  s = s.replace(/[ؐ-ًؚ-ٟۖ-ۭـ]/g, '');
  s = s.replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ء/g, '');
  // المدّ: الحرف الممدود بيطلع مكرّر (الرحيييم) — منخلّيه حرف واحد
  return s.replace(/[^ء-ي]/g, '').replace(/(.)\1+/g, '$1');
}
// للمقارنة المرنة: بلا ألفات المدّ، والألف المقصورة بالآخر (سجى = سجا)
const noAlef = s => s.replace(/ا/g, '').replace(/ي$/, '');
function lev(a, b) {
  if (a === b) return 0; const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const qSim = (a, b) => (!a || !b) ? 0 : 1 - lev(a, b) / Math.max(a.length, b.length);
// الكلمة صحّ؟ لازم تكون نفسها بالحرف. الفرق الوحيد المسموح هو الألف
// (لأنّو الرسم العثماني والإملاء العادي بيختلفو فيها: ذلك = ذالك، السموات = السماوات).
// يعني «يعلمون» ≠ «تعلمون»، و«قالوا» ≠ «قال».
function qSame(e, h) {
  const x = noAlef(e), y = noAlef(h);
  if (x === y) return true;
  return false;
}
// منقارن الكلام المسموع بالكلمات المطلوبة بالترتيب.
// tentative: آخر كلمة لسّا عم تنلفظ (نتيجة جزئية) — ما منحكم عليها غلط.
function qAlign(expected, heardText, tentative, final) {
  const H = heardText.split(/\s+/).map(w => qNorm(w, true)).filter(Boolean);
  const st = expected.map(() => 'todo'), said = []; let i = 0;
  const sim1 = (k, h) => { const e = expected[k]; return Math.max(qSim(e.a, h), qSim(e.b, h), qSim(noAlef(e.b), noAlef(h))); };
  const okAt = (k, h) => k < expected.length && (qSame(expected[k].a, h) || qSame(expected[k].b, h));
  for (let x = 0; x < H.length && i < expected.length; x++) {
    const h = H[x], last = x === H.length - 1;
    let found = -1, used = 1, span = 1;
    const end = Math.min(expected.length, i + 4);
    for (let j = i; j < end && found < 0; j++) if (okAt(j, h)) found = j;
    // الكلمة انقسمت لكلمتين بالسمع (بسبب المدّ أو الوقف)
    if (found < 0 && x + 1 < H.length) for (let j = i; j < end && found < 0; j++) if (okAt(j, h + H[x + 1])) { found = j; used = 2; }
    // كلمتين لزقو ببعض بالسمع
    if (found < 0) for (let j = i; j + 1 < end && found < 0; j++) {
      if (qSame(expected[j].a + expected[j + 1].a, h) || qSame(expected[j].b + expected[j + 1].b, h)) { found = j; span = 2; }
    }
    // إذا قفز لقدّام (يعني في كلمات ناقصة)، لازم الكلمة اللي بعدها تأكّد —
    // ممكن تكون كلمة من حدا عم يحكي حدّك وصدفة بتشبه كلمة جايي
    if (found > i && found + span < expected.length) {
      const nx = x + used;
      if (nx < H.length) { if (!okAt(found + span, H[nx]) && !(nx + 1 < H.length && okAt(found + span, H[nx] + H[nx + 1]))) found = -2; }
      else if (!final) break;                          // لسّا ما منعرف، منستنّى
    }
    if (found === -2) continue;                        // حكي من برّا: منتجاهلو
    if (found >= 0) {
      for (let k = i; k < found; k++) st[k] = 'miss';
      for (let k = found; k < found + span; k++) st[k] = 'ok';
      i = found + span; x += used - 1;
    } else if (last && tentative) break;          // لسّا عم يلفظها
    else if (sim1(i, h) >= 0.4) {
      // كلمة غلط، ولّا حكي من حدا تاني؟ منشوف الكلمة اللي بعدها:
      const nx = H[x + 1];
      if (nx === undefined) { if (!final) break; st[i] = 'bad'; said[i] = h; i++; }
      else if (okAt(i, nx)) continue;                  // بعدها قريت نفس الكلمة صحّ: هيدي كانت حكي من برّا
      else { st[i] = 'bad'; said[i] = h; i++; }
    }
  }
  return { st, pos: i, said };
}

const TS = { on: false, rec: null, base: '', partial: '', words: [], hide: false, page: 0 };
// #tasmee3 (اختيار) · #tasmee3-s-a (من آية) · #tasmee3p-p (صفحة كاملة)
async function renderTasmee3(sn, from, page) {
  const version = S.routeVersion;
  if (TS.on) tsStop();
  TS.accept = false;
  const Q = await loadQuran(); await loadPages();
  if (version !== S.routeVersion) return;
  if (!sn && !page) { // اختيار
    const lastP = qGet('tsPage', qGet('lastPage', 1));
    app.innerHTML = `<div class="rhead"><div class="wrap"><div class="row"><h1>🎤 سمّع حفظك</h1><a class="seg" href="#quran" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div></div></div>
    <div class="wrap"><div class="card" style="margin-top:14px">
      <div class="field"><label>صفحة من المصحف</label><div style="display:flex;gap:8px"><input class="in" id="tsP" inputmode="numeric" value="${arNum(lastP)}" style="flex:1"><button class="btn" id="tsGoP">ابدأ 🎤</button></div></div>
      <div style="text-align:center;color:var(--muted);margin:6px 0">أو</div>
      <div class="field"><label>سورة</label><select class="in" id="tsS">${Q.map((s, i) => `<option value="${i + 1}">${arNum(i + 1)}. ${esc(s.n)}</option>`).join('')}</select></div>
      <div class="field"><label>من الآية</label><input class="in" id="tsA" inputmode="numeric" value="١"></div>
      <button class="btn block ghost" id="tsGo">ابدأ من هالآية 🎤</button>
      <div style="font-size:13px;color:var(--muted);margin-top:12px;line-height:1.8">💡 بتشوف الصفحة متل المصحف الورقي. التطبيق بيسمعك وبيقارن <b>الكلمات</b>: الصحّ بالأخضر، والناقصة أو الغلط بالأحمر. بس تخلص الصفحة، بتنتقل عالجاية. ما بيصحّح التجويد ولا مخارج الحروف.</div>
    </div></div>`;
    $('#tsGoP').onclick = () => { const p = Math.max(1, Math.min(604, parseInt(toLatin($('#tsP').value)) || 1)); location.hash = '#tasmee3p-' + p; };
    $('#tsGo').onclick = () => { const s = +$('#tsS').value, a = Math.max(1, Math.min(Q[s - 1].v.length, parseInt(toLatin($('#tsA').value)) || 1)); location.hash = `#tasmee3-${s}-${a}`; };
    return;
  }
  if (!page) page = pageOf(sn, from);
  page = Math.max(1, Math.min(604, page));
  qSet('tsPage', page);
  app.innerHTML = `<div class="rhead"><div class="wrap"><div class="row"><h1>🎤 تسميع — صفحة ${arNum(page)}</h1><a class="seg" href="#tasmee3" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:10px"><div class="bar" style="flex:1;margin-top:0"><i id="tsBar"></i></div><span id="tsCnt" style="font-size:13px;white-space:nowrap"></span></div></div></div>
  <div class="wrap">
    ${NATIVE ? `<div class="seg2" id="tsEng" style="margin-top:12px"><button data-e="google">🎤 عادي</button><button data-e="whisper">✨ دقيق (ترتيل)</button></div><div id="tsModel"></div>` : ''}
    <div class="sw" style="padding:10px 4px"><b>🙈 خبّي الآيات (للحفظ)</b><input type="checkbox" class="tg" id="tsHide" ${qGet('tsHide', false) ? 'checked' : ''}></div>
    <div id="mpWrap">${pageHTML(page)}</div>
    <div id="tsFix"></div>
    <div id="tsHeard" style="font-size:13px;color:var(--muted);min-height:20px;margin:8px 4px"></div>
    <div class="ts-bar">
      <button class="btn ghost sm" id="tsReset">من جديد</button>
      <button class="mic" id="tsMic">🎤</button>
      <button class="btn ghost sm" id="tsSkip">تخطّي كلمة</button>
    </div>
    <div style="text-align:center;padding-bottom:24px"><button class="linkbtn" id="tsDone">خلصت؟ فرجيني غلطاتي</button></div>
    <div class="mp-nav">
      <button class="btn ghost sm" id="tsNextP" ${page >= 604 ? 'disabled' : ''}>الصفحة التالية</button>
      <button class="btn ghost sm" id="tsPrevP" ${page <= 1 ? 'disabled' : ''}>الصفحة السابقة</button>
    </div>
  </div>`;
  const pg = app.querySelector('.mpage');
  fitWhenReady(pg);
  // كلمات الصفحة بالترتيب (من الآية المختارة إذا في)
  const words = []; let started = !sn;
  pg.querySelectorAll('.mw:not(.mw-end)').forEach(el => {
    const s = +el.dataset.s, a = +el.dataset.a, i = +el.dataset.i;
    if (!started && s === sn && a === from) started = true;
    if (!started) { el.classList.add('mw-pre'); return; }
    const w = toks(s, a)[i], a1 = qNorm(w, false), b1 = qNorm(w, true);
    if (a1 || b1) words.push({ w, a: a1, b: b1, s, ayah: a, i, el });
  });
  Object.assign(TS, { words, sn: words[0] ? words[0].s : sn, page, base: '', partial: '', done: false, summed: false, lastPos: -1, hide: qGet('tsHide', false), seen: new Set() });
  TS.accept = true;
  if (NATIVE) tsEngineUI();
  $('#tsHide').onchange = e => { TS.hide = e.target.checked; qSet('tsHide', TS.hide); tsPaint(); };
  $('#tsMic').onclick = () => TS.on ? tsStop() : tsStart();
  $('#tsReset').onclick = () => { tsStop(); TS.accept = false; TS.base = ''; TS.partial = ''; TS.done = false; TS.summed = false; TS.lastPos = -1; TS.seen = new Set(); $('#tsFix').innerHTML = ''; tsPaint(); };
  $('#tsDone').onclick = () => { tsStop(); TS.done = true; tsPaint(); };
  const goPage = (n, auto) => { if (n < 1 || n > 604) return; TS.autostart = !!auto; location.hash = '#tasmee3p-' + n; };
  $('#tsNextP').onclick = () => goPage(page + 1, TS.on);
  $('#tsPrevP').onclick = () => goPage(page - 1, TS.on);
  swipe(pg, () => goPage(page + 1, TS.on), () => goPage(page - 1, TS.on));
  TS.goPage = goPage;
  // كبسة على كلمة حمرا: بيفرجيك الصحّ وبيسمّعك الآية
  pg.querySelector('.mp-body').onclick = e => { const el = e.target.closest('.w-miss,.w-bad'); if (!el) return; const k = TS.words.findIndex(x => x.el === el); if (k >= 0) tsShowFix(k, true); };
  $('#tsSkip').onclick = () => { if (TS.partial) { TS.base += ' ' + TS.partial; TS.partial = ''; } const r = qAlign(TS.words, TS.base.trim(), false, true); TS.base += ' ' + TS.words[Math.min(TS.words.length - 1, r.pos)].b; tsPaint(); };
  tsPaint();
  if (TS.autostart) { TS.autostart = false; setTimeout(() => { if (!TS.on && location.hash === '#tasmee3p-' + page) tsStart(); }, 300); }
}
function tsResult() {
  const r = qAlign(TS.words, (TS.base + ' ' + TS.partial).trim(), !!TS.partial, !!TS.done);
  // الغلطة ما منعتبرها إلّا إذا كمّلت بعدها صحّ، أو خلّصت التسميع — هيك ما منظلمك وانت بعدك عم تقرا
  if (!TS.done) {
    let lastOk = -1; r.st.forEach((x, k) => { if (x === 'ok') lastOk = k; });
    r.st = r.st.map((x, k) => (x === 'miss' || x === 'bad') && k > lastOk ? 'todo' : x);
    r.pos = lastOk + 1;
  }
  return r;
}
function tsPaint() {
  if (!TS.words.length || !document.body.contains(TS.words[0].el)) return;
  const { st, pos, said } = tsResult(); TS.said = said;
  // غلطة جديدة: هزّة خفيفة وتصحيح فوري
  st.forEach((x, k) => { if ((x === 'miss' || x === 'bad') && !TS.seen.has(k)) { TS.seen.add(k); try { navigator.vibrate && navigator.vibrate(150); } catch {} tsShowFix(k); } });
  TS.words.forEach((x, k) => {
    const c = x.el.classList;
    c.toggle('w-ok', st[k] === 'ok'); c.toggle('w-miss', st[k] === 'miss'); c.toggle('w-bad', st[k] === 'bad');
    c.toggle('w-next', st[k] === 'todo' && k === pos);
    c.toggle('w-hid', TS.hide && st[k] === 'todo');
  });
  // رقم الآية بيبيّن بس تخلص الآية (بوضع الحفظ)
  app.querySelectorAll('.mpage .mw-end').forEach(e => {
    const s = +e.dataset.s, a = +e.dataset.a, idx = TS.words.map((w, k) => w.s === s && w.ayah === a ? k : -1).filter(k => k >= 0);
    e.classList.toggle('w-hid', TS.hide && idx.length > 0 && idx.some(k => st[k] === 'todo'));
  });
  const ok = st.filter(x => x === 'ok').length, err = st.filter(x => x === 'miss' || x === 'bad').length;
  $('#tsBar').style.width = (pos / TS.words.length * 100) + '%';
  $('#tsCnt').textContent = `✓ ${arNum(ok)}  ✗ ${arNum(err)}`;
  if (pos >= TS.words.length && TS.on) { TS.wasOn = true; tsStop(); TS.done = true; return tsPaint(); }
  if (TS.done && !TS.summed) { TS.summed = true; tsSummary(st); }
  const nx = TS.words[pos]; if (nx && TS.on && TS.lastPos !== pos) { TS.lastPos = pos; const r = nx.el.getBoundingClientRect(); if (r.top < 80 || r.bottom > innerHeight - 140) nx.el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
async function tsStart() {
  if (NATIVE && tsEngine() === 'whisper' && !(await tsModelReady())) { tsEngineUI(); return toast('نزّل ملف التسميع الدقيق أوّل ⬇️'); }
  if (TS.done) $('#tsReset')?.click();
  TS.on = true; TS.accept = true; $('#tsMic')?.classList.add('on'); $('#tsHeard') && ($('#tsHeard').textContent = '🎙️ عم نسمعك… اقرا');
  if (NATIVE) {
    const T = tsPlugin();
    if (!TS.lis) {
      TS.lis = true;
      T.addListener('partial', d => { if (!TS.on || !TS.accept) return; TS.partial = d.text || ''; $('#tsHeard') && ($('#tsHeard').textContent = '🎙️ ' + TS.partial); tsPaint(); });
      // بالتسميع الدقيق آخر قطعة ممكن توصل بعد ما توقّف — منقبلها
      T.addListener('final', d => { if (!TS.accept || (!TS.on && TS.eng !== 'whisper')) return; if (d.text) TS.base += ' ' + d.text; TS.partial = ''; tsPaint(); });
      T.addListener('error', d => { toast(d.message || 'ما زبط الميكروفون'); });
      T.addListener('state', d => {
        if (d.status === 'stopped' && TS.on) tsStop();
        if (d.status === 'loading' && TS.on) $('#tsHeard') && ($('#tsHeard').textContent = '⏳ عم نحضّر التسميع الدقيق…');
        if (d.status === 'listening' && TS.on) $('#tsHeard') && ($('#tsHeard').textContent = '🎙️ عم نسمعك… اقرا');
      });
    }
    TS.eng = tsEngine();
    try { await T.start({ engine: TS.eng }); } catch (e) { toast(e.message || 'ما زبط الميكروفون'); tsStop(); }
    return;
  }
  const C = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!C) { toast('متصفحك ما بيدعم التسميع — جرّب Chrome أو تطبيق الأندرويد'); return tsStop(); }
  const r = new C(); TS.web = r;
  r.lang = 'ar-SA'; r.continuous = true; r.interimResults = true;
  r.onresult = ev => { if (!TS.on) return;
    let fin = '', part = '';
    for (let k = ev.resultIndex; k < ev.results.length; k++) (ev.results[k].isFinal ? (fin += ' ' + ev.results[k][0].transcript) : (part += ' ' + ev.results[k][0].transcript));
    if (fin) TS.base += ' ' + fin; TS.partial = part;
    $('#tsHeard') && ($('#tsHeard').textContent = '🎙️ ' + (part || fin).trim()); tsPaint();
  };
  r.onerror = e => { if (e.error === 'not-allowed') { toast('لازم تسمح بالميكروفون'); tsStop(); } };
  r.onend = () => { if (TS.on && TS.web === r) try { r.start(); } catch {} };
  try { r.start(); } catch { tsStop(); }
}
function tsStop() {
  TS.on = false; $('#tsMic')?.classList.remove('on');
  if ($('#tsHeard')) $('#tsHeard').textContent = '';
  try { if (NATIVE) { const p = tsPlugin().stop(); p && p.catch && p.catch(() => {}); } else if (TS.web) { const w = TS.web; TS.web = null; w.stop(); } } catch {}
  // بالدقيق آخر قطعة جايي كنتيجة نهائية، فما منزيد المبدئية
  if (TS.partial && TS.eng !== 'whisper') TS.base += ' ' + TS.partial;
  TS.partial = '';
}

// ---------- التصحيح ----------
function tsShowFix(k, play) {
  const x = TS.words[k], box = $('#tsFix'); if (!x || !box) return;
  const st = tsResult().st[k], said = TS.said && TS.said[k];
  box.innerHTML = `<div class="fix">
    <div class="fix-h">${st === 'miss' ? '⚠️ نسيت كلمة' : '⚠️ في كلمة غلط'} — ${esc(QURAN[x.s - 1].n)} آية ${arNum(x.ayah)}</div>
    ${st === 'bad' && said ? `<div class="fix-row"><span>انت قلت:</span><b class="fix-bad">${esc(said)}</b></div>` : ''}
    <div class="fix-row"><span>الصحيح:</span><b class="fix-ok">${esc(x.w)}</b></div>
    <div class="fix-ayah">${tsAyahHtml(x)}</div>
    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn sm" id="fxPlay">🔊 اسمع الآية صحّ</button>
      <button class="btn sm ghost" id="fxClose">تمام</button>
    </div></div>`;
  $('#fxPlay').onclick = () => tsPlayAyah(x.s, x.ayah);
  $('#fxClose').onclick = () => { box.innerHTML = ''; };
  if (play) tsPlayAyah(x.s, x.ayah);
}
// الآية كاملة والكلمة الغلط معلّمة
function tsAyahHtml(x) {
  return toks(x.s, x.ayah).map((w, i) => `<span class="${i === x.i ? 'fix-mark' : ''}">${esc(w)}</span>`).join(' ') + ` <span class="fix-num">${arNum(x.ayah)}</span>`;
}
// منوقّف الميكروفون، منسمّع الآية بصوت القارئ، وبعدين منرجع نسمع
function tsPlayAyah(s, a) {
  if (!navigator.onLine) return toast('سماع التصحيح بدّو نت 📶');
  const wasOn = TS.on; if (wasOn) tsStop();
  const page = TS.page;
  playOnce(s, a, () => { if (wasOn && location.hash === '#tasmee3p-' + page || wasOn && location.hash.startsWith('#tasmee3-')) tsStart(); });
  toast('🔊 اسمع وردّد ورا القارئ');
}
function tsSummary(st) {
  const bad = st.map((x, k) => (x === 'miss' || x === 'bad') ? k : -1).filter(k => k >= 0);
  const box = $('#tsFix'); if (!box) return;
  const next = TS.page < 604 ? `<button class="btn block" id="fxNext" style="margin-top:10px">كمّل عالصفحة ${arNum(TS.page + 1)} 🎤</button>` : '';
  if (!bad.length) {
    box.innerHTML = `<div class="fix" style="text-align:center"><div style="font-size:34px">🌟</div><div class="fix-h" style="color:var(--ok)">ما شاء الله! سمّعت الصفحة بلا ولا غلطة</div>${next}</div>`;
    // الصفحة كاملة صحّ: منكمّل لحالنا عالجاية
    if (TS.wasOn && TS.page < 604) { TS.wasOn = false; const p = TS.page; setTimeout(() => { if (location.hash === '#tasmee3p-' + p || location.hash.startsWith('#tasmee3-')) TS.goPage(p + 1, true); }, 1800); }
  } else {
    box.innerHTML = `<div class="fix"><div class="fix-h">خلصت الصفحة — عندك ${arNum(bad.length)} ${bad.length === 1 ? 'غلطة' : 'غلطات'}. هيدي التصحيحات:</div>
      ${bad.map(k => `<div class="fix-row" style="cursor:pointer" data-k="${k}"><span>آية ${arNum(TS.words[k].ayah)}:</span>${st[k] === 'bad' && TS.said[k] ? `<b class="fix-bad">${esc(TS.said[k])}</b><span>الصحيح</span>` : '<span>نسيت</span>'}<b class="fix-ok">${esc(TS.words[k].w)}</b><span style="margin-inline-start:auto">🔊</span></div>`).join('')}
      <button class="btn block ghost" id="fxAgain" style="margin-top:10px">سمّع الصفحة مرّة تانية</button>${next}</div>`;
    box.querySelectorAll('[data-k]').forEach(r => r.onclick = () => { const w = TS.words[+r.dataset.k]; tsPlayAyah(w.s, w.ayah); });
    $('#fxAgain').onclick = () => $('#tsReset').click();
    TS.wasOn = false;
  }
  const n = $('#fxNext'); if (n) n.onclick = () => TS.goPage(TS.page + 1, true);
  box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// ---------- التسميع الدقيق (نموذج ترتيل عالتلفون) ----------
const MODEL_URL = 'https://github.com/ahmadelhaj0/ahmadthikr.github.io/releases/download/model-v1/quran-whisper-base-q8_0.bin';
const tsEngine = () => qGet('engine', 'google');
const tsPlugin = () => TS.rec || (TS.rec = Capacitor.registerPlugin('Tasmee3'));
async function tsModelReady() { try { return !!(await tsPlugin().modelStatus()).ready; } catch { return false; } }
const MB = b => arNum(Math.round(b / 1048576));
async function tsEngineUI() {
  const seg = $('#tsEng'), box = $('#tsModel'); if (!seg || !box) return;
  const eng = tsEngine();
  seg.querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.e === eng); b.onclick = () => { if (TS.on) tsStop(); qSet('engine', b.dataset.e); tsEngineUI(); }; });
  if (eng !== 'whisper') { box.innerHTML = ''; return; }
  let st = {}; try { st = await tsPlugin().modelStatus(); } catch {}
  if (st.supported === false) { box.innerHTML = `<div class="fix" style="border-color:var(--line)">هالتلفون ما بيدعم التسميع الدقيق 😕 استعمل العادي.</div>`; return; }
  if (st.ready) { box.innerHTML = `<div class="mdl ok">✨ التسميع الدقيق جاهز — بيشتغل بلا نت. <button class="linkbtn" id="mdlDel">مسح الملف (${MB(st.size)} ميغا)</button></div>`;
    $('#mdlDel').onclick = async () => { if (!confirm('أكيد بدّك تمسح ملف التسميع الدقيق؟')) return; await tsPlugin().deleteModel(); qSet('engine', 'google'); tsEngineUI(); };
    return; }
  if (TS.dl) return tsDlPaint();
  box.innerHTML = `<div class="mdl">
    <div style="font-weight:800;margin-bottom:6px">✨ التسميع الدقيق</div>
    <div style="font-size:13px;line-height:1.8;color:var(--muted)">بيستعمل نموذج ترتيل المدرّب عالتلاوة، شغّال عالتلفون نفسو. أدقّ بالتلاوة والمدود، بس التصحيح بيجي بعد ثانية أو تنتين.<br>بدّو <b>تنزيل مرّة وحدة</b> (حوالي ٨٠ ميغا) — الأحسن عالـ WiFi. بعدها بيشتغل بلا نت.</div>
    <button class="btn block" id="mdlGo" style="margin-top:10px">⬇️ نزّل التسميع الدقيق</button></div>`;
  $('#mdlGo').onclick = tsDownload;
}
function tsDlPaint() {
  const box = $('#tsModel'); if (!box || !TS.dl) return;
  const { done, total } = TS.dl, pct = total ? Math.round(done / total * 100) : 0;
  box.innerHTML = `<div class="mdl"><div style="font-weight:800">⬇️ عم ينزل… ${arNum(pct)}٪</div>
    <div class="bar" style="margin:8px 0"><i style="width:${pct}%"></i></div>
    <div style="font-size:12px;color:var(--muted)">${MB(done)} من ${total ? MB(total) : '؟'} ميغا — فيك تضلّ عالصفحة أو تفلّ وترجع</div>
    <button class="linkbtn" id="mdlCancel" style="margin-top:6px">إلغاء</button></div>`;
  $('#mdlCancel').onclick = () => tsPlugin().cancelDownload();
}
async function tsDownload() {
  if (!navigator.onLine) return toast('التنزيل بدّو نت 📶');
  const P = tsPlugin();
  TS.dl = { done: 0, total: 0 }; tsDlPaint();
  if (!TS.dlLis) { TS.dlLis = true; P.addListener('download', d => { TS.dl = { done: d.done, total: d.total }; tsDlPaint(); }); }
  try { await P.downloadModel({ url: MODEL_URL }); TS.dl = null; toast('✨ التسميع الدقيق جاهز!'); }
  catch (e) { TS.dl = null; toast(e.message || 'ما زبط التنزيل'); }
  tsEngineUI();
}

// ============ القرآن الكريم: قراءة، علامة، تلاوة بالصوت، وتسميع ============
// النصّ: الرسم العثماني من موسوعة القرآن الكريم (quranenc.com) عبر حزمة quran-json — ما في ولا حرف مكتوب باليد.
let QURAN = null;
async function loadQuran() {
  if (QURAN) return QURAN;
  const r = await fetch('quran/quran.json');
  if (!r.ok) throw new Error('ما قدرنا نحمّل المصحف');
  QURAN = await r.json();
  QURAN.offsets = []; let n = 0;
  for (const s of QURAN) { QURAN.offsets.push(n); n += s.v.length; }
  return QURAN;
}
const arNum = n => Number(n).toLocaleString('ar-EG');
const RECITERS = [
  { id: 'ar.alafasy', br: 128, n: 'مشاري العفاسي' },
  { id: 'ar.husary', br: 128, n: 'محمود خليل الحصري' },
  { id: 'ar.minshawi', br: 128, n: 'محمد صدّيق المنشاوي' },
  { id: 'ar.abdulbasit', br: 192, n: 'عبد الباسط عبد الصمد' },
];
const qGet = (k, d) => { try { return JSON.parse(localStorage.getItem('q:' + k)) ?? d; } catch { return d; } };
const qSet = (k, v) => localStorage.setItem('q:' + k, JSON.stringify(v));

// ---------- لائحة السور ----------
async function renderQuran() {
  app.innerHTML = `<div class="hero" style="padding-bottom:56px"><div class="wrap"><h1>📖 القرآن الكريم</h1><div class="sub">قراءة · استماع · تسميع</div></div></div>
  <div class="wrap pull"><div class="card empty">عم نحمّل المصحف…</div></div>`;
  let Q; try { Q = await loadQuran(); } catch (e) { app.querySelector('.pull').innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  const last = qGet('last', null), mark = qGet('mark', null);
  const cont = (x, label, ic) => x ? `<a class="qcont" href="#quran-${x.s}-${x.a}"><b>${ic}</b><div><div style="font-weight:800">${label}</div><div style="font-size:13px;color:var(--muted)">سورة ${esc(Q[x.s - 1].n)} — آية ${arNum(x.a)}</div></div></a>` : '';
  app.querySelector('.pull').innerHTML = `
    ${cont(last, 'كمّل من وين وقفت', '📍')}${cont(mark, 'العلامة', '🔖')}
    <a class="qcont" href="#tasmee3"><b>🎤</b><div><div style="font-weight:800">سمّع حفظك</div><div style="font-size:13px;color:var(--muted)">اقرا بصوتك والتطبيق بيقلّك وين غلطت</div></div></a>
    <input class="in" id="qSearch" placeholder="🔎 دوّر على سورة (اسم أو رقم)" style="margin:6px 0 12px">
    <div class="card" id="qList" style="padding:6px 12px"></div>`;
  const list = q => Q.map((s, i) => ({ s, i })).filter(({ s, i }) => !q || s.n.includes(q) || String(i + 1) === q || arNum(i + 1) === q)
    .map(({ s, i }) => `<a class="qrow" href="#quran-${i + 1}"><span class="qn">${arNum(i + 1)}</span><span class="qname">${esc(s.n)}</span><span class="qmeta">${s.t === 'م' ? 'مكّية' : 'مدنيّة'} · ${arNum(s.v.length)} آية</span></a>`).join('') || '<div class="empty">ما في سورة بهالاسم</div>';
  $('#qList').innerHTML = list('');
  $('#qSearch').oninput = e => { $('#qList').innerHTML = list(e.target.value.trim().replace(/^سورة\s*/, '')); };
}

// ---------- قراءة سورة ----------
async function renderSurah(sn, startAyah) {
  const Q = await loadQuran(); const s = Q[sn - 1]; if (!s) { location.hash = '#quran'; return; }
  const mark = qGet('mark', null);
  S.qsn = sn;
  app.innerHTML = `
  <div class="rhead"><div class="wrap"><div class="row"><h1>📖 سورة ${esc(s.n)}</h1><a class="seg" href="#quran" style="padding:6px 12px;color:#fff;text-decoration:none">السور</a></div>
    <div style="display:flex;gap:8px;margin-top:10px;align-items:center">
      <button class="btn sm gold" id="qPlay">▶️ استمع</button>
      <select class="in" id="qRec" style="width:auto;flex:1;padding:8px;background:rgba(255,255,255,.12);color:#fff;border-color:rgba(255,255,255,.25)">${RECITERS.map(r => `<option value="${r.id}" ${qGet('rec', 'ar.alafasy') === r.id ? 'selected' : ''} style="color:#000">${r.n}</option>`).join('')}</select>
      <a class="btn sm ghost" href="#tasmee3-${sn}-1" style="color:#fff;border-color:rgba(255,255,255,.5)">🎤 سمّع</a>
    </div></div></div>
  <div class="wrap">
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
  $('#qRec').onchange = e => { qSet('rec', e.target.value); if (QA.on) qaPlay(sn, QA.ayah); };
  $('#qPlay').onclick = () => QA.on && QA.sn === sn ? qaStop() : qaPlay(sn, 1);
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
  if (startAyah > 1) setTimeout(() => { const el = app.querySelector(`.ayah[data-a="${startAyah}"]`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); } }, 50);
  else qSet('last', { s: sn, a: 1 });
  qaSync();
}

// ---------- التلاوة بالصوت (آية آية، بدّا نت) ----------
const QA = { on: false, sn: 0, ayah: 0, audio: null };
function qaUrl(sn, a) {
  const rec = RECITERS.find(r => r.id === qGet('rec', 'ar.alafasy')) || RECITERS[0];
  return `https://cdn.islamic.network/quran/audio/${rec.br}/${rec.id}/${QURAN.offsets[sn - 1] + a}.mp3`;
}
function qaSync() {
  const b = $('#qPlay'); if (b) b.textContent = QA.on && QA.sn === S.qsn ? '⏸️ وقّف' : '▶️ استمع';
  app.querySelectorAll('.ayah.playing').forEach(x => x.classList.remove('playing'));
  if (QA.on) { const el = app.querySelector(`.ayah[data-a="${QA.ayah}"]`); if (el && QA.sn === S.qsn) { el.classList.add('playing'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
}
async function qaPlay(sn, a) {
  await loadQuran();
  if (!navigator.onLine) return toast('الاستماع بدّو نت 📶');
  if (!QA.audio) {
    QA.audio = new Audio();
    QA.audio.onended = () => { if (!QA.on) return; const n = QURAN[QA.sn - 1].v.length; if (QA.ayah < n) qaPlay(QA.sn, QA.ayah + 1); else qaStop(); };
    QA.audio.onerror = () => { if (QA.on) { toast('ما قدرنا نشغّل الصوت — شيّك النت'); qaStop(); } };
  }
  Object.assign(QA, { on: true, sn, ayah: a });
  QA.audio.src = qaUrl(sn, a);
  QA.audio.play().catch(() => { toast('اكبس ▶️ مرّة تانية'); qaStop(); });
  // نحمّل الآية الجاية مسبقاً
  if (a < QURAN[sn - 1].v.length) { const pre = new Audio(); pre.preload = 'auto'; pre.src = qaUrl(sn, a + 1); }
  qSet('last', { s: sn, a });
  qaSync();
}
function qaStop() { QA.on = false; try { QA.audio && QA.audio.pause(); } catch {} qaSync(); }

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

const TS = { on: false, rec: null, base: '', partial: '', words: [], hide: false, sn: 0, from: 1 };
async function renderTasmee3(sn, from) {
  if (TS.on) tsStop();
  TS.accept = false;
  const Q = await loadQuran();
  if (!sn) { // اختيار السورة
    const last = qGet('last', null);
    app.innerHTML = `<div class="rhead"><div class="wrap"><div class="row"><h1>🎤 سمّع حفظك</h1><a class="seg" href="#quran" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div></div></div>
    <div class="wrap"><div class="card" style="margin-top:14px">
      <div class="field"><label>السورة</label><select class="in" id="tsS">${Q.map((s, i) => `<option value="${i + 1}" ${last && last.s === i + 1 ? 'selected' : ''}>${arNum(i + 1)}. ${esc(s.n)}</option>`).join('')}</select></div>
      <div class="field"><label>من الآية</label><input class="in" id="tsA" type="number" min="1" value="1" inputmode="numeric"></div>
      <button class="btn block" id="tsGo">ابدأ 🎤</button>
      <div style="font-size:13px;color:var(--muted);margin-top:12px;line-height:1.8">💡 التطبيق بيسمعك وبيقارن <b>الكلمات</b> بالمصحف: بيعلّم الكلمة الصحّ بالأخضر، والناقصة أو الغلط بالأحمر. ما بيصحّح التجويد ولا مخارج الحروف.</div>
    </div></div>`;
    $('#tsGo').onclick = () => { const s = +$('#tsS').value, a = Math.max(1, Math.min(Q[s - 1].v.length, +$('#tsA').value || 1)); location.hash = `#tasmee3-${s}-${a}`; };
    return;
  }
  const s = Q[sn - 1]; from = Math.max(1, Math.min(s.v.length, from || 1));
  // الكلمات من الآية المختارة لآخر السورة (أو ٣٠ آية كحدّ أقصى)
  const words = [];
  for (let a = from; a <= Math.min(s.v.length, from + 29); a++)
    s.v[a - 1].split(/\s+/).forEach(w => { const a1 = qNorm(w, false), b1 = qNorm(w, true); if (a1 || b1) words.push({ w, a: a1, b: b1, ayah: a }); });
  Object.assign(TS, { words, sn, from, base: '', partial: '', done: false, summed: false, lastPos: -1, hide: qGet('tsHide', false) });
  app.innerHTML = `<div class="rhead"><div class="wrap"><div class="row"><h1>🎤 ${esc(s.n)} — من آية ${arNum(from)}</h1><a class="seg" href="#tasmee3" style="padding:6px 12px;color:#fff;text-decoration:none">رجوع</a></div>
    <div style="display:flex;align-items:center;gap:10px;margin-top:10px"><div class="bar" style="flex:1;margin-top:0"><i id="tsBar"></i></div><span id="tsCnt" style="font-size:13px;white-space:nowrap"></span></div></div></div>
  <div class="wrap">
    ${NATIVE ? `<div class="seg2" id="tsEng" style="margin-top:12px"><button data-e="google">🎤 عادي</button><button data-e="whisper">✨ دقيق (ترتيل)</button></div><div id="tsModel"></div>` : ''}
    <div class="sw" style="padding:10px 4px"><b>🙈 خبّي الآيات (للحفظ)</b><input type="checkbox" class="tg" id="tsHide" ${TS.hide ? 'checked' : ''}></div>
    <div class="mushaf"><p class="qtext" id="tsText"></p></div>
    <div id="tsFix"></div>
    <div id="tsHeard" style="font-size:13px;color:var(--muted);min-height:20px;margin:8px 4px"></div>
    <div style="display:flex;gap:10px;justify-content:center;align-items:center;padding:8px 0 30px">
      <button class="btn ghost sm" id="tsReset">من جديد</button>
      <button class="mic" id="tsMic">🎤</button>
      <button class="btn ghost sm" id="tsSkip">تخطّي كلمة</button>
    </div>
    <div style="text-align:center;margin-top:-18px;padding-bottom:24px"><button class="linkbtn" id="tsDone">خلصت؟ فرجيني غلطاتي</button>
    </div>
  </div>`;
  TS.accept = true;
  if (NATIVE) tsEngineUI();
  $('#tsHide').onchange = e => { TS.hide = e.target.checked; qSet('tsHide', TS.hide); tsPaint(); };
  $('#tsMic').onclick = () => TS.on ? tsStop() : tsStart();
  $('#tsReset').onclick = () => { tsStop(); TS.accept = false; TS.base = ''; TS.partial = ''; TS.done = false; TS.summed = false; TS.lastPos = -1; TS.seen = new Set(); $('#tsFix').innerHTML = ''; tsPaint(); };
  $('#tsDone').onclick = () => { tsStop(); TS.done = true; tsPaint(); };
  TS.seen = new Set();
  // كبسة على كلمة حمرا: بيفرجيك الصحّ وبيسمّعك الآية
  $('#tsText').onclick = e => { const w = e.target.closest('.w-miss,.w-bad'); if (w) tsShowFix(+w.dataset.k, true); };
  $('#tsSkip').onclick = () => { if (TS.partial) { TS.base += ' ' + TS.partial; TS.partial = ''; } const r = qAlign(TS.words, TS.base.trim(), false, true); TS.base += ' ' + TS.words[Math.min(TS.words.length - 1, r.pos)].b; tsPaint(); };
  tsPaint();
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
  const box = $('#tsText'); if (!box) return;
  const { st, pos, said } = tsResult(); TS.said = said;
  // غلطة جديدة: هزّة خفيفة وتصحيح فوري
  st.forEach((x, k) => { if ((x === 'miss' || x === 'bad') && !TS.seen.has(k)) { TS.seen.add(k); try { navigator.vibrate && navigator.vibrate(150); } catch {} tsShowFix(k); } });
  let html = '', lastAyah = 0;
  TS.words.forEach((x, k) => {
    if (x.ayah !== lastAyah && lastAyah) html += `<span class="anum">﴿${arNum(lastAyah)}﴾</span> `;
    lastAyah = x.ayah;
    const cls = st[k] === 'ok' ? 'w-ok' : st[k] === 'miss' ? 'w-miss' : st[k] === 'bad' ? 'w-bad' : (k === pos ? 'w-next' : '');
    const hidden = TS.hide && st[k] === 'todo';
    html += `<span class="w ${cls} ${hidden ? 'w-hid' : ''}" data-k="${k}">${hidden ? '••••' : esc(x.w)}</span> `;
  });
  if (lastAyah) html += `<span class="anum">﴿${arNum(lastAyah)}﴾</span>`;
  box.innerHTML = html;
  const ok = st.filter(x => x === 'ok').length, err = st.filter(x => x === 'miss' || x === 'bad').length;
  $('#tsBar').style.width = (pos / TS.words.length * 100) + '%';
  $('#tsCnt').textContent = `✓ ${arNum(ok)}  ✗ ${arNum(err)}`;
  if (pos >= TS.words.length && TS.on) { tsStop(); TS.done = true; return tsPaint(); }
  if (TS.done && !TS.summed) { TS.summed = true; tsSummary(st); }
  const nx = box.querySelector('.w-next'); if (nx && TS.on && TS.lastPos !== pos) { TS.lastPos = pos; nx.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
}
async function tsStart() {
  if (NATIVE && tsEngine() === 'whisper' && !(await tsModelReady())) { tsEngineUI(); return toast('نزّل ملف التسميع الدقيق أوّل ⬇️'); }
  TS.on = true; TS.accept = true; $('#tsMic')?.classList.add('on'); $('#tsHeard').textContent = '🎙️ عم نسمعك… اقرا';
  if (NATIVE) {
    const T = TS.rec || (TS.rec = Capacitor.registerPlugin('Tasmee3'));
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
  const r = new C(); TS.rec = r;
  r.lang = 'ar-SA'; r.continuous = true; r.interimResults = true;
  r.onresult = ev => { if (!TS.on) return;
    let fin = '', part = '';
    for (let k = ev.resultIndex; k < ev.results.length; k++) (ev.results[k].isFinal ? (fin += ' ' + ev.results[k][0].transcript) : (part += ' ' + ev.results[k][0].transcript));
    if (fin) TS.base += ' ' + fin; TS.partial = part;
    $('#tsHeard').textContent = '🎙️ ' + (part || fin).trim(); tsPaint();
  };
  r.onerror = e => { if (e.error === 'not-allowed') { toast('لازم تسمح بالميكروفون'); tsStop(); } };
  r.onend = () => { if (TS.on) try { r.start(); } catch {} };
  try { r.start(); } catch { tsStop(); }
}
function tsStop() {
  TS.on = false; $('#tsMic')?.classList.remove('on');
  if ($('#tsHeard')) $('#tsHeard').textContent = '';
  try { const p = TS.rec && TS.rec.stop(); p && p.catch && p.catch(() => {}); } catch {}
  // بالدقيق آخر قطعة جايي كنتيجة نهائية، فما منزيد المبدئية
  if (TS.partial && TS.eng !== 'whisper') TS.base += ' ' + TS.partial;
  TS.partial = '';
}

// ---------- التصحيح ----------
function tsShowFix(k, play) {
  const x = TS.words[k], box = $('#tsFix'); if (!x || !box) return;
  const st = tsResult().st[k], said = TS.said && TS.said[k];
  box.innerHTML = `<div class="fix">
    <div class="fix-h">${st === 'miss' ? '⚠️ نسيت كلمة' : '⚠️ في كلمة غلط'} — آية ${arNum(x.ayah)}</div>
    ${st === 'bad' && said ? `<div class="fix-row"><span>انت قلت:</span><b class="fix-bad">${esc(said)}</b></div>` : ''}
    <div class="fix-row"><span>الصحيح:</span><b class="fix-ok">${esc(x.w)}</b></div>
    <div class="fix-ayah">${tsAyahHtml(x.ayah, k)}</div>
    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn sm" id="fxPlay">🔊 اسمع الآية صحّ</button>
      <button class="btn sm ghost" id="fxClose">تمام</button>
    </div></div>`;
  $('#fxPlay').onclick = () => tsPlayAyah(x.ayah);
  $('#fxClose').onclick = () => { box.innerHTML = ''; };
  if (play) tsPlayAyah(x.ayah);
}
// الآية كاملة والكلمة الغلط معلّمة
function tsAyahHtml(a, k) {
  return TS.words.map((w, i) => w.ayah !== a ? '' : `<span class="${i === k ? 'fix-mark' : ''}">${esc(w.w)}</span>`).join(' ') + ` <span class="anum">﴿${arNum(a)}﴾</span>`;
}
// منوقّف الميكروفون، منسمّع الآية بصوت القارئ، وبعدين منرجع نسمع
function tsPlayAyah(a) {
  if (!navigator.onLine) return toast('سماع التصحيح بدّو نت 📶');
  const wasOn = TS.on; if (wasOn) tsStop();
  const au = TS.audio || (TS.audio = new Audio());
  au.src = qaUrl(TS.sn, a);
  au.onended = () => { if (wasOn && location.hash.startsWith('#tasmee3-')) tsStart(); };
  au.onerror = () => toast('ما قدرنا نشغّل الصوت — شيّك النت');
  au.play().catch(() => {});
  toast('🔊 اسمع وردّد ورا القارئ');
}
function tsSummary(st) {
  const bad = st.map((x, k) => (x === 'miss' || x === 'bad') ? k : -1).filter(k => k >= 0);
  const box = $('#tsFix'); if (!box) return;
  if (!bad.length) { box.innerHTML = `<div class="fix" style="text-align:center"><div style="font-size:34px">🌟</div><div class="fix-h" style="color:var(--ok)">ما شاء الله! سمّعت بلا ولا غلطة</div></div>`; return; }
  box.innerHTML = `<div class="fix"><div class="fix-h">خلصت — عندك ${arNum(bad.length)} ${bad.length === 1 ? 'غلطة' : 'غلطات'}. هيدي التصحيحات:</div>
    ${bad.map(k => `<div class="fix-row" style="cursor:pointer" data-k="${k}"><span>آية ${arNum(TS.words[k].ayah)}:</span>${st[k] === 'bad' && TS.said[k] ? `<b class="fix-bad">${esc(TS.said[k])}</b><span>الصحيح</span>` : '<span>نسيت</span>'}<b class="fix-ok">${esc(TS.words[k].w)}</b><span style="margin-inline-start:auto">🔊</span></div>`).join('')}
    <button class="btn block" id="fxAgain" style="margin-top:10px">سمّع مرّة تانية</button></div>`;
  box.querySelectorAll('[data-k]').forEach(r => r.onclick = () => tsPlayAyah(TS.words[+r.dataset.k].ayah));
  $('#fxAgain').onclick = () => $('#tsReset').click();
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

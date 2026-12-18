// بيتأكّد من روابط القرّاء وبيجيب السور الكاملة وتوقيت آياتها لكل القرّاء. node tools/reciters-data.mjs out.json
import fs from 'node:fs';
const out = process.argv[2];
const ok = async url => { for (let t = 0; t < 3; t++) { try { const r = await fetch(url, { method: 'GET', headers: { Range: 'bytes=0-1' } }); if (r.status === 200 || r.status === 206) return true; if (r.status === 404) return false; } catch {} await new Promise(r => setTimeout(r, 1500)); } return false; };
const pad = n => String(n).padStart(3, '0');
const fail = [];
const warn = [];
// optional = مصدر احتياطي: إذا وقف منكتب تحذير بس، وما منفشّل
const check = async (name, url, optional) => { const g = await ok(url); console.log((g ? 'OK  ' : optional ? 'WARN' : 'FAIL') + ' ' + name + ' ' + url); if (!g) (optional ? warn : fail).push(name + ' ' + url); };

// 1) per-ayah reciters (same URLs the app uses)
await check('alafasy', 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3');
await check('husary', 'https://cdn.islamic.network/quran/audio/128/ar.husary/1.mp3');
await check('minshawi', 'https://cdn.islamic.network/quran/audio/128/ar.minshawi/1.mp3');
await check('abdulbasit', 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/001001.mp3');
await check('abdulbasit-last', 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/114006.mp3');
await check('shatri', 'https://cdn.islamic.network/quran/audio/128/ar.shaatree/1.mp3');
await check('shatri-last', 'https://cdn.islamic.network/quran/audio/128/ar.shaatree/6236.mp3');
await check('ayyoub', 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/001001.mp3');
await check('ayyoub-last', 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/114006.mp3');
// المصادر الاحتياطية
await check('alafasy-2', 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3', true);
await check('husary-2', 'https://everyayah.com/data/Husary_128kbps/001001.mp3', true);
await check('minshawi-2', 'https://everyayah.com/data/Minshawy_Murattal_128kbps/001001.mp3', true);
await check('abdulbasit-2', 'https://cdn.islamic.network/quran/audio/192/ar.abdulbasitmurattal/1.mp3', true);
await check('shatri-2', 'https://everyayah.com/data/Abu_Bakr_Ash-Shaatree_128kbps/001001.mp3', true);
await check('ayyoub-2', 'https://cdn.islamic.network/quran/audio/128/ar.muhammadayyoub/1.mp3', true);
// نسختنا على GitHub (إذا معمولة)
for (const f of fs.readdirSync('docs/quran').filter(n => /^hosted-.+\.json$/.test(n))) {
  const id = f.slice(7, -5);
  await check('hosted-' + id, `https://github.com/${process.env.GITHUB_REPOSITORY || 'ahmadelhaj0/ahmadthikr.github.io'}/releases/download/audio-${id}/001.mp3`);
}

// 2) السورة كاملة + توقيت كل آية (mp3quran.net) — ملف واحد للسورة = ما في تقطيش بين الآيات
// الرقم = رقم المصحف (المرتّل، حفص) بموقع mp3quran
const TIMED = { islamsobhi: 253, shatri: 4, alafasy: 123, husary: 118, minshawi: 112, abdulbasit: 53, ayyoub: 109 };
const COUNTS = JSON.parse(fs.readFileSync('docs/quran/quran.json', 'utf8')).map(x => x.v.length);
const R = await (await fetch('https://mp3quran.net/api/v3/reciters?language=ar')).json();
const moshafOf = id => { for (const r of R.reciters) for (const m of r.moshaf) if (m.id === id) return { r, m }; return null; };
const getTiming = async (read, s) => {
  for (let k = 0; k < 4; k++) {
    try { const r = await fetch(`https://mp3quran.net/api/v3/ayat_timing?surah=${s}&read=${read}`); if (r.ok) { const t = await r.json(); if (Array.isArray(t)) return t; } } catch {}
    await new Promise(r => setTimeout(r, 1000 * (k + 1)));
  }
  return null;
};
const timed = {}, outDir = out.replace(/[^/]*$/, '');
let sobhi = null;
for (const [key, read] of Object.entries(TIMED)) {
  const f = moshafOf(read);
  if (!f) { (key === 'islamsobhi' ? fail : warn).push(key + ' moshaf ' + read + ' not found'); console.log('MISS', key, read); continue; }
  const server = f.m.server.endsWith('/') ? f.m.server : f.m.server + '/';
  const list = f.m.surah_list.split(',').map(Number);
  const timing = {}, bad = [];
  // ٤ طلبات بنفس الوقت
  for (let i = 0; i < list.length; i += 4) {
    await Promise.all(list.slice(i, i + 4).map(async s => {
      const t = await getTiming(read, s);
      const rows = (t || []).filter(x => x.ayah > 0).sort((a, b) => a.ayah - b.ayah).map(x => [x.start_time, x.end_time]);
      // لازم عدد الآيات يكون مظبوط، والتوقيت ماشي لقدّام — وإلّا هالسورة بتشتغل من ملفات الآيات
      const okRows = rows.length === COUNTS[s - 1] && rows.every((r, j) => r[0] >= 0 && r[1] >= r[0] && (j === 0 || r[0] >= rows[j - 1][0]));
      if (okRows) timing[s] = rows; else bad.push(s);
    }));
  }
  const surahs = Object.keys(timing).map(Number).sort((a, b) => a - b);
  console.log(`${key} (${f.r.name} — ${f.m.name}): ${surahs.length} surahs with timing${bad.length ? ', skipped ' + bad.join(',') : ''}`);
  if (!surahs.length) { (key === 'islamsobhi' ? fail : warn).push(key + ' no timing'); continue; }
  await check(key + '-surah', server + pad(surahs[0]) + '.mp3', key !== 'islamsobhi');
  fs.writeFileSync(outDir + `timing-${key}.json`, JSON.stringify({ read, timing }));
  timed[key] = { server, surahs, read };
  if (key === 'islamsobhi') sobhi = { server, surahs, timing };
}

// 3) Mohamed Salem Ould Zein (Qalun) — whole surahs
const ZEIN = 'https://media.way2quran.com/mohamed-salem-ould-zine/qalun-an-nafi/';
await check('ould-zein', ZEIN + '001.mp3');
await check('ould-zein-last', ZEIN + '114.mp3');

if (fail.length) { console.error('\nBROKEN:\n' + fail.join('\n')); process.exit(1); }
// المصادر الاحتياطية اللي شغّالة بس
fs.writeFileSync(out, JSON.stringify({
  brokenBackups: warn.map(w => w.split(' ')[0]),
  updated: new Date().toISOString().slice(0, 10),
  timed,
  // للنسخ القديمة من التطبيق
  islamSobhi: sobhi,
  ouldZein: { server: ZEIN },
}));
console.log('wrote', out, 'timed reciters:', Object.keys(timed).join(', '));

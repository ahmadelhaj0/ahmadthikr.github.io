// بيتأكّد من روابط القرّاء وبيجيب توقيت آيات إسلام صبحي. node tools/reciters-data.mjs out.json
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
await check('shatri', 'https://everyayah.com/data/Abu_Bakr_Ash-Shaatree_128kbps/001001.mp3');
await check('shatri-last', 'https://everyayah.com/data/Abu_Bakr_Ash-Shaatree_128kbps/114006.mp3');
await check('ayyoub', 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/001001.mp3');
await check('ayyoub-last', 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps/114006.mp3');
// المصادر الاحتياطية
await check('alafasy-2', 'https://everyayah.com/data/Alafasy_128kbps/001001.mp3', true);
await check('husary-2', 'https://everyayah.com/data/Husary_128kbps/001001.mp3', true);
await check('minshawi-2', 'https://everyayah.com/data/Minshawy_Murattal_128kbps/001001.mp3', true);
await check('abdulbasit-2', 'https://cdn.islamic.network/quran/audio/192/ar.abdulbasitmurattal/1.mp3', true);
await check('shatri-2', 'https://cdn.islamic.network/quran/audio/128/ar.shaatree/1.mp3', true);
await check('ayyoub-2', 'https://cdn.islamic.network/quran/audio/128/ar.muhammadayyoub/1.mp3', true);
// نسختنا على GitHub (إذا معمولة)
for (const f of fs.readdirSync('docs/quran').filter(n => /^hosted-.+\.json$/.test(n))) {
  const id = f.slice(7, -5);
  await check('hosted-' + id, `https://github.com/${process.env.GITHUB_REPOSITORY || 'ahmadelhaj0/ahmadthikr.github.io'}/releases/download/audio-${id}/001.mp3`);
}

// 2) Islam Sobhi (mp3quran read 253): server + ayah timings
const R = await (await fetch('https://mp3quran.net/api/v3/reciters?language=ar')).json();
const rec = R.reciters.find(x => x.id === 253);
if (!rec) { console.error('Islam Sobhi (253) not found'); process.exit(1); }
const m = rec.moshaf.find(x => x.id === 253) || rec.moshaf.find(x => x.moshaf_type === 11) || rec.moshaf[0];
console.log('reciter', rec.name, 'moshaf', m.name);
const server = m.server.endsWith('/') ? m.server : m.server + '/';
const list = m.surah_list.split(',').map(Number);
console.log('Islam Sobhi server', server, 'surahs', list.length);
const timing = {};
for (const s of list) {
  let t = null;
  for (let k = 0; k < 3 && !t; k++) { try { const r = await fetch(`https://mp3quran.net/api/v3/ayat_timing?surah=${s}&read=253`); if (r.ok) t = await r.json(); } catch {} }
  if (!Array.isArray(t) || !t.length) { console.log('no timing for surah', s); continue; }
  // [ [start_ms, end_ms] for ayah 1..n ]  (ayah 0 = basmala entry is skipped)
  const rows = t.filter(x => x.ayah > 0).sort((a, b) => a.ayah - b.ayah).map(x => [x.start_time, x.end_time]);
  timing[s] = rows;
}
await check('islam-sobhi', server + pad(list[0]) + '.mp3');

// 3) Mohamed Salem Ould Zein (Qalun) — whole surahs
const ZEIN = 'https://media.way2quran.com/mohamed-salem-ould-zine/qalun-an-nafi/';
await check('ould-zein', ZEIN + '001.mp3');
await check('ould-zein-last', ZEIN + '114.mp3');

if (fail.length) { console.error('\nBROKEN:\n' + fail.join('\n')); process.exit(1); }
// المصادر الاحتياطية اللي شغّالة بس
fs.writeFileSync(out, JSON.stringify({
  brokenBackups: warn.map(w => w.split(' ')[0]),
  updated: new Date().toISOString().slice(0, 10),
  islamSobhi: { server, surahs: list, timing },
  ouldZein: { server: ZEIN },
}));
console.log('wrote', out, 'timed surahs:', Object.keys(timing).length);

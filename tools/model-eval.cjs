// بيقيس دقّة نموذج التسميع: بيقارن اللي سمعو النموذج بنصّ المصحف (بنفس طريقة التطبيق)
// node tools/model-eval.cjs results.tsv   (كل سطر: reciter \t mode \t sura:aya \t ms \t text)
const fs = require('fs');
global.localStorage = { getItem: () => null, setItem() {} }; global.S = {};
eval(fs.readFileSync(__dirname + '/../docs/quran.js', 'utf8').replace(/^let QURAN = null;/m, 'var QURAN = null;'));
const Q = JSON.parse(fs.readFileSync(__dirname + '/../docs/quran/quran.json', 'utf8'));
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(l => l.split('\t'));
const agg = {}, bad = [];
for (const [rec, mode, ref, ms, text = ''] of rows) {
  const [s, a] = ref.split(':').map(Number);
  const exp = Q[s - 1].v[a - 1].split(/\s+/).map(w => ({ w, a: qNorm(w, false), b: qNorm(w, true) })).filter(x => x.a || x.b);
  const r = qAlign(exp, text, false, true);
  const ok = r.st.filter(x => x === 'ok').length;
  const k = mode; agg[k] = agg[k] || { ok: 0, n: 0, ms: 0, c: 0 };
  agg[k].ok += ok; agg[k].n += exp.length; agg[k].ms += +ms; agg[k].c++;
  if (ok < exp.length && bad.length < 40) bad.push(`- ${rec} ${mode} ${ref}: ${r.st.map((x, i) => x === 'ok' ? '' : exp[i].w + '(' + x + ')').filter(Boolean).join(' ')} ← سمع: ${text}`);
}
let out = '| الوضع | كلمات صحّ | الدقّة | متوسّط الوقت لكل آية |\n|---|---|---|---|\n';
for (const [k, v] of Object.entries(agg)) out += `| ${k} | ${v.ok}/${v.n} | ${(v.ok / v.n * 100).toFixed(1)}% | ${Math.round(v.ms / v.c)}ms |\n`;
out += '\nالكلمات اللي ما انعرفت (أوّل ٤٠):\n' + (bad.join('\n') || 'ولا وحدة 🎉');
console.log(out);

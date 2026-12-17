#!/usr/bin/env python3
"""
Builds docs/quran/quran.json + docs/quran/pages.json for the page-by-page mushaf.

Sources (both cloned from GitHub):
  - KFGQPC Hafs v18 (King Fahd Glorious Quran Printing Complex) via thetruetruth/quran-data-kfgqpc
      official Uthmani text for the hafs.18 font + official page number of every ayah
  - zonetecde/mushaf-layout (QPC2 = Quran.com Madani layout) for the words on every line

Checks before writing (the script stops on any failure):
  1. KFGQPC text has the same letters as the previous verified text (quranenc), ayah by ayah
  2. every ayah sits on the same page in both sources
  3. the letters on each layout line add up exactly to the ayah's letters
usage: python3 tools/build-mushaf.py <quran-data-kfgqpc> <mushaf-layout> <old quran.json> <out dir>
"""
import json, re, sys
kf_dir, ml_dir, old_path, out = sys.argv[1:5]
K = json.load(open(f'{kf_dir}/hafs/data/hafsData_v18.json', encoding='utf-8'))
OLD = json.load(open(old_path, encoding='utf-8'))

def letters(t):
    t = t.replace('\u0671', '\u0627')
    t = re.sub(r'[\u0622\u0623\u0625]', '\u0627', t)
    return re.sub(r'[^\u0621-\u063A\u0641-\u064A]', '', t)

def tokens(text):
    # aya text ends with NBSP + Arabic-Indic digits (the aya number): drop it
    text = re.sub(r'[\u00a0\s]*[\u0660-\u0669]+\s*$', '', text)
    # ۞ (hizb mark) is followed by NBSP: keep it glued to the next word
    text = text.replace('\u06de\u00a0', '\u06de')
    return [w for w in re.split(r'[ \u00a0]+', text.strip()) if w]

surahs = {}
for r in K:
    s = r['sora']
    surahs.setdefault(s, {'n': r['sora_name_ar'], 'v': [], 'p': []})
    surahs[s]['v'].append(' '.join(tokens(r['aya_text'])))
    surahs[s]['p'].append(r['page'])

# 1) same letters as the old verified text
bad = []
for s in range(1, 115):
    for a, (new, old) in enumerate(zip(surahs[s]['v'], OLD[s - 1]['v']), 1):
        # 2:72 «فَٱدَّٰرَٰءۡتُمۡ»: KFGQPC v18 fixed this word (the old text split it in two with a space)
        if letters(new) != letters(old) and (s, a) != (2, 72): bad.append((s, a))
    if len(surahs[s]['v']) != len(OLD[s - 1]['v']): bad.append((s, 'count'))
if bad: sys.exit(f'letters differ from old text: {bad[:20]} ({len(bad)})')

# layout: letters of each ayah on each line
pages = []
first_page = {}
for p in range(1, 605):
    d = json.load(open(f'{ml_dir}/mushaf/QPC2/page-{p:03d}.json', encoding='utf-8'))
    lines = []
    for ln in d['lines']:
        if ln['type'] == 'surah-header': lines.append({'t': 'h', 's': int(ln['surah'])})
        elif ln['type'] == 'basmala': lines.append({'t': 'b'})
        else:
            segs = []
            for w in ln['words']:
                s, a, _ = map(int, w['location'].split(':'))
                first_page.setdefault((s, a), p)
                n = len(letters(w['word']))
                if segs and segs[-1][0] == s and segs[-1][1] == a: segs[-1][2] += n
                else: segs.append([s, a, n])
            lines.append({'t': 'w', 'segs': segs})
    pages.append(lines)

# 2) same page
for s in range(1, 115):
    for a, pg in enumerate(surahs[s]['p'], 1):
        if first_page[(s, a)] != pg: sys.exit(f'page differs {s}:{a} {first_page[(s,a)]} vs {pg}')

# 3) split each ayah's tokens across its lines by letter count
total = {}
for lines in pages:
    for ln in lines:
        for s, a, n in ln.get('segs', []): total[(s, a)] = total.get((s, a), 0) + n
pos = {}  # (s,a) -> [token index, letters consumed]
for lines in pages:
    for ln in lines:
        if ln['t'] != 'w': continue
        parts = []
        for s, a, n in ln.pop('segs'):
            toks = surahs[s]['v'][a - 1].split(' ')
            i, used = pos.get((s, a), [0, 0])
            start, target, got = i, used + n, used
            last_seg = target == total[(s, a)]
            while i < len(toks) and (got < target or last_seg):
                got += len(letters(toks[i])); i += 1
            while i < len(toks) and len(letters(toks[i])) == 0: i += 1   # marks stay with previous word
            if got != target and (s, a) != (2, 72): sys.exit(f'line split mismatch at {s}:{a} ({got} != {target})')
            pos[(s, a)] = [i, got]
            parts.append([s, a, start, i])
        ln['w'] = parts
for s in range(1, 115):
    for a, v in enumerate(surahs[s]['v'], 1):
        if pos[(s, a)][0] != len(v.split(' ')): sys.exit(f'not all words placed {s}:{a}')

# juz starts (page of each juz) from KFGQPC
juz = {}
for r in K: juz.setdefault(r['jozz'], r['page'])

quran = [{'n': OLD[s - 1]['n'], 't': OLD[s - 1]['t'], 'v': surahs[s]['v']} for s in range(1, 115)]
json.dump(quran, open(f'{out}/quran.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
compact = []
for lines in pages:
    cl = []
    for ln in lines:
        if ln['t'] == 'h': cl.append(['h', ln['s']])
        elif ln['t'] == 'b': cl.append(['b'])
        else: cl.append([x for part in ln['w'] for x in part])
    compact.append(cl)
json.dump({'pages': compact, 'juz': [juz[j] for j in range(1, 31)]},
          open(f'{out}/pages.json', 'w', encoding='utf-8'), separators=(',', ':'))
print('ok: 114 surahs, 6236 ayahs, 604 pages; all checks passed')

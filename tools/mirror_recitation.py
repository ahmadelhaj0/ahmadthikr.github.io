#!/usr/bin/env python3
"""
Mirror a licensed King Fahd Complex (KFGQPC) recitation to our own GitHub Releases.

The Complex offers its recordings "for free general use in computer apps, broadcasting
channels and internet websites" (qurancomplex.gov.sa usage license).

Steps:
  1. read the reciter's page on qurancomplex.gov.sa and find the "full mushaf — ayat" archive
  2. download + unpack it, map every file to (surah, ayah), check all 6236 ayahs are there
  3. join each surah's ayahs into one mp3 (64 kbps mono) and record exact ayah times
  4. write out/SSS.mp3 (114 files) + out/hosted-<id>.json (timings)

usage: python3 tools/mirror_recitation.py <page url> <id> <out dir> <docs/quran/quran.json>
"""
import html, json, os, re, subprocess, sys, urllib.request, wave, zipfile
from urllib.parse import urljoin

page_url, rid, out, quran_path = sys.argv[1:5]
expect_sha = (sys.argv[5] if len(sys.argv) > 5 else '').strip().lower()
os.makedirs(out, exist_ok=True)
Q = json.load(open(quran_path, encoding='utf-8'))
COUNTS = [len(s['v']) for s in Q]
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'ar,en;q=0.8'}

class LogRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        print(f'  redirect {code}: {newurl}')
        return super().redirect_request(req, fp, code, msg, headers, newurl)
opener = urllib.request.build_opener(LogRedirect)

def get(url):
    r = opener.open(urllib.request.Request(url, headers=UA), timeout=60)
    print('  final url:', r.geturl(), r.status)
    return r.geturl(), r.read().decode('utf-8', 'replace')

# 1) find the page (Arabic page first, then other forms of the same address)
slug = page_url.rstrip('/').split('/')[-1]
tries = [page_url, page_url.rstrip('/'), f'https://qurancomplex.gov.sa/{slug}/?lang=ar',
         f'https://qurancomplex.gov.sa/ar/{slug}/', f'https://qurancomplex.gov.sa/en/{slug}/']
page = None
for u in tries:
    print('trying', u)
    try: page_url, page = get(u); break
    except Exception as e: print('  failed:', e)
if page is None: sys.exit('could not open the reciter page (send the log to Claude)')

links = []
for m in re.finditer(r'<a\b[^>]*href="([^"]+)"[^>]*>(.*?)</a>', page, re.S | re.I):
    href, text = html.unescape(m.group(1)), ' '.join(re.sub(r'<[^>]+>', ' ', m.group(2)).split())
    ctx = ' '.join(re.sub(r'<[^>]+>', ' ', page[max(0, m.start() - 400):m.start()]).split())
    if re.search(r'\.(zip|rar|7z)(\?|$)|download|/dl/|uploads', href, re.I) or 'تحميل' in text:
        links.append((urljoin(page_url, href), text, ctx[-80:]))
print('download-like links found:')
for l in links: print('  ', l)
def is_ayat(l):
    url, text, ctx = l
    return 'آيات' in text or re.search(r'ay(a|ah|at)', url, re.I) or ('آيات' in ctx[-30:] and 'سور' not in ctx[-15:])
cands = [l for l in links if is_ayat(l) and re.search(r'\.(zip|rar|7z)(\?|$)', l[0], re.I)] or [l for l in links if is_ayat(l)]
if not cands:
    print(page[:3000])
    sys.exit('no archive link found on the page — send the log to Claude')
url = cands[0][0]
print('using:', url)

# 2) download + unpack
arc = os.path.join(out, 'src.zip')
subprocess.run(['curl', '-fL', '--retry', '5', '--retry-delay', '5', '-A', UA['User-Agent'], '-o', arc, url], check=True)
src = os.path.join(out, 'src'); os.makedirs(src, exist_ok=True)
if expect_sha:
    import hashlib
    h = hashlib.sha256()
    with open(arc, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
    got = h.hexdigest().lower()
    print('sha256', got, 'expected', expect_sha)
    if got != expect_sha: sys.exit('downloaded file does not match the Complex fingerprint (SHA-256)')
zipfile.ZipFile(arc).extractall(src)
os.remove(arc)
files = {}
for root, _, names in os.walk(src):
    for n in names:
        if not n.lower().endswith(('.mp3', '.ogg', '.m4a', '.wav')): continue
        p = os.path.join(root, n)
        rel = os.path.relpath(p, src)
        nums = re.findall(r'\d+', rel)
        sa = None
        m6 = re.search(r'(\d{3})(\d{3})\.\w+$', n)
        if m6: sa = (int(m6.group(1)), int(m6.group(2)))
        elif len(nums) >= 2: sa = (int(nums[-2]), int(nums[-1]))
        if sa and 1 <= sa[0] <= len(COUNTS): files[sa] = p
missing = [(s + 1, a) for s, c in enumerate(COUNTS) for a in range(1, c + 1) if (s + 1, a) not in files]
print('audio files:', len(files), 'missing ayahs:', len(missing))
if missing:
    sample = sorted(os.path.relpath(p, src) for p in list(files.values())[:15])
    sys.exit(f'missing {len(missing)} ayahs, e.g. {missing[:10]}; sample names: {sample}')

# 3) join per surah with exact times
SR = 22050
timing = {}
for s in range(1, len(COUNTS) + 1):
    pcm = os.path.join(out, 'tmp.raw'); t = []; pos = 0
    with open(pcm, 'wb') as f:
        for a in range(1, COUNTS[s - 1] + 1):
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', files[(s, a)], '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'],
                                 check=True, capture_output=True).stdout
            n = len(raw) // 2
            t.append([round(pos * 1000 / SR), round((pos + n) * 1000 / SR)])
            pos += n; f.write(raw)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 's16le', '-ac', '1', '-ar', str(SR), '-i', pcm,
                    '-c:a', 'libmp3lame', '-b:a', '64k', os.path.join(out, f'{s:03d}.mp3')], check=True)
    os.remove(pcm)
    timing[s] = t
    print(f'surah {s}: {len(t)} ayahs, {pos / SR / 60:.1f} min')
subprocess.run(['rm', '-rf', src])
json.dump({'id': rid, 'source': page_url, 'archive': url, 'timing': timing},
          open(os.path.join(out, f'hosted-{rid}.json'), 'w'), separators=(',', ':'))
print('done')

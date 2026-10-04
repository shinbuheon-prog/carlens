"""Re-check Commons photo candidates against the Commons API before they go into vehicle_images.csv (00 D-83).

Reads docs/research/photos_commons_*.csv (generation_slug,file,license,license_url,author,alt_ko,original_width,why_this_generation)
and for each file asks the Commons API for LicenseShortName, Artist and width. A row passes only when the API license maps
to the same allowed license as the CSV, the file exists and is >= 1600 px wide. Prints a report; exit 1 when any row fails.
Run: python scripts/catalog/verify_commons.py
"""
import csv, html, json, pathlib, re, sys, time, urllib.parse, urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[2]
ALLOWED = {'CC0', 'PD', 'CC BY 2.0', 'CC BY 3.0', 'CC BY 4.0', 'CC BY-SA 2.0', 'CC BY-SA 3.0', 'CC BY-SA 4.0', 'CC BY-SA 3.0 de'}

def norm(lic: str) -> str:
    l = lic.strip().replace('-', ' ').upper()
    if l.startswith('CC0') or 'CC ZERO' in l: return 'CC0'
    if l.startswith('PUBLIC DOMAIN') or l == 'PD' or l.startswith('PD '): return 'PD'
    m = re.match(r'CC BY( SA)? (\d\.\d)( DE)?$', l)
    return f"CC BY{'-SA' if m.group(1) else ''} {m.group(2)}{' de' if m.group(3) else ''}" if m else lic.strip()

def api(titles):
    q = urllib.parse.urlencode({'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'extmetadata|size', 'titles': '|'.join(titles)})
    req = urllib.request.Request(f'https://commons.wikimedia.org/w/api.php?{q}', headers={'User-Agent': 'carlens-catalog-check/1.0 (photo rights check)'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)['query']

rows = [r for d in sorted((ROOT / 'docs' / 'research').glob('photos_commons_*.csv')) for r in csv.DictReader(open(d, encoding='utf-8')) if not r['generation_slug'].startswith('#')]
bad = 0
for i in range(0, len(rows), 40):
    chunk = rows[i:i + 40]
    q = api([f"File:{r['file']}" for r in chunk])
    norm_map = {n['to']: n['from'] for n in q.get('normalized', [])}
    pages = {norm_map.get(p['title'], p['title']).replace(' ', '_'): p for p in q['pages'].values()}
    for r in chunk:
        p = pages.get(f"File:{r['file']}".replace(' ', '_'))
        info = (p or {}).get('imageinfo', [{}])[0]
        meta = info.get('extmetadata', {})
        lic = norm(meta.get('LicenseShortName', {}).get('value', ''))
        artist = re.sub(r'<[^>]+>', '', html.unescape(meta.get('Artist', {}).get('value', ''))).strip()
        problems = []
        if not p or 'missing' in p: problems.append('파일 없음')
        if lic not in ALLOWED: problems.append(f'API 라이선스 {lic or "없음"}')
        elif lic != norm(r['license']): problems.append(f"라이선스 불일치 CSV {r['license']} / API {lic}")
        if info.get('width', 0) < 1600: problems.append(f"폭 {info.get('width', 0)}px")
        status = 'FAIL' if problems else 'ok'
        bad += bool(problems)
        print(f"{status:4} {r['generation_slug']:36} {r['file'][:60]:60} {lic:14} {artist[:30]}{'  ← ' + ', '.join(problems) if problems else ''}")
    time.sleep(1)
print(f'{len(rows)} rows, {bad} failed')
sys.exit(1 if bad else 0)

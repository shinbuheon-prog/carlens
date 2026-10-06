"""Build supabase/seed/trim_specs_kr.csv from docs/research/specs_kr_*/*.csv (00 D-93).

Each research CSV row = one KR trim, values as stated on the official KR page / PDF (source_url, source_note).
checked_at = when the values were read against that source (the research date; a person reviews the PR).
Checks: trim exists in trims_kr.csv, numbers only, https source. Run: python scripts/catalog/specs_from_research.py
"""
import csv, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
KEYS = ['length_mm', 'width_mm', 'height_mm', 'wheelbase_mm', 'curb_weight_kg', 'seats', 'trunk_l', 'power_ps', 'torque_kgm', 'torque_nm',
        'accel_0_100_s', 'top_speed_kmh', 'fuel_economy_kmpl', 'ev_efficiency_kmkwh', 'ev_range_km', 'battery_kwh']
trims = {(r['generation_slug'], r['trim_name']) for r in csv.DictReader(open(ROOT / 'supabase/seed/trims_kr.csv', encoding='utf-8')) if not r['generation_slug'].startswith('#')}
out, bad = [], []
for d in sorted((ROOT / 'docs' / 'research').glob('specs_kr_*')):
    m = re.search(r'(\d{4}-\d{2})(-\d{2})?', d.name)  # specs_kr_YYYY-MM (read on the 4th) or specs_kr_YYYY-MM-DD
    checked = m.group(1) + (m.group(2) or '-04') + 'T12:00+09:00'
    for f in sorted(d.glob('*.csv')):
        for r in csv.DictReader(open(f, encoding='utf-8-sig')):
            k = (r['generation_slug'].strip(), r['trim_name'].strip())
            if k not in trims: bad.append(f'{f.name}: unknown trim {k}'); continue
            vals = {x: (r.get(x) or '').strip() for x in KEYS}
            for x, v in vals.items():
                if v and not re.fullmatch(r'\d+(\.\d+)?', v): bad.append(f'{f.name} {k} {x}: {v!r}')
            if not any(vals.values()): continue
            if not (r.get('source_url') or '').startswith('https://'): bad.append(f'{f.name} {k}: source_url'); continue
            urls = [u.strip() for u in r['source_url'].split('|') if u.strip()]  # one link; further sources go to the note
            note = '; '.join(x for x in [(r.get('source_note') or '').strip(), *(f'추가 출처 {u}' for u in urls[1:])] if x)
            out.append({'generation_slug': k[0], 'trim_name': k[1], **vals, 'source_url': urls[0], 'source_note': note, 'checked_at': checked})
if bad:
    sys.exit('\n'.join(bad[:30]))
with open(ROOT / 'supabase/seed/trim_specs_kr.csv', 'w', encoding='utf-8', newline='') as fh:
    w = csv.DictWriter(fh, ['generation_slug', 'trim_name', *KEYS, 'source_url', 'source_note', 'checked_at'], lineterminator='\n')
    w.writeheader(); w.writerows(out)
print(f'{len(out)} trims with official KR specs')

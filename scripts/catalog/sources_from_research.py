"""Turn docs/research/sources_tier_a_*.md tables into supabase/seed/sources.csv rows (append, de-duplicated by URL).

Each "## <model> (<generation_slug>)" section holds a table:
  kind | 매체/채널 | 국가 | 언어 | 제목 | URL | 날짜 | 트림 | 기자 | 메모
Rows whose 메모 contains "예비" go in commented out (a person uncomments). rights_status stays UNKNOWN (C-04);
ARTICLE -> ingestion ARTICLE, VIDEO -> MANUAL_NOTE (no transcript scraping). Run: python scripts/catalog/sources_from_research.py
"""
import csv, io, pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEED = ROOT / 'supabase' / 'seed' / 'sources.csv'
docs = sorted((ROOT / 'docs' / 'research').glob('sources_tier_a_*.md'))
HEAD = ['canonical_url', 'source_type', 'publisher', 'reviewer_name', 'country_code', 'language', 'title', 'published_at', 'ingestion_method', 'rights_status', 'generation_slug']

existing = SEED.read_text(encoding='utf-8')
seen = set(re.findall(r'https?://[^,"\s]+', existing))
out, added, skipped = [], 0, 0
for d in docs:
    gen = None
    for line in d.read_text(encoding='utf-8').splitlines():
        m = re.match(r'^## .*\(([a-z0-9-]+)\)\s*$', line)
        if m:
            gen = m.group(1)
            out.append(f'# ===== {line[3:].strip()} — {d.name} =====')
            continue
        if not gen or not line.startswith('| ARTICLE') and not line.startswith('| VIDEO'):
            continue
        cells = [c.strip().replace('\\|', '|') for c in re.split(r'(?<!\\)\|', line)[1:-1]]
        if len(cells) < 10:
            sys.exit(f'bad row in {d.name}: {line[:80]}')
        kind, pub, cc, lang, title, url, date, _trim, reviewer, memo = cells[:10]
        if url in seen:
            skipped += 1
            continue
        seen.add(url)
        b = io.StringIO()
        csv.writer(b, lineterminator='').writerow([url, kind, pub, '' if reviewer in ('—', '-') else reviewer, cc, lang, title,
                                                   '' if date in ('—', '-', '미확인') else date[:10],
                                                   'ARTICLE' if kind == 'ARTICLE' else 'MANUAL_NOTE', 'UNKNOWN', gen])
        out.append(('# ' if '예비' in memo else '') + b.getvalue())
        added += 1 if '예비' not in memo else 0

if out:
    with SEED.open('a', encoding='utf-8') as f:
        f.write('# TIER_A 확장 (2026-10-04, scripts/catalog/sources_from_research.py) — URL은 열어서 확인, 권리는 사람이 확인\n')
        f.write('\n'.join(out) + '\n')
print(f'added {added} active rows, skipped {skipped} duplicate URLs, docs {len(docs)}')

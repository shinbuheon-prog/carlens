// V1 → V2 hand-off (00 F10, docs/10 §U): check supabase/seed/vehicle_videos.csv with the same rules the seed loader
// (scripts/seed.ts 3f) and the DB (0025 normalize_youtube_url + check) apply, without a database. Prints the normalized
// URL per row. Exit 0 when every row passes, 1 otherwise. `pnpm seed` against a local stack remains the real check.
// Usage: tsx scripts/video/check-videos-csv.ts [path/to/vehicle_videos.csv]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../../packages/schemas/src/csv';
import { canonicalYouTube } from '../../packages/schemas/src/video';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const STORED = /^https:\/\/www\.youtube\.com\/(watch\?v=[A-Za-z0-9_-]{11}|@[A-Za-z0-9._-]{3,30}|channel\/UC[A-Za-z0-9_-]{22})$/;
const HEADER = ['generation_slug', 'video_url', 'title', 'channel_name', 'source_country'];

// same forms as normalize_youtube_url (0025): watch / youtu.be / shorts → watch?v=ID; @handle; channel/UC…
export function normalizeYouTube(raw: string): string {
  const s = raw.trim();
  const v = canonicalYouTube(s);
  if (v && /^https?:\/\/(www\.|m\.)?youtube\.com\/(watch|shorts\/)|^https?:\/\/youtu\.be\//.test(s)) return v;
  const h = s.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/(@[A-Za-z0-9._-]{3,30})\/?(?:[?#].*)?$/);
  if (h) return `https://www.youtube.com/${h[1]}`;
  const c = s.match(/^https?:\/\/(?:www\.|m\.)?youtube\.com\/channel\/(UC[A-Za-z0-9_-]{22})\/?(?:[?#].*)?$/);
  if (c) return `https://www.youtube.com/channel/${c[1]}`;
  return s;
}

export function checkVideosCsv(csvPath: string, slugs: Set<string>): { rows: { slug: string; url: string; title: string; channel: string; country: string }[]; errors: string[] } {
  const text = readFileSync(csvPath, 'utf8');
  const errors: string[] = [];
  const header = text.replace(/^﻿/, '').split(/\r?\n/)[0]?.split(',').map((h) => h.trim()) ?? [];
  for (const h of HEADER) if (!header.includes(h)) errors.push(`header: column ${h} missing`);
  const rows: { slug: string; url: string; title: string; channel: string; country: string }[] = [];
  const seen = new Set<string>();
  parseCsv(text).forEach((r, i) => {
    const n = i + 1, slug = r.generation_slug ?? '', url = normalizeYouTube(r.video_url ?? '');
    if (!slugs.has(slug)) errors.push(`row ${n}: unknown generation ${slug || '(empty)'}`);
    if (!['KR', 'INT'].includes(r.source_country ?? '')) errors.push(`row ${n} ${r.video_url}: source_country must be KR or INT`);
    if (!r.title || r.title.length > 200) errors.push(`row ${n} ${r.video_url}: title required (1~200 chars)`);
    if (!r.channel_name || r.channel_name.length > 100) errors.push(`row ${n} ${r.video_url}: channel_name required (1~100 chars)`);
    if (!STORED.test(url)) errors.push(`row ${n} ${r.video_url}: only YouTube video or channel URLs`);
    const key = `${slug} ${url}`;
    if (seen.has(key)) errors.push(`row ${n}: duplicate of an earlier row (${key})`);
    seen.add(key);
    rows.push({ slug, url, title: r.title ?? '', channel: r.channel_name ?? '', country: r.source_country ?? '' });
  });
  return { rows, errors };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const csvPath = path.resolve(process.argv[2] ?? path.join(ROOT, 'supabase', 'seed', 'vehicle_videos.csv'));
  const slugs = new Set(parseCsv(readFileSync(path.join(ROOT, 'supabase', 'seed', 'generations.csv'), 'utf8')).map((g) => g.slug ?? ''));
  const { rows, errors } = checkVideosCsv(csvPath, slugs);
  for (const r of rows) console.log(`${r.slug}  ${r.url}  ${r.country}  ${r.channel} — ${r.title}`);
  console.log(errors.length ? `FAIL ${errors.length}\n${errors.map((e) => `  - ${e}`).join('\n')}` : `OK ${rows.length} row(s) (${path.relative(ROOT, csvPath)})`);
  process.exitCode = errors.length ? 1 : 0;
}

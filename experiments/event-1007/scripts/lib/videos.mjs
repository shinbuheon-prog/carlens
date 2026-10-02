// D-55: the video list comes only from data/verified_sources.json (sources the user checked against the
// original). Only YouTube URLs are kept; title, channel and car come from the matching draft/reviews row.
// No thumbnails are stored; the page shows a title card and loads youtube-nocookie only after a click.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { sourceList } from './reviews.mjs';

export function youtubeId(url) {
  try {
    const u = new URL(url);
    if (/(^|\.)youtube\.com$/.test(u.hostname)) return u.searchParams.get('v');
    if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
  } catch { /* not a URL */ }
  return null;
}

export function videoList(root) {
  const read = (f, fallback) => (existsSync(path.join(root, f)) ? JSON.parse(readFileSync(path.join(root, f), 'utf8')) : fallback);
  const verified = read('data/verified_sources.json', []);
  const draft = read('data/reviews.draft.json', []);
  const reviews = read('data/reviews.json', []);
  const rows = [...reviews, ...draft].filter((r) => r && typeof r.source_url === 'string');
  const numbered = sourceList(draft);
  const urls = verified.map((v) => (typeof v === 'number' ? (numbered.find((s) => s.no === v) || {}).url : v)).filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const url of urls) {
    const id = youtubeId(url);
    if (!id || seen.has(url)) continue;
    const row = rows.find((r) => r.source_url === url);
    if (!row) continue; // no title/car to show; never guessed
    seen.add(url);
    out.push({ car_slug: row.car_slug, url, video_id: id, title: row.source_title || null, channel: row.source_author || null });
  }
  return out;
}

// D-70~D-72: expert comment cards come only from human-checked YouTube rows of data/reviews.json whose
// source is listed in data/verified_sources.json (the sources the user checked against the original).
// Rows are joined as they are; no new judgement is made here.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseVerified } from './verified.mjs';

export function commentList(root) {
  const read = (f, fallback) => (existsSync(path.join(root, f)) ? JSON.parse(readFileSync(path.join(root, f), 'utf8')) : fallback);
  const verified = read('data/verified_sources.json', []);
  const draft = read('data/reviews.draft.json', []);
  const reviews = read('data/reviews.json', []);
  // D-73: how the summary was made comes from the user's verified entry, never guessed
  const entries = new Map(parseVerified(verified, draft).filter((v) => v.url).map((v) => [v.url, v]));
  return reviews.filter((r) => r && r.human_checked === true && r.source_type === 'youtube' && entries.has(r.source_url))
    .map((r) => ({
      car_slug: r.car_slug, source_title: r.source_title, source_author: r.source_author, source_url: r.source_url,
      timestamp_sec: Number.isInteger(r.timestamp_sec) ? r.timestamp_sec : null, claim_summary_ko: r.claim_summary_ko,
      stance: r.stance, dimension: r.dimension, source_country: r.source_country || null, human_checked: true,
      // verified entry first; a row-level value (as written by the draft tooling) is the fallback
      summary_tool: entries.get(r.source_url).summary_tool || r.summary_tool || null,
      summary_note_url: entries.get(r.source_url).summary_note_url || (typeof r.summary_note_url === 'string' && /^https:\/\//.test(r.summary_note_url) ? r.summary_note_url : null),
    }));
}

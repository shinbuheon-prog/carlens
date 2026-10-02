// Shared rules for reviews.json / reviews.draft.json (D-44, D-49, D-50).
// Used by validate-reviews.mjs and set-checked.mjs. Mirrors consensusFor() in reference/index.html.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = path.resolve(ROOT, '..', '..');

export const REQUIRED = ['car_slug', 'claim_summary_ko', 'dimension', 'stance', 'source_url', 'source_type',
  'source_title', 'source_author', 'published_at', 'retrieved_at', 'human_checked'];
export const KR_DIMENSIONS = ['AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT'];
export const SUMMARY_MAX_CHARS = 120;
// D-51: allowed source_type values; anything else is an error.
export const SOURCE_TYPES = ['blog', 'youtube', 'community', 'article', 'survey'];
// D-56: optional source_country next to source_type. Only these values; a missing field is allowed
// (the page then counts the source as "국가 미기재" and never guesses).
export const SOURCE_COUNTRIES = ['KR', 'INT'];
// D-70: summaries are paraphrases only. Double quotes / angle-bracket quote marks mean a direct quote -> error.
export const QUOTE_MARKS = /["“”「」『』<>‹›«»〈〉《》]/;
export const SUMMARY_WARN_CHARS = 80;

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

export function loadContext() {
  const enumSrc = readFileSync(path.join(REPO, 'packages', 'schemas', 'src', 'enums.ts'), 'utf8');
  const block = enumSrc.split('export const CLAIM_DIMENSION = [')[1].split('] as const')[0];
  const dimensions = [...block.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]);
  const carSlugs = readJson(path.join(ROOT, 'data', 'cars.json')).cars.map((c) => c.slug);
  const krHosts = readJson(path.join(ROOT, 'data', 'kr_source_hosts.json'));
  const decisions = readFileSync(path.join(REPO, 'docs', '00_DECISIONS.md'), 'utf8');
  const minReviews = Number(decisions.match(/^\| MIN_REVIEWS_FOR_DISPLAY \| (\d+) \|/m)[1]);
  return { dimensions, carSlugs, krHosts, minReviews };
}

function hostOf(url) {
  try { return new URL(url).hostname; } catch { return null; }
}

export function validateRows(rows, ctx) {
  const errors = [];
  const warnings = [];
  if (!Array.isArray(rows)) return { errors: ['top level must be a JSON array'], warnings };
  rows.forEach((r, i) => {
    const at = `row ${i + 1}`;
    if (!r || typeof r !== 'object') { errors.push(`${at}: not an object`); return; }
    for (const f of REQUIRED) if (!(f in r)) errors.push(`${at}: missing field ${f}`);
    if (r.stance !== 'positive' && r.stance !== 'negative') errors.push(`${at}: stance must be positive|negative (got ${JSON.stringify(r.stance)})`);
    if (!ctx.dimensions.includes(r.dimension)) errors.push(`${at}: dimension ${JSON.stringify(r.dimension)} is not a claim_dimension value`);
    if (!ctx.carSlugs.includes(r.car_slug)) errors.push(`${at}: car_slug ${JSON.stringify(r.car_slug)} is not in data/cars.json`);
    if (typeof r.source_url !== 'string' || !/^https:\/\//.test(r.source_url) || !hostOf(r.source_url)) {
      errors.push(`${at}: source_url must be an https URL (got ${JSON.stringify(r.source_url)})`);
    }
    if (KR_DIMENSIONS.includes(r.dimension) && !ctx.krHosts.includes(hostOf(r.source_url))) {
      errors.push(`${at}: KR dimension ${r.dimension} is only allowed from KR hosts (${hostOf(r.source_url)} is not in data/kr_source_hosts.json)`);
    }
    if (typeof r.claim_summary_ko !== 'string' || /[\r\n]/.test(r.claim_summary_ko)) {
      errors.push(`${at}: claim_summary_ko must be a single line`);
    } else if ([...r.claim_summary_ko].length > SUMMARY_MAX_CHARS) {
      errors.push(`${at}: claim_summary_ko is ${[...r.claim_summary_ko].length} chars (max ${SUMMARY_MAX_CHARS})`);
    } else if ([...r.claim_summary_ko].length > SUMMARY_WARN_CHARS) {
      warnings.push(`${at}: claim_summary_ko is ${[...r.claim_summary_ko].length} chars (over ${SUMMARY_WARN_CHARS}, D-70)`);
    }
    if (typeof r.claim_summary_ko === 'string' && QUOTE_MARKS.test(r.claim_summary_ko)) {
      errors.push(`${at}: claim_summary_ko contains a quotation mark; paraphrase instead of quoting (D-70)`);
    }
    if (r.source_type === 'youtube' && !(typeof r.source_author === 'string' && r.source_author.trim())) {
      errors.push(`${at}: youtube rows need the channel name in source_author (expert cards show it, D-70)`);
    }
    if ('timestamp_sec' in r && r.timestamp_sec !== null && !(Number.isInteger(r.timestamp_sec) && r.timestamp_sec >= 0)) {
      errors.push(`${at}: timestamp_sec must be a whole number of seconds >= 0`);
    }
    if (typeof r.human_checked !== 'boolean') errors.push(`${at}: human_checked must be true or false`);
    if ('source_type' in r && !SOURCE_TYPES.includes(r.source_type)) {
      errors.push(`${at}: source_type ${JSON.stringify(r.source_type)} must be one of ${SOURCE_TYPES.join('|')} (D-51)`);
    }
    // null means "not filled yet", same as a missing optional field
    if ('source_country' in r && r.source_country !== null && !SOURCE_COUNTRIES.includes(r.source_country)) {
      errors.push(`${at}: source_country ${JSON.stringify(r.source_country)} must be one of ${SOURCE_COUNTRIES.join('|')} (D-56)`);
    }
  });
  // tie warning: same (source_url, dimension) has both stances
  const byKey = new Map();
  rows.forEach((r) => {
    if (!r || typeof r !== 'object') return;
    const k = `${r.source_url}|${r.dimension}`;
    const v = byKey.get(k) || { car: r.car_slug, pos: 0, neg: 0 };
    if (r.stance === 'positive') v.pos++; else if (r.stance === 'negative') v.neg++;
    byKey.set(k, v);
  });
  for (const [k, v] of byKey) {
    if (v.pos && v.neg) {
      const [url, dim] = k.split('|');
      warnings.push(`tie check: ${v.car} ${dim} has positive ${v.pos} / negative ${v.neg} from ${url}`
        + (v.pos === v.neg ? ' -> tie, excluded from N and M (D-44)' : ' -> majority wins'));
    }
  }
  return { errors, warnings };
}

// Sources in order of first appearance; numbers are 1-based and used by set-checked --sources.
export function sourceList(rows) {
  const seen = new Map();
  rows.forEach((r) => {
    if (!seen.has(r.source_url)) seen.set(r.source_url, { url: r.source_url, car: r.car_slug, title: r.source_title, rows: 0 });
    seen.get(r.source_url).rows++;
  });
  return [...seen.values()].map((s, i) => ({ no: i + 1, ...s }));
}

// Same vote rule as the page (D-44): one vote per source × dimension (majority), tie excluded from
// N and M; N = sources with at least one counted vote; M = sources behind a dimension/stance.
export function summarize(rows, ctx, { checkedOnly = false } = {}) {
  const usable = rows.filter((r) => (!checkedOnly || r.human_checked === true)
    && ctx.dimensions.includes(r.dimension) && (r.stance === 'positive' || r.stance === 'negative'));
  const cars = [...new Set(usable.map((r) => r.car_slug))];
  return cars.map((car) => {
    const per = new Map();
    usable.filter((r) => r.car_slug === car).forEach((r) => {
      const k = `${r.source_url}|${r.dimension}`;
      const v = per.get(k) || { url: r.source_url, dim: r.dimension, pos: 0, neg: 0 };
      if (r.stance === 'positive') v.pos++; else v.neg++;
      per.set(k, v);
    });
    const counted = new Set();
    const dims = new Map();
    const ties = [];
    for (const v of per.values()) {
      if (v.pos === v.neg) { ties.push(v.dim); continue; }
      counted.add(v.url);
      const d = dims.get(v.dim) || { pos: new Set(), neg: new Set() };
      (v.pos > v.neg ? d.pos : d.neg).add(v.url);
      dims.set(v.dim, d);
    }
    const N = counted.size;
    const lines = ctx.dimensions.filter((d) => dims.has(d)).map((d) => {
      const { pos, neg } = dims.get(d);
      let kind;
      if (pos.size && neg.size) kind = 'mixed';
      else kind = (pos.size || neg.size) >= ctx.minReviews ? 'common' : 'reference';
      return { dimension: d, positive: pos.size, negative: neg.size, N, kind };
    });
    return { car, N, ties: [...new Set(ties)], lines };
  });
}

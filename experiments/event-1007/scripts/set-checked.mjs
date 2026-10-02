// Build reviews.json from a draft after the user has checked sources against the originals (D-50).
// Usage: node scripts/set-checked.mjs <draft.json> (--sources <url|no>[,<url|no> ...] | --sources-file <file.json>)
//          --out data/reviews.json [--dry-run]
//   --sources takes source URLs or the numbers printed by validate-reviews (comma or space separated).
//   --sources-file reads a JSON array of source URLs or numbers (e.g. data/verified_sources.json, filled by the user).
//   Both may be given; the sources are combined.
//   Only rows of the listed sources are written, with human_checked:true. Other sources are left out.
//   The draft file is never modified. Validation errors in the draft abort before anything is written.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadContext, sourceList } from './lib/reviews.mjs';
import { validateFile } from './validate-reviews.mjs';

function fail(msg) { console.error(`set-checked: ${msg}`); process.exit(1); }

const args = process.argv.slice(2);
const draft = args[0] && !args[0].startsWith('--') ? path.resolve(args[0]) : fail('first argument must be the draft file');
const dryRun = args.includes('--dry-run');
const outIdx = args.indexOf('--out');
const out = outIdx > 0 && args[outIdx + 1] && !args[outIdx + 1].startsWith('--') ? path.resolve(args[outIdx + 1]) : fail('--out <file> is required');
if (out === draft) fail('--out must differ from the draft file');
const picks = [];
const srcIdx = args.indexOf('--sources');
const fileIdx = args.indexOf('--sources-file');
if (srcIdx < 0 && fileIdx < 0) fail('--sources or --sources-file is required');
if (srcIdx >= 0) {
  for (let i = srcIdx + 1; i < args.length && !args[i].startsWith('--'); i++) picks.push(...args[i].split(',').map((s) => s.trim()).filter(Boolean));
}
if (fileIdx >= 0) {
  const f = args[fileIdx + 1] && !args[fileIdx + 1].startsWith('--') ? path.resolve(args[fileIdx + 1]) : fail('--sources-file needs a path');
  if (!existsSync(f)) fail(`sources file not found: ${f}`);
  let list;
  try { list = JSON.parse(readFileSync(f, 'utf8')); } catch (e) { fail(`sources file is not valid JSON: ${e.message}`); }
  if (!Array.isArray(list)) fail('sources file must be a JSON array of source URLs or numbers');
  for (const v of list) {
    if (typeof v === 'number' && Number.isInteger(v)) picks.push(String(v));
    else if (typeof v === 'string' && v.trim()) picks.push(v.trim());
    else fail(`sources file entry must be a URL string or an integer: ${JSON.stringify(v)}`);
  }
}
if (!picks.length) fail('no sources selected (the sources list is empty); nothing written');

const ctx = loadContext();
const { rows, errors } = validateFile(draft, ctx);
if (errors.length) {
  errors.forEach((e) => console.error(`  ✗ ${e}`));
  fail(`draft has ${errors.length} validation error(s); nothing written`);
}

const sources = sourceList(rows);
const chosen = new Set();
for (const p of picks) {
  if (/^\d+$/.test(p)) {
    const s = sources.find((x) => x.no === Number(p));
    if (!s) fail(`source number ${p} does not exist (1-${sources.length})`);
    chosen.add(s.url);
  } else {
    if (!sources.some((x) => x.url === p)) fail(`source URL not in draft: ${p}`);
    chosen.add(p);
  }
}

const before = readFileSync(draft, 'utf8');
const result = rows.filter((r) => chosen.has(r.source_url)).map((r) => ({ ...r, human_checked: true }));
console.log(`set-checked: ${chosen.size} source(s), ${result.length} row(s) -> ${path.relative(process.cwd(), out)}${dryRun ? ' (dry run, not written)' : ''}`);
sources.filter((s) => chosen.has(s.url)).forEach((s) => console.log(`  ✓ ${s.no} ${s.url} (${s.rows} rows)`));
if (!dryRun) writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
if (readFileSync(draft, 'utf8') !== before) fail('draft changed unexpectedly');

// Validate reviews.json / reviews.draft.json (D-44, D-50).
// Usage: node scripts/validate-reviews.mjs [file ...] [--checked-only]
//   no file -> data/reviews.json and data/reviews.draft.json (if present)
// Exit code 1 when any file has errors. Warnings (ties, source_type format) do not fail.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOT, loadContext, sourceList, summarize, validateRows } from './lib/reviews.mjs';

export function validateFile(file, ctx = loadContext()) {
  let rows;
  try {
    rows = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    return { rows: [], errors: [`cannot read JSON: ${e.message}`], warnings: [] };
  }
  return { rows, ...validateRows(rows, ctx) };
}

function pad(s, n) { s = String(s); return s + ' '.repeat(Math.max(0, n - [...s].length)); }

function report(file, ctx, checkedOnly) {
  const { rows, errors, warnings } = validateFile(file, ctx);
  console.log(`\n=== ${path.relative(ROOT, file)} — ${rows.length} rows, human_checked:true ${rows.filter((r) => r && r.human_checked === true).length}`);
  console.log(errors.length ? `ERRORS (${errors.length})` : 'ERRORS: none');
  errors.forEach((e) => console.log(`  ✗ ${e}`));
  console.log(warnings.length ? `WARNINGS (${warnings.length})` : 'WARNINGS: none');
  warnings.forEach((w) => console.log(`  ! ${w}`));
  if (!Array.isArray(rows) || !rows.length) return errors.length;

  console.log('\nSources (no. used by set-checked --sources)');
  console.log(`  ${pad('no', 3)} ${pad('rows', 5)} ${pad('car', 12)} source_url`);
  sourceList(rows).forEach((s) => console.log(`  ${pad(s.no, 3)} ${pad(s.rows, 5)} ${pad(s.car, 12)} ${s.url}`));

  console.log(`\nN/M summary (${checkedOnly ? 'human_checked:true rows only — same as the page' : 'all rows, human_checked ignored — preview after verification'}; D-44, common = M >= ${ctx.minReviews})`);
  for (const c of summarize(rows, ctx, { checkedOnly })) {
    console.log(`  ${c.car}: N = ${c.N}${c.ties.length ? `  (tie excluded: ${c.ties.join(', ')})` : ''}`);
    console.log(`    ${pad('dimension', 22)} ${pad('pos M', 6)} ${pad('neg M', 6)} kind`);
    c.lines.forEach((l) => console.log(`    ${pad(l.dimension, 22)} ${pad(l.positive, 6)} ${pad(l.negative, 6)} ${l.kind}`));
  }
  return errors.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const checkedOnly = args.includes('--checked-only');
  let files = args.filter((a) => !a.startsWith('--')).map((f) => path.resolve(f));
  if (!files.length) {
    files = ['data/reviews.json', 'data/reviews.draft.json'].map((f) => path.join(ROOT, f)).filter((f) => existsSync(f));
  }
  const ctx = loadContext();
  let failed = 0;
  for (const f of files) failed += report(f, ctx, checkedOnly) ? 1 : 0;
  console.log(`\n${failed ? `FAIL: ${failed} file(s) with errors` : 'OK: no errors'}`);
  process.exit(failed ? 1 : 0);
}

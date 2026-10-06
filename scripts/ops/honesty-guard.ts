// 00 D-113 DOCS_HONESTY_GUARD (backlog F9, docs/ops/DEFECT_CLASSES.md D4): blocks wording that may not be true and
// new KPI numbers in docs. Runs from .githooks/pre-commit on the added lines of staged docs/**, PRODUCT.md,
// README.md and .github/pull_request_template.md; run it on a PR body with --file before `gh pr create/edit`.
// Allowed only inside a quotation mark 「…」, a fenced code block or an inline `code` span (quoting a phrase to
// say it is banned is fine; stating it is not).
//
// Usage: node scripts/ops/honesty-guard.ts [--staged] | --file <path> [--file <path> ...]
//   Exit 0 clean, 1 when anything is found (each hit printed as path:line), 2 on setup errors.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const BANNED: [RegExp, string][] = [
  [/문제\s?없음/, '문제없음'],
  [/리스크\s*0(?![0-9])/, '리스크 0'],
  [/법률\s*검토\s*완료/, '법률 검토 완료'],
  [/법률\s*확인\s*요청/, '법률 확인 요청'],
  [/확인\s*요청\s*상태/, '확인 요청 상태'],
  [/추천/, '추천'],
  [/1위/, '1위'],
  [/최고/, '최고'],
];
// new KPI numbers: "N% 달성", "월 N명", "매출 N" and the like
export const KPI: [RegExp, string][] = [
  [/\d[\d,.]*\s*%\s*(달성|증가|성장|상승|개선|감소)/, 'N% 달성/증가'],
  [/월\s*\d[\d,.]*\s*(만|천)?\s*(명|원|건|뷰|PV|UV)/, '월 N명/원/건'],
  [/(일|주)\s*\d[\d,.]*\s*(만|천)?\s*(명|방문)/, '일·주 N명'],
  [/매출\s*\d/, '매출 N'],
  [/\d[\d,.]*\s*(만|억)?\s*원\s*매출/, 'N원 매출'],
  [/(MAU|DAU|WAU|PV|UV)\s*[:：]?\s*\d/, 'MAU/DAU N'],
];
const PATHS = ['docs', 'PRODUCT.md', 'README.md', '.github/pull_request_template.md'];

// strip the allowed quotations from one line
export function unquoted(line: string): string {
  return line.replace(/「[^」]*」/g, ' ').replace(/`[^`]*`/g, ' ');
}
// line numbers (1-based) that sit inside a fenced code block (fence lines included)
export function fencedLines(text: string): Set<number> {
  const out = new Set<number>();
  let inside = false;
  text.split('\n').forEach((l, i) => {
    const fence = /^\s*(```|~~~)/.test(l);
    if (fence || inside) out.add(i + 1);
    if (fence) inside = !inside;
  });
  return out;
}
export function hits(line: string): string[] {
  const s = unquoted(line);
  return [...BANNED, ...KPI].filter(([re]) => re.test(s)).map(([, name]) => name);
}

type Finding = { where: string; found: string[]; text: string };
function scan(path: string, text: string, only?: Set<number>): Finding[] {
  const fenced = fencedLines(text);
  const out: Finding[] = [];
  text.split('\n').forEach((l, i) => {
    const n = i + 1;
    if ((only && !only.has(n)) || fenced.has(n)) return;
    const found = hits(l);
    if (found.length) out.push({ where: `${path}:${n}`, found, text: l.trim().slice(0, 140) });
  });
  return out;
}

function git(a: string[]): string {
  try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { console.error(`honesty-guard: git ${a[0]} failed`); process.exit(2); }
}

function staged(): Finding[] {
  const files = git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '--', ...PATHS]).split('\n').filter((f) => /\.(md|mdx|txt)$/i.test(f));
  const out: Finding[] = [];
  for (const f of files) {
    const added = new Set<number>();
    for (const h of git(['diff', '--cached', '-U0', '--', f]).matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
      const start = Number(h[1]), len = h[2] === undefined ? 1 : Number(h[2]);
      for (let k = 0; k < len; k++) added.add(start + k);
    }
    out.push(...scan(f, git(['show', `:${f}`]), added));
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const files = args.flatMap((a, i) => (a === '--file' && args[i + 1] ? [args[i + 1]!] : []));
  const findings = files.length ? files.flatMap((f) => scan(f, readFileSync(f, 'utf8'))) : staged();
  if (!findings.length) { console.log('honesty-guard: ok'); return; }
  console.error('honesty-guard: wording that may not be true, or a new KPI number (quote it in 「」 or `code` to mention it):');
  for (const f of findings) console.error(`  ${f.where} [${f.found.join(', ')}] ${f.text}`);
  process.exit(1);
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/ops/honesty-guard.ts')) main();

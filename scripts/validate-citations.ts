// T9.2: check a WriterOutput JSON file (or a stored content) before it is saved or published.
// Usage: pnpm validate:citations <writer-output.json> [--claims c1,c2] [--trims t1]
//        pnpm validate:citations --content <content_id>     (local DB: body vs its content_claims and trims)
// Exit 1 with one line per issue when anything is uncited, made up or worded against 05 §5.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import { validateCitations, type Section } from '../packages/schemas/src/citations.ts';

const args = process.argv.slice(2);
const opt = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
let sections: Section[];
let claimIds: string[] = (opt('--claims') ?? '').split(',').filter(Boolean);
let trimIds: string[] = (opt('--trims') ?? '').split(',').filter(Boolean);

const contentId = opt('--content');
if (contentId) {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
  if (!url || !key) {
    const out = execFileSync('supabase', ['status', '-o', 'env'], { encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'ignore'] });
    const get = (k: string) => (out.match(new RegExp(`^${k}="?([^"\\n]+)"?$`, 'm')) ?? [])[1] ?? '';
    url = get('API_URL'); key = get('SERVICE_ROLE_KEY');
  }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data: c } = await db.from('contents').select('body,generation_ids').eq('id', contentId).single();
  const { data: cc } = await db.from('content_claims').select('claim_id').eq('content_id', contentId);
  const { data: t } = await db.from('trims').select('id').in('generation_id', (c?.generation_ids as string[]) ?? []);
  sections = ((c?.body as { sections?: Section[] })?.sections ?? []);
  claimIds = (cc ?? []).map((x) => x.claim_id as string);
  trimIds = (t ?? []).map((x) => x.id as string);
} else {
  const file = args.find((a) => !a.startsWith('--') && a !== opt('--claims') && a !== opt('--trims'));
  if (!file) { console.error('usage: pnpm validate:citations <writer-output.json> [--claims …] [--trims …] | --content <id>'); process.exit(1); }
  const parsed = JSON.parse(readFileSync(file, 'utf8')) as { sections: Section[] };
  sections = parsed.sections;
  if (!claimIds.length) claimIds = sections.flatMap((s) => s.claim_ids);
  if (!trimIds.length) trimIds = sections.flatMap((s) => s.trim_ids);
}
const issues = validateCitations(sections, { claimIds, trimIds });
for (const i of issues) console.log(`${i.code}\t${i.section_key}\t${i.detail}${i.sentence ? `\t${i.sentence}` : ''}`);
console.log(`validate-citations: ${sections.length} sections, ${issues.length} issues`);
process.exitCode = issues.length ? 1 : 0;

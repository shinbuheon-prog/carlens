// SYNTHETIC review fixtures -> INGESTED sources, plus a fixed-response LLM (no network) for the agents.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { LlmCall } from '../../apps/web/src/lib/agents/llm';
import { registerSource, confirmRights, ingestSource } from '../../apps/web/src/lib/sources/service';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dir = path.join(root, 'tests', 'fixtures', 'synthetic');
export const RESPONSES = JSON.parse(readFileSync(path.join(root, 'tests', 'fixtures', 'llm', 'responses.json'), 'utf8')) as Record<string, { entity: unknown; extract: unknown }>;

export type Fixture = { id: string; fm: Record<string, string>; body: string };
export function fixtures(): Fixture[] {
  return readdirSync(dir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const text = readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');
    const m = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)!;
    const fm = Object.fromEntries(m[1]!.split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
    return { id: fm.fixture_id!, fm, body: m[2]!.trim() };
  });
}

// distinctive words of each fixture's first paragraph -> fixture id
const KEYS: [string, string][] = [['540i xDrive', 'synthetic_en_g60_us_540i'], ['E 450 4MATIC', 'synthetic_en_w214_us_e450'], ['520i 가상', 'synthetic_ko_g60_kr_520i'], ['E 200 Exclusive', 'synthetic_ko_w214_kr_e200']];

export type MockLlm = LlmCall & { calls: { agent: string; fixture: string | null }[] };
// override(agent, fixture, n) may return a text to send instead (n = how many calls this mock has answered so far)
export function mockLlm(override?: (agent: 'entity' | 'extract', fixture: string | null, n: number) => string | undefined): MockLlm {
  const calls: { agent: string; fixture: string | null }[] = [];
  const fn = (async (req) => {
    const agent = req.system.startsWith('Identify which vehicle generation') ? 'entity' : 'extract';
    const fixture = KEYS.find(([k]) => req.user.includes(k))?.[1] ?? null;
    calls.push({ agent, fixture });
    const o = override?.(agent, fixture, calls.length);
    const text = o ?? JSON.stringify(fixture ? RESPONSES[fixture]![agent] : { summary: 'unknown fixture' });
    return { text, inputTokens: Math.ceil(req.user.length / 4), outputTokens: Math.ceil(text.length / 4) };
  }) as MockLlm;
  fn.calls = calls;
  return fn;
}

// register + rights + ingest one fixture as MANUAL_TEXT; a run tag keeps URLs unique per test run
export async function ingestFixture(editor: { client: SupabaseClient; uid: string }, svc: SupabaseClient, f: Fixture, tag: string): Promise<string> {
  const r = await registerSource(editor.client, {
    url: `${f.fm.canonical_url}?run=${tag}`, source_type: 'ARTICLE', ingestion_method: 'MANUAL_TEXT', publisher: f.fm.publisher,
    country_code: f.fm.market_code, language: f.fm.language, title: `SYNTHETIC ${f.id}`, generation_slug: f.fm.generation_slug,
  });
  if (!r.ok) throw new Error(JSON.stringify(r));
  await confirmRights(editor.client, svc, editor.uid, r.id, 'LINK_ONLY');
  const i = await ingestSource(svc, r.id, editor.uid, f.body);
  if (!i.ok || i.status !== 'INGESTED') throw new Error(JSON.stringify(i));
  return r.id;
}

// scripts/report-human-time.sql (D-78): sessions split at 15 min, first action of a session = 2 min, the rest = time
// since the previous action. SYNTHETIC isolated generation, workflow_runs rows inserted directly (local DB only).
import { readFileSync } from 'node:fs';
import { beforeAll, expect, it } from 'vitest';
import { ensureSeeded, localEnv, service, signedIn, sqlLocal } from './local';

const tag = Date.now().toString(36);
let code = '';

beforeAll(async () => {
  localEnv();
  ensureSeeded();
  const svc = service();
  const { uid } = await signedIn(`ht-editor-${tag}`, 'EDITOR') // one person per run: earlier runs' rows (same 3-days-ago window) must not fall into this person's sessions;
  const b = await svc.from('brands').insert({ name: `SYNTHETIC HT ${tag}`, slug: `syn-ht-${tag}` }).select('id').single();
  const v = await svc.from('vehicles').insert({ brand_id: b.data!.id, model_name: 'SYNTHETIC', slug: `syn-ht-m-${tag}` }).select('id').single();
  code = `HT${tag.slice(-5).toUpperCase()}`;
  const g = await svc.from('generations').insert({ vehicle_id: v.data!.id, code, slug: `syn-ht-g-${tag}` }).select('id').single();
  const s = await svc.from('sources').insert({ source_type: 'ARTICLE', canonical_url: `https://review.fixture.invalid/ht/${tag}`, url_hash: `ht-${tag}`, ingestion_method: 'MANUAL_TEXT', rights_status: 'LINK_ONLY' }).select('id').single();
  const r = await svc.from('reviews').insert({ source_id: s.data!.id, generation_id: g.data!.id }).select('id').single();
  // t, t+5m (same session: 5 min), t+60m (new session: 2 min) -> 2 + 5 + 2 = 9 min
  const base = Date.now() - 3 * 86400_000;
  const rows = [0, 5, 60].map((m) => ({ job_type: 'TRANSITION', entity_type: 'review', entity_id: r.data!.id, actor_type: 'HUMAN', actor_user_id: uid, status: 'SUCCEEDED', started_at: new Date(base + m * 60_000).toISOString(), ended_at: new Date(base + m * 60_000).toISOString() }));
  const ins = await svc.from('workflow_runs').insert(rows);
  if (ins.error) throw new Error(ins.error.message);
}, 60_000);

it('credits 9 minutes (0.15 h) to the generation for three actions in two sessions', () => {
  const sql = readFileSync('scripts/report-human-time.sql', 'utf8').replace(/--[^\n]*/g, '');
  const out = sqlLocal(`select generation, human_actions, human_hours from (${sql.trim().replace(/;\s*$/, '')}) r where generation = '${code}'`);
  expect(out.trim()).toBe(`${code}|3|0.15`);
});

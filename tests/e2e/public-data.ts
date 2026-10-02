// Shared setup for the public-page E2E files: SYNTHETIC reviews on g60 / w214 (mock LLM), approved claims, fresh
// consensus snapshots, and contents rows for the three page types. Local stack only.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ensureSeeded, forceContentStatus, localEnv, service, signedIn } from '../db/local';
import { fixtures, ingestFixture, mockLlm } from '../db/synthetic';
import { extractSource } from '../../apps/web/src/lib/agents/extractor';
import { decideClaim } from '../../apps/web/src/lib/claims/service';
import { recomputeGeneration } from '../../packages/consensus/src/recompute';

export const PATHS = { compare: '/compare/g60-vs-w214', hub: '/cars/bmw/5-series', global: '/cars/bmw/5-series/global-reviews', hubW: '/cars/mercedes-benz/e-class' };

export async function setupPublicPages(status: 'DRAFT' | 'PUBLISHED'): Promise<{ svc: SupabaseClient; content: Record<keyof typeof PATHS, string> }> {
  localEnv();
  ensureSeeded();
  process.env.LLM_MODEL_EXTRACT = 'claude-sonnet-5-5';
  const svc = service();
  const data = await signedIn('e2e-editor-data', 'EDITOR');
  const tag = Date.now().toString(36);
  for (const i of [0, 1, 2, 3]) {
    const ex = await extractSource(svc, mockLlm(), await ingestFixture(data, svc, fixtures()[i]!, `pub-${tag}-${i}`), data.uid);
    const { data: cl } = await svc.from('claims').select('id').eq('review_id', (ex as { review_id: string }).review_id);
    for (const c of cl!) await decideClaim(data.client, svc, data.uid, c.id, 'APPROVED', null);
  }
  const { data: gens } = await svc.from('generations').select('id,slug').in('slug', ['g60', 'w214']);
  for (const g of gens!) await recomputeGeneration(svc, g.id as string, new Date().toISOString());
  const id = (s: string) => gens!.find((g) => g.slug === s)!.id as string;
  const rows: Record<keyof typeof PATHS, Record<string, unknown>> = {
    compare: { page_type: 'COMPARE', generation_ids: [id('g60'), id('w214')], slug: 'g60-vs-w214', canonical_path: PATHS.compare, title: 'BMW 5시리즈 G60 vs 벤츠 E클래스 W214' },
    hub: { page_type: 'VEHICLE_HUB', generation_ids: [id('g60')], slug: '5-series', canonical_path: PATHS.hub, title: 'BMW 5시리즈 G60' },
    global: { page_type: 'GLOBAL_REVIEWS', generation_ids: [id('g60')], slug: '5-series-global', canonical_path: PATHS.global, title: 'BMW 5시리즈 G60 해외·국내 리뷰' },
    hubW: { page_type: 'VEHICLE_HUB', generation_ids: [id('w214')], slug: 'e-class', canonical_path: PATHS.hubW, title: '벤츠 E클래스 W214' },
  };
  const content = {} as Record<keyof typeof PATHS, string>;
  for (const [k, row] of Object.entries(rows) as [keyof typeof PATHS, Record<string, unknown>][]) {
    const { data: old } = await svc.from('contents').select('id').eq('canonical_path', row.canonical_path as string).maybeSingle();
    if (old) content[k] = old.id as string;
    else {
      const { data: c, error } = await svc.from('contents').insert({ ...row, body: { sections: [] } }).select('id').single();
      if (error) throw error;
      content[k] = c!.id as string;
    }
    forceContentStatus(content[k], status);
  }
  return { svc, content };
}

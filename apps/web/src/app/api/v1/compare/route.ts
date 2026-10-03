// GET /api/v1/compare?generations=a,b — same-axis comparison from v_compare and v_vehicle_hub only (03 §2–3, G6).
// The pair is normalised to dictionary order. No total score is computed (weights are client state).
import { NextResponse, type NextRequest } from 'next/server';
import { apiError } from '@/lib/http';
import { anonClient } from '@/lib/public/data';

export const revalidate = 3600;

type Row = Record<string, unknown> & { dimension: string; scope: string };

export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get('generations') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (raw.length !== 2 || raw[0] === raw[1]) return apiError(422, 'VALIDATION_FAILED', 'generations=a,b (two different slugs)');
  const [a, b] = [...raw].sort() as [string, string];
  const db = anonClient();
  const [cmp, hubs] = await Promise.all([
    db.from('v_compare').select('*').eq('generation_a_slug', a).eq('generation_b_slug', b).order('dimension').order('scope'),
    db.from('v_vehicle_hub').select('generation_slug,generation_code,brand_name,model_name,kr_trims').in('generation_slug', [a, b]),
  ]);
  if (cmp.error || hubs.error) return apiError(500, 'DB_ERROR', (cmp.error ?? hubs.error)!.message);
  if (!cmp.data?.length) return apiError(404, 'NOT_FOUND', `no published comparison for ${a},${b}`);
  const hub = (slug: string) => (hubs.data ?? []).find((h) => h.generation_slug === slug) as { generation_code: string; brand_name: string; model_name: string; kr_trims: { verified_at: string | null }[] } | undefined;
  const verified = (slug: string) => (hub(slug)?.kr_trims ?? []).map((t) => t.verified_at).filter(Boolean).sort().at(-1) ?? null;
  const side = (r: Row, p: 'a' | 'b', slug: string) => ({
    generation: slug, scope: r.scope, review_count: r[`${p}_review_count`] ?? 0, pos: r[`${p}_pos`] ?? 0, neu: r[`${p}_neu`] ?? 0, neg: r[`${p}_neg`] ?? 0,
    disagreement_index: r[`${p}_disagreement_index`] ?? null, grade: r[`${p}_grade`] ?? null, insufficient: r[`${p}_insufficient`] ?? true,
    source_count: r[`${p}_source_count`] ?? 0, latest_verified_at: verified(slug),
  });
  const dims = [...new Set((cmp.data as Row[]).map((r) => r.dimension))];
  return NextResponse.json({
    generated_at: new Date().toISOString(),
    generations: [a, b].map((s) => ({ slug: s, vehicle: hub(s) ? `${hub(s)!.brand_name} ${hub(s)!.model_name}` : null, code: hub(s)?.generation_code ?? null })),
    dimensions: dims.map((d) => ({ code: d, results: (cmp.data as Row[]).filter((r) => r.dimension === d).flatMap((r) => [side(r, 'a', a), side(r, 'b', b)]) })),
  });
}

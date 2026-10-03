// T5.1 / T5.2 Vehicle Fact Check: KR trims (edit, add, verified_at), price history, FACT claim verification.
import { userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { TrimPanel, FactPanel, type TrimRow, type FactRow } from './fact-check';

const STALE_WARN = 30; // STALE_FACT_DAYS_WARN (00 §5)

export default async function VehiclePage({ params }: { params: Promise<{ generation: string }> }) {
  const { generation } = await params;
  // master tables are not editor-readable under RLS; read-only lookup on the server
  const svc = serviceClient();
  const { data: g } = await svc.from('generations').select('id,code,slug,vehicles(model_name,model_name_ko,brands(name))').eq('slug', generation).maybeSingle();
  const { data: allGens } = await svc.from('generations').select('slug,code').order('slug');
  if (!g) return <main><p role="alert">세대 {generation}를 찾을 수 없습니다.</p></main>;
  const v = g.vehicles as unknown as { model_name: string; model_name_ko: string | null; brands: { name: string } } | null;

  const db = await userClient();
  const { data: trims } = await db.from('trims').select('id,name,powertrain,drivetrain,active,verified_at,official_source_id,trim_price_history(id,price,currency,valid_from,valid_to)').eq('generation_id', g.id).eq('market_code', 'KR').order('name');
  const { data: official } = await db.from('sources').select('id,canonical_url,title').eq('source_type', 'OFFICIAL').order('created_at');
  const { data: reviews } = await db.from('reviews').select('id').eq('generation_id', g.id);
  const reviewIds = (reviews ?? []).map((r) => r.id as string);
  const { data: facts } = reviewIds.length
    ? await db.from('claims').select('id,paraphrase_ko,status,dimension,review_id,claim_verifications(result,method,note,verified_at)').in('review_id', reviewIds).eq('claim_type', 'FACT').neq('status', 'REJECTED').order('created_at')
    : { data: [] };

  const rows: TrimRow[] = ((trims ?? []) as unknown as (Omit<TrimRow, 'price' | 'history' | 'stale'> & { trim_price_history: TrimRow['history'] })[]).map((t) => {
    const history = [...(t.trim_price_history ?? [])].sort((a, b) => b.valid_from.localeCompare(a.valid_from));
    const days = t.verified_at ? Math.floor((Date.now() - Date.parse(t.verified_at)) / 86_400_000) : null;
    return { ...t, history, price: history.find((h) => h.valid_to === null) ?? null, stale: days === null || days > STALE_WARN };
  });
  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-xl font-bold">Fact Check · {v?.brands.name} {v?.model_name} {g.code}</h1>
        <nav aria-label="세대" className="flex gap-2 text-sm">
          {(allGens ?? []).map((x) => <a key={x.slug} href={`/admin/vehicles/${x.slug}`} aria-current={x.slug === generation ? 'page' : undefined} className={`rounded border px-2 py-1 ${x.slug === generation ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{x.code}</a>)}
        </nav>
      </div>
      <TrimPanel generationId={g.id as string} rows={rows} official={(official ?? []) as { id: string; canonical_url: string; title: string | null }[]} />
      <FactPanel rows={(facts ?? []) as unknown as FactRow[]} official={(official ?? []) as { id: string; canonical_url: string; title: string | null }[]} />
    </main>
  );
}

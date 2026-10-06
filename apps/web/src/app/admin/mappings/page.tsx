// T5.6 Trim Mapping Desk: /admin/mappings (reviews to map) and ?review=<id> (candidates, equivalence, 14-axis grid, confirm).
import { userClient } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { rankCandidates } from '@/lib/agents/matcher';
import { BulkConfirm, MatchButton, MappingForm } from './mapping-desk';
import { planBulk } from '@/lib/mappings/bulk';
import { EQUIV_LABEL } from '@/lib/public/labels';

type Rev = { id: string; status: string; generation_id: string | null; market_code: string | null; reviewed_trim_id: string | null; test_conditions: Record<string, unknown> | null; sources: { title: string | null; canonical_url: string; country_code: string | null } | null };

export default async function MappingsPage({ searchParams }: { searchParams: Promise<{ review?: string }> }) {
  const { review: reviewId } = await searchParams;
  const db = await userClient();
  const { data: gens } = await serviceClient().from('generations').select('id,code,slug');
  const code = (id: string | null) => (gens ?? []).find((g) => g.id === id)?.code ?? '미정';

  if (!reviewId) {
    const { data } = await db.from('reviews').select('id,status,generation_id,market_code,reviewed_trim_id,test_conditions,sources(title,canonical_url,country_code)').in('status', ['EXTRACTED', 'MATCHED', 'NEEDS_HUMAN', 'MAPPED']).order('extracted_at', { ascending: false, nullsFirst: false }).limit(200);
    const rows = (data ?? []) as unknown as Rev[];
    const order = ['NEEDS_HUMAN', 'MATCHED', 'EXTRACTED', 'MAPPED'];
    rows.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    // D-119: the plan a bulk confirm would apply, shown per row before anyone clicks
    const genIds = [...new Set(rows.map((r) => r.generation_id).filter((x): x is string => !!x))];
    const { data: krAll } = genIds.length ? await serviceClient().from('trims').select('id,name,generation_id').in('generation_id', genIds).eq('market_code', 'KR').eq('active', true) : { data: [] };
    const plan = (r: Rev) => {
      const tc = (r.test_conditions ?? {}) as { reviewed_trim_candidate?: string | null; market_candidate?: string | null };
      const p = planBulk({ id: r.id, market: r.market_code ?? tc.market_candidate ?? null, candidate: tc.reviewed_trim_candidate ?? null }, ((krAll ?? []) as { id: string; name: string; generation_id: string }[]).filter((t) => t.generation_id === r.generation_id));
      return 'error' in p ? { text: p.error, ok: false } : { text: `${EQUIV_LABEL[p.equivalence]}${p.kr_trim_name ? ` → ${p.kr_trim_name}` : ''}`, ok: true };
    };
    const open = rows.filter((r) => r.status !== 'MAPPED');
    const plans = new Map(open.map((r) => [r.id, plan(r)]));
    return (
      <main className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">Trim Mapping</h1>
        <p className="text-sm text-neutral-600">리뷰가 어떤 트림을 탔는지와 한국 트림의 관계를 사람이 확정합니다. 확정하면 리뷰가 MAPPED가 됩니다.</p>
        <BulkConfirm candidates={open.filter((r) => plans.get(r.id)?.ok).map((r) => r.id)}>
          <div className="overflow-x-auto rounded border bg-white">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2"></th><th className="p-2">리뷰</th><th className="p-2">세대 · 시장</th><th className="p-2">리뷰 트림 후보</th><th className="p-2">상태</th><th className="p-2">일괄 확정 시</th><th className="p-2"></th></tr></thead>
              <tbody>
                {rows.map((r) => {
                  const p = plans.get(r.id);
                  return (
                    <tr key={r.id} className="border-t" data-review-id={r.id} data-status={r.status}>
                      <td className="p-2">{p?.ok ? <input type="checkbox" name="bulk" value={r.id} aria-label="일괄 확정에 포함" className="size-5" /> : null}</td>
                      <td className="p-2">{r.sources?.title ?? r.sources?.canonical_url}</td>
                      <td className="p-2 font-mono text-xs">{code(r.generation_id)} · {r.market_code ?? String(r.test_conditions?.market_candidate ?? '-')}</td>
                      <td className="p-2">{String(r.test_conditions?.reviewed_trim_candidate ?? '없음')}</td>
                      <td className="p-2 font-mono text-xs">{r.status}</td>
                      <td className="p-2 text-xs" data-bulk-plan>{p ? <span className={p.ok ? '' : 'text-amber-700'}>{p.text}</span> : null}</td>
                      <td className="p-2">{r.status === 'EXTRACTED' ? <MatchButton reviewId={r.id} /> : r.status === 'MAPPED' ? <span className="text-xs text-emerald-800">확정됨</span> : <a className="underline" href={`/admin/mappings?review=${r.id}`}>매핑하기</a>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!rows.length ? <p className="p-4 text-sm text-neutral-500">매핑할 리뷰가 없습니다.</p> : null}
          </div>
        </BulkConfirm>
      </main>
    );
  }

  const { data: rv } = await db.from('reviews').select('id,status,generation_id,market_code,reviewed_trim_id,test_conditions,sources(title,canonical_url,country_code)').eq('id', reviewId).maybeSingle();
  const r = rv as unknown as Rev | null;
  if (!r) return <main><p role="alert">리뷰를 찾을 수 없습니다.</p></main>;
  const { data: trims } = r.generation_id ? await db.from('trims').select('id,name,market_code').eq('generation_id', r.generation_id).eq('active', true).order('name') : { data: [] };
  const all = (trims ?? []) as { id: string; name: string; market_code: string }[];
  const kr = all.filter((t) => t.market_code === 'KR');
  const candidate = (r.test_conditions?.reviewed_trim_candidate as string | null) ?? null;
  const market = r.market_code ?? (r.test_conditions?.market_candidate as string | null) ?? 'US';
  const ranked = rankCandidates(candidate, kr);
  const scoreOf = Object.fromEntries(ranked.candidates.map((c) => [c.kr_trim_id, c.score]));
  return (
    <main className="flex flex-col gap-4">
      <p className="text-sm"><a className="underline" href="/admin/mappings">← 매핑 목록</a></p>
      <h1 className="text-xl font-bold">{r.sources?.title ?? '리뷰'}</h1>
      <section aria-label="리뷰 정보" className="grid gap-2 rounded border bg-white p-4 text-sm sm:grid-cols-3">
        <div><span className="text-neutral-500">세대 </span>{code(r.generation_id)}</div>
        <div><span className="text-neutral-500">리뷰 시장 </span>{market}</div>
        <div><span className="text-neutral-500">리뷰 트림 후보 </span><b>{candidate ?? '없음'}</b></div>
        <div className="sm:col-span-3"><span className="text-neutral-500">상태 </span><span className="font-mono text-xs">{r.status}</span> · <span className="text-neutral-500">매처 신뢰도 </span>{ranked.confidence} {ranked.confidence < 0.85 ? '(기준 0.85 미만: 사람이 판단)' : ''}</div>
      </section>
      {r.status === 'MAPPED' ? <p role="status" className="text-sm text-emerald-800">매핑을 확정했습니다. 이 리뷰는 MAPPED입니다.</p> : r.status === 'EXTRACTED' ? <MatchButton reviewId={r.id} /> : (
        <MappingForm
          reviewId={r.id}
          market={market}
          candidate={candidate}
          krTrims={kr.map((t) => ({ ...t, score: scoreOf[t.id] ?? 0 }))}
          reviewTrims={all.filter((t) => t.market_code === market)}
          preset={{ krTrimId: ranked.best?.kr_trim_id ?? null, reviewTrimId: r.reviewed_trim_id }}
        />
      )}
    </main>
  );
}

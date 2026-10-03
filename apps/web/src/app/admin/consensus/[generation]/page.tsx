// T6.4 Consensus Preview: raw votes (review × dimension), GLOBAL / KR_APPLICABLE latest rows, diff with the previous
// snapshot, recompute button (ADMIN). Snapshots and votes are read on the server (not editor tables under RLS).
import { userClient, currentEditor } from '@/lib/db/user';
import { serviceClient } from '@/lib/db/server';
import { DIMENSION_ORDER, trimExplained, grade, type TrimSplit } from '@carlens/consensus';
import { RecomputeButton } from './recompute-button';

type Snap = { dimension: string; scope: string; as_of: string; review_count: number; pos: number; neu: number; neg: number; disagreement_index: number | null; trim_split: TrimSplit | null; source_ids: string[] | null };
const LABEL: Record<string, string> = { RIDE: '승차감', HANDLING: '핸들링', NVH: '정숙성', POWERTRAIN: '파워트레인', EFFICIENCY: '연비·효율', INTERIOR_QUALITY: '실내 품질', INFOTAINMENT: '인포테인먼트', SECOND_ROW: '2열 공간', CARGO: '적재 공간', VALUE: '가성비', AS_NETWORK: 'A/S 네트워크', RESIDUAL: '잔존가치', PROMOTION_VOLATILITY: '프로모션 변동', KR_OPTION_FIT: '국내 옵션 적합성' };
const GRADE_KO: Record<string, string> = { AGREEMENT: '의견 일치', SOME_DISAGREEMENT: '일부 이견', DISAGREEMENT: '의견 갈림' };
const POL: Record<string, string> = { POS: '+', NEU: '·', NEG: '−' };

export default async function ConsensusPage({ params }: { params: Promise<{ generation: string }> }) {
  const { generation } = await params;
  const editor = await currentEditor(await userClient());
  const svc = serviceClient();
  const { data: gens } = await svc.from('generations').select('id,slug,code').order('slug');
  const g = (gens ?? []).find((x) => x.slug === generation);
  if (!g) return <main><p role="alert">세대 {generation}를 찾을 수 없습니다.</p></main>;

  const { data: latest } = await svc.from('consensus_snapshots').select('dimension,scope,as_of,review_count,pos,neu,neg,disagreement_index,trim_split,source_ids').eq('generation_id', g.id).eq('is_latest', true);
  const latestAsOf = (latest ?? [])[0]?.as_of as string | undefined;
  const { data: prevAsOfRow } = latestAsOf
    ? await svc.from('consensus_snapshots').select('as_of').eq('generation_id', g.id).lt('as_of', latestAsOf).order('as_of', { ascending: false }).limit(1).maybeSingle()
    : { data: null };
  const { data: prev } = prevAsOfRow ? await svc.from('consensus_snapshots').select('dimension,scope,review_count,pos,neu,neg,disagreement_index').eq('generation_id', g.id).eq('as_of', prevAsOfRow.as_of) : { data: [] };
  const { data: votes } = await svc.from('review_dimension_votes').select('review_id,dimension,polarity,applicability').eq('generation_id', g.id);
  const reviewIds = [...new Set((votes ?? []).map((v) => v.review_id as string))];
  const { data: reviews } = reviewIds.length ? await svc.from('reviews').select('id,sources(title,canonical_url,country_code)').in('id', reviewIds) : { data: [] };
  const title = (id: string) => {
    const r = (reviews ?? []).find((x) => x.id === id) as unknown as { sources: { title: string | null; canonical_url: string; country_code: string | null } | null } | undefined;
    return `${r?.sources?.title ?? r?.sources?.canonical_url ?? id.slice(0, 8)}${r?.sources?.country_code ? ` (${r.sources.country_code})` : ''}`;
  };
  const snaps = (latest ?? []) as Snap[];
  const dims = DIMENSION_ORDER.filter((d) => snaps.some((s) => s.dimension === d) || (votes ?? []).some((v) => v.dimension === d));
  const find = (rows: Snap[] | Partial<Snap>[] | null, d: string, scope: string) => (rows ?? []).find((s) => s.dimension === d && s.scope === scope) as Snap | undefined;
  const cell = (s: Snap | undefined) => s ? (
    <div className="flex flex-col gap-1">
      <div className="tabular-nums">{s.review_count}표 · +{s.pos} ·{s.neu} −{s.neg}</div>
      {s.review_count >= 3 ? (
        <div className="flex h-2 w-40 overflow-hidden rounded bg-neutral-200" aria-label={`긍정 ${s.pos}, 중립 ${s.neu}, 부정 ${s.neg}`}>
          <span style={{ width: `${(s.pos / s.review_count) * 100}%` }} className="bg-emerald-600" />
          <span style={{ width: `${(s.neu / s.review_count) * 100}%` }} className="bg-neutral-400" />
          <span style={{ width: `${(s.neg / s.review_count) * 100}%` }} className="bg-orange-600" />
        </div>
      ) : <span className="text-xs text-neutral-500">데이터 부족</span>}
      {s.disagreement_index != null ? <span className="text-xs">{GRADE_KO[grade(s.disagreement_index)!]} {s.disagreement_index}{s.scope === 'GLOBAL' && trimExplained({ grade: grade(s.disagreement_index), trim_split: s.trim_split }) ? ' · 트림 차이로 설명됨' : ''}</span> : null}
    </div>
  ) : <span className="text-xs text-neutral-400">—</span>;
  const diff = (d: string, scope: string) => {
    const a = find(snaps, d, scope); const b = find(prev as Snap[], d, scope);
    if (!prevAsOfRow) return null;
    if (!b) return <span className="text-xs text-blue-700">새 항목</span>;
    if (!a) return <span className="text-xs">사라짐</span>;
    const ch = [a.review_count !== b.review_count && `표 ${b.review_count}→${a.review_count}`, a.disagreement_index !== b.disagreement_index && `이견 ${b.disagreement_index ?? '-'}→${a.disagreement_index ?? '-'}`].filter(Boolean);
    return ch.length ? <span className="text-xs text-amber-800">{ch.join(' · ')}</span> : <span className="text-xs text-neutral-400">변화 없음</span>;
  };

  return (
    <main className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">Consensus · {g.code}</h1>
        <nav aria-label="세대" className="flex gap-2 text-sm">{(gens ?? []).map((x) => <a key={x.slug} href={`/admin/consensus/${x.slug}`} aria-current={x.slug === generation ? 'page' : undefined} className={`rounded border px-2 py-1 ${x.slug === generation ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{x.code}</a>)}</nav>
        <span className="text-sm text-neutral-600">{latestAsOf ? `최신 계산 ${new Date(latestAsOf).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}` : '계산 전'} · gini_v1</span>
        {editor?.role === 'ADMIN' ? <RecomputeButton generation={generation} /> : <span className="text-xs text-neutral-500">재계산은 ADMIN만</span>}
      </div>
      <p className="text-xs text-neutral-500">리뷰 1편 × 항목 1개 = 1표. 한국 적용(KR)은 매핑에서 "적용"·"일부"인 표만 셉니다. 총점·순위는 만들지 않습니다.</p>
      <section aria-labelledby="snap-h">
        <h2 id="snap-h" className="mb-2 font-semibold">항목별 결과</h2>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="w-full min-w-[860px] text-sm" data-snapshots>
            <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">항목</th><th className="p-2">GLOBAL</th><th className="p-2">KR_APPLICABLE</th><th className="p-2">이전 계산과 비교</th></tr></thead>
            <tbody>
              {dims.map((d) => (
                <tr key={d} className="border-t align-top" data-dim={d}>
                  <th scope="row" className="p-2 text-left font-medium">{LABEL[d]}<div className="font-mono text-[10px] text-neutral-500">{d}</div></th>
                  <td className="p-2" data-scope="GLOBAL">{cell(find(snaps, d, 'GLOBAL'))}</td>
                  <td className="p-2" data-scope="KR_APPLICABLE">{cell(find(snaps, d, 'KR_APPLICABLE'))}</td>
                  <td className="p-2">{diff(d, 'GLOBAL')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!dims.length ? <p className="p-4 text-sm text-neutral-500">승인된 claim이 없어 표가 없습니다.</p> : null}
        </div>
      </section>
      <section aria-labelledby="votes-h">
        <h2 id="votes-h" className="mb-2 font-semibold">원표 (리뷰 × 항목)</h2>
        <div className="overflow-x-auto rounded border bg-white">
          <table className="text-sm" data-votes>
            <thead className="bg-neutral-100 text-xs text-neutral-600"><tr><th className="p-2 text-left">리뷰</th>{dims.map((d) => <th key={d} className="p-2" title={d}>{LABEL[d]}</th>)}</tr></thead>
            <tbody>
              {reviewIds.map((rid) => (
                <tr key={rid} className="border-t">
                  <td className="max-w-64 truncate p-2">{title(rid)}</td>
                  {dims.map((d) => {
                    const v = (votes ?? []).find((x) => x.review_id === rid && x.dimension === d);
                    return <td key={d} className="p-2 text-center font-mono" title={v ? `${v.polarity} · ${v.applicability ?? '매핑 없음'}` : ''}>{v ? <>{POL[v.polarity as string]}{!v.applicability ? <sup className="text-red-700">미매핑</sup> : v.applicability === 'NOT_APPLICABLE' ? <sup className="text-neutral-400">해외</sup> : v.applicability === 'PARTIAL' ? <sup className="text-amber-700">일부</sup> : null}</> : ''}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

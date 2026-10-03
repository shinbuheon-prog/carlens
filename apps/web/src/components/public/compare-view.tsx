'use client';
// Weight panel + scope toggle + dimension rows (04 §1 compare). Weights only reorder and highlight the 7 slider axes;
// nothing is summed, ranked or declared a winner (release test 12). State lives in the URL query (w, scope).
import { useEffect, useMemo, useRef, useState } from 'react';
import { EvidenceButton } from './evidence';
import { track } from '@/lib/events/track';
import { Bar, Grade, KrBadge } from './bits';
import { DIM_LABEL, SLIDER_DIMS, ALL_DIMS, DEFAULT_WEIGHT, krBadge } from '@/lib/public/labels';
import type { ConsensusRow, PublicClaim } from '@/lib/public/data';

type Side = { slug: string; name: string };
export type CompareData = { a: Side; b: Side; rows: ConsensusRow[]; claims: PublicClaim[]; contentId: string | null };

function parseWeights(q: string | null): Record<string, number> {
  const w: Record<string, number> = Object.fromEntries(SLIDER_DIMS.map((d) => [d, DEFAULT_WEIGHT]));
  for (const part of (q ?? '').split(',')) {
    const [d, v] = part.split(':');
    const n = Number(v);
    if (d && SLIDER_DIMS.includes(d) && Number.isInteger(n) && n >= 1 && n <= 5) w[d] = n;
  }
  return w;
}

export function CompareView({ data }: { data: CompareData }) {
  const [weights, setWeights] = useState<Record<string, number>>(() => parseWeights(null));
  // KR scope first (04 §1); when no review maps to a KR trim yet, start on all reviews instead of an empty table
  const hasKr = data.rows.some((r) => r.scope === 'KR_APPLICABLE' && r.review_count > 0);
  const [scope, setScope] = useState<'GLOBAL' | 'KR_APPLICABLE'>(hasKr ? 'KR_APPLICABLE' : 'GLOBAL');
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setWeights(parseWeights(q.get('w')));
    if (q.get('scope') === 'global') setScope('GLOBAL');
    if (q.get('scope') === 'kr') setScope('KR_APPLICABLE');
  }, []);
  function sync(nextW: Record<string, number>, nextScope: string) {
    const q = new URLSearchParams(window.location.search);
    const changed = SLIDER_DIMS.filter((d) => nextW[d] !== DEFAULT_WEIGHT).map((d) => `${d}:${nextW[d]}`).join(',');
    if (changed) q.set('w', changed); else q.delete('w');
    q.set('scope', nextScope === 'GLOBAL' ? 'global' : 'kr');
    const s = q.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${s ? `?${s}` : ''}`);
  }
  // WEIGHT_CHANGE: one event per axis after the slider settles (not one per step of a drag)
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const startW = useRef<Record<string, number>>({});
  function changed(d: string, from: number, to: number) {
    if (!(d in startW.current)) startW.current[d] = from;
    clearTimeout(timers.current[d]);
    timers.current[d] = setTimeout(() => {
      const f = startW.current[d]!;
      delete startW.current[d];
      if (f !== to) track('WEIGHT_CHANGE', { content_id: data.contentId, dimension: d, payload: { from: f, to } });
    }, 400);
  }
  const find = (slug: string, d: string, sc: string) => data.rows.find((r) => r.generation_slug === slug && r.dimension === d && r.scope === sc) ?? null;
  // stable sort: higher weight first, ties keep the default axis order
  const ordered = useMemo(() => [...SLIDER_DIMS].sort((x, y) => weights[y]! - weights[x]! || SLIDER_DIMS.indexOf(x) - SLIDER_DIMS.indexOf(y)), [weights]);
  const more = ALL_DIMS.filter((d) => !SLIDER_DIMS.includes(d) && (find(data.a.slug, d, 'GLOBAL') || find(data.b.slug, d, 'GLOBAL')));

  const rowFor = (d: string) => {
    const emphasized = SLIDER_DIMS.includes(d) && weights[d]! >= 4;
    return (
      <tr key={d} className={`block border-t align-top sm:table-row ${emphasized ? 'bg-amber-50' : ''}`} data-dim={d} data-weight={weights[d] ?? null}>
        <th scope="row" className="flex items-center justify-between gap-2 p-3 pb-0 text-left font-medium sm:table-cell sm:pb-3">
          <div>{DIM_LABEL[d]}{emphasized ? <span className="ml-1 text-xs text-amber-800">중요</span> : null}</div>
          <EvidenceButton dimension={d} claims={data.claims} contentId={data.contentId} />
        </th>
        {[data.a, data.b].map((side) => {
          const r = find(side.slug, d, scope);
          const g = find(side.slug, d, 'GLOBAL');
          const kr = find(side.slug, d, 'KR_APPLICABLE');
          return (
            <td key={side.slug} className="block p-3 pt-2 sm:table-cell sm:pt-3" data-side={side.slug}>
              <span className="mb-1 block text-xs text-neutral-500 sm:hidden">{side.name}</span>
              <Bar row={r} label={`${side.name} ${DIM_LABEL[d]}`} />
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Grade row={r} />
                <KrBadge badge={krBadge(g?.review_count ?? 0, kr?.review_count ?? 0)} />
                {r && r.source_count ? <span className="text-xs text-neutral-500">출처 {r.source_count}</span> : null}
              </div>
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="w-h" className="rounded border p-4">
        <h2 id="w-h" className="text-sm font-semibold">중요하게 보는 항목 (정렬과 강조만 바뀝니다)</h2>
        <div className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
          {SLIDER_DIMS.map((d) => (
            <label key={d} className="flex items-center gap-2 text-sm">
              <span className="w-24 shrink-0">{DIM_LABEL[d]}</span>
              <input type="range" min={1} max={5} step={1} value={weights[d]} aria-label={`${DIM_LABEL[d]} 중요도`} className="h-11 min-w-0 flex-1"
                onChange={(e) => { const to = Number(e.target.value); changed(d, weights[d]!, to); const next = { ...weights, [d]: to }; setWeights(next); sync(next, scope); }} />
              <span className="w-4 text-right tabular-nums">{weights[d]}</span>
            </label>
          ))}
        </div>
      </section>
      <div role="radiogroup" aria-label="집계 범위" className="flex gap-2">
        {([['KR_APPLICABLE', '한국 판매 트림에 해당하는 리뷰'], ['GLOBAL', '전체 리뷰']] as const).map(([v, label]) => (
          <button key={v} role="radio" aria-checked={scope === v} onClick={() => { setScope(v); sync(weights, v); }}
            className={`min-h-11 rounded border px-3 text-sm ${scope === v ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{label}</button>
        ))}
      </div>
      <div className="overflow-x-auto rounded border">
        <table className="w-full text-sm sm:min-w-[640px]" data-compare-table>
          <thead className="hidden bg-neutral-50 text-left text-xs text-neutral-600 sm:table-header-group"><tr><th className="p-3">항목</th><th className="p-3">{data.a.name}</th><th className="p-3">{data.b.name}</th></tr></thead>
          <tbody className="block sm:table-row-group">{ordered.map(rowFor)}</tbody>
        </table>
      </div>
      {more.length ? (
        <details className="rounded border">
          <summary className="min-h-11 cursor-pointer p-3 text-sm">더 보기 ({more.length}개 항목)</summary>
          <table className="w-full text-sm"><tbody className="block sm:table-row-group">{more.map(rowFor)}</tbody></table>
        </details>
      ) : null}
    </div>
  );
}

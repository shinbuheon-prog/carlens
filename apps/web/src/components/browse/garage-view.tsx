'use client';
// /garage (04 §1, D-85): saved cars on this browser, pick two to compare side by side. No winner, no score:
// the comparison lines up facts; values that differ are only marked as "다름".
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiscoverCard } from '@carlens/schemas';
import { BODY_KO, priceRange, VAT_NOT_STATED_KO } from '@/lib/public/browse';
import { track } from '@/lib/events/track';
import { CarCard } from './car-card';
import { useGarage } from './garage';
import { SUMMARY_SPECS, type SpecSummary } from '@/lib/public/spec-summary';
import { GarageChanges } from './garage-changes';

type Detail = { cards: DiscoverCard[]; facts?: Record<string, SpecSummary>; compare_paths: { path: string; generations: string[] }[] };

export function GarageView() {
  const g = useGarage();
  const [d, setD] = useState<Detail | null>(null);
  const [pick, setPick] = useState<string[]>([]);
  const sent = useRef(false);
  const key = g.slugs.join(',');
  useEffect(() => {
    if (!g.loaded) return;
    fetch('/api/v1/garage?detail=1', { cache: 'no-store' }).then((r) => r.json()).then((j: Detail) => setD(j)).catch(() => setD({ cards: [], compare_paths: [] }));
  }, [g.loaded, key]);
  useEffect(() => { if (d && !sent.current) { sent.current = true; track('GARAGE_VIEW', { payload: { cars: d.cards.length } }); } }, [d]);
  const cards = useMemo(() => (d?.cards ?? []).filter((c) => g.slugs.includes(c.generation_slug)), [d, g.slugs]);
  const chosen = pick.map((s) => cards.find((c) => c.generation_slug === s)).filter(Boolean) as DiscoverCard[];
  const toggle = (slug: string) => setPick((p) => (p.includes(slug) ? p.filter((x) => x !== slug) : p.length >= 2 ? [p[1]!, slug] : [...p, slug]));

  if (!g.loaded || !d) return <p className="mx-auto max-w-6xl px-4 py-10 text-[var(--cl-muted)]" role="status">Garage를 불러오는 중…</p>;
  if (!cards.length) return (
    <div className="mx-auto max-w-6xl px-4 py-16 text-center">
      <p className="text-lg font-semibold">아직 저장한 차가 없습니다</p>
      <p className="mt-2 text-sm text-[var(--cl-ink-2)]">구경하다 마음에 드는 차에 ♡를 누르면 여기에 모입니다. 로그인은 필요 없고, 이 브라우저에만 연결됩니다.</p>
      <a href="/discover" className="mt-6 inline-flex h-12 items-center rounded-full bg-[var(--cl-ink)] px-6 text-white">차 구경하러 가기</a>
    </div>
  );
  const pair = chosen.length === 2 ? d.compare_paths.find((c) => chosen.every((x) => c.generations.includes(x.generation_slug))) : null;
  return (
    <div className="mx-auto max-w-6xl px-4 pb-28">
      <GarageChanges cars={cards.map((c) => ({ generation_slug: c.generation_slug, name: `${c.brand_name_ko ?? c.brand_name} ${c.model_name_ko ?? c.model_name}`, start_price: c.start_price, top_price: c.top_price, priced_trim_count: c.priced_trim_count, prices_verified_at: c.prices_verified_at }))} />
      <p className="mb-4 text-sm text-[var(--cl-ink-2)]">저장한 차 <span className="cl-num">{cards.length}</span>대 · 두 대를 고르면 나란히 볼 수 있습니다. 로그인 없이 이 브라우저에만 연결됩니다.</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.generation_id} className="relative">
            <CarCard c={c} surface="GARAGE" />
            <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-white px-3 text-sm ring-1 ring-[var(--cl-line)]">
              <input type="checkbox" className="h-5 w-5" checked={pick.includes(c.generation_slug)} onChange={() => toggle(c.generation_slug)} data-pick={c.generation_slug} />
              비교에 넣기
            </label>
          </div>
        ))}
      </div>
      {chosen.length === 2 ? <SideBySide a={chosen[0]!} b={chosen[1]!} facts={d.facts ?? {}} comparePath={pair?.path ?? null} /> : null}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[var(--cl-line)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 text-sm">
          <span className="cl-num">{chosen.length ? `${chosen.length}대 선택됨` : '비교할 두 대를 고르세요'}</span>
          <a href="#side-by-side" aria-disabled={chosen.length !== 2} onClick={(e) => { if (chosen.length !== 2) { e.preventDefault(); return; } track('GARAGE_COMPARE_START', { payload: { a: chosen[0]!.generation_slug, b: chosen[1]!.generation_slug } }); }}
            className={`inline-flex h-11 items-center rounded-full px-5 ${chosen.length === 2 ? 'bg-[var(--cl-ink)] text-white' : 'bg-[var(--cl-line)] text-[var(--cl-muted)]'}`}>나란히 보기</a>
        </div>
      </div>
    </div>
  );
}

function SideBySide({ a, b, facts, comparePath }: { a: DiscoverCard; b: DiscoverCard; facts: Record<string, SpecSummary>; comparePath: string | null }) {
  const f = (c: DiscoverCard) => facts[c.generation_slug];
  const list = (xs: string[] | undefined) => (xs?.length ? xs.join(' · ') : '—');
  const rows: [string, (c: DiscoverCard) => string][] = [
    ['국내 가격', (c) => { const r = priceRange(c.start_price, c.top_price); return r ? (c.prices_vat_not_stated ? `${r} (${VAT_NOT_STATED_KO})` : r) : '가격 확인 전'; }],
    ['차체', (c) => (c.body_type ? BODY_KO[c.body_type] ?? c.body_type : '—')],
    ['국내 트림 수', (c) => (c.priced_trim_count ? `${c.priced_trim_count}개` : '—')],
    ['연료', (c) => list(f(c)?.fuels)],
    ['구동', (c) => list(f(c)?.drivetrains)],
    // official KR specs (D-93): a row appears only when at least one of the two states it
    ...SUMMARY_SPECS.filter((s) => f(a)?.specs[s.key] || f(b)?.specs[s.key]).map((s) => [s.label, (c: DiscoverCard) => f(c)?.specs[s.key] ?? '—'] as [string, (c: DiscoverCard) => string]),
    ['리뷰 분석', (c) => (c.has_review_intelligence ? '있음' : '준비 중')],
  ];
  const hasSpecs = SUMMARY_SPECS.some((s) => f(a)?.specs[s.key] || f(b)?.specs[s.key]);
  const name = (c: DiscoverCard) => `${c.brand_name_ko ?? c.brand_name} ${c.model_name_ko ?? c.model_name}`;
  return (
    <section id="side-by-side" aria-labelledby="sbs-h" className="mt-10 rounded-2xl border border-[var(--cl-line)] bg-white p-4 sm:p-6">
      <h2 id="sbs-h" className="text-lg font-semibold">나란히 보기</h2>
      <p className="mt-1 text-xs text-[var(--cl-muted)]">같은 항목을 나란히 놓을 뿐, 어느 차가 낫다고 표시하지 않습니다.</p>
      <table className="mt-4 w-full table-fixed text-sm" data-side-by-side>
        <thead><tr><th className="w-28 p-2 text-left text-xs font-medium text-[var(--cl-muted)]">항목</th><th className="p-2 text-left">{name(a)} <span className="font-normal text-[var(--cl-muted)]">{a.generation_code}</span></th><th className="p-2 text-left">{name(b)} <span className="font-normal text-[var(--cl-muted)]">{b.generation_code}</span></th></tr></thead>
        <tbody>
          {rows.map(([label, f]) => {
            const va = f(a), vb = f(b);
            return <tr key={label} className="border-t border-[var(--cl-line)]"><th scope="row" className="p-2 text-left text-xs font-medium text-[var(--cl-muted)]">{label}{va !== vb ? <span className="ml-1 rounded bg-[var(--cl-bg)] px-1 text-[10px]">다름</span> : null}</th><td className="cl-num p-2">{va}</td><td className="cl-num p-2">{vb}</td></tr>;
          })}
        </tbody>
      </table>
      {hasSpecs ? <p className="mt-2 text-xs text-[var(--cl-muted)]" data-sbs-spec-note>제원은 제조사·공식 수입사가 국내에 표시한 값의 트림 범위입니다. 브랜드마다 표기 기준이 달라 차종 페이지의 트림별 &apos;기준&apos;을 함께 보세요.</p> : null}
      {comparePath
        ? <a href={comparePath} className="mt-4 inline-flex h-11 items-center rounded-full bg-[var(--cl-ink)] px-5 text-sm text-white">리뷰 항목별 합의까지 비교하기</a>
        : <p className="mt-4 text-xs text-[var(--cl-muted)]">두 차종 모두 리뷰 분석이 공개되면 승차감·정숙성 같은 항목별 리뷰 합의도 나란히 볼 수 있습니다.</p>}
    </section>
  );
}

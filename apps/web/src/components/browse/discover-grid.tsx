'use client';
// /discover filters + grid (benchmark: chips with result counts, neutral sorts only — no "인기"/"추천").
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DiscoverCard } from '@carlens/schemas';
import { BODY_KO } from '@/lib/public/browse';
import { track } from '@/lib/events/track';
import { CarCard } from './car-card';

const PRICE_BANDS = [
  { key: 'u7', label: '7천만 원 이하', lo: 0, hi: 70_000_000 },
  { key: '7to10', label: '7천만~1억', lo: 70_000_000, hi: 100_000_000 },
  { key: '10to15', label: '1억~1억 5천', lo: 100_000_000, hi: 150_000_000 },
  { key: 'o15', label: '1억 5천 이상', lo: 150_000_000, hi: Infinity },
] as const;
const SORTS = [
  { key: 'brand', label: '브랜드순' },
  { key: 'price-asc', label: '가격 낮은 순' },
  { key: 'price-desc', label: '가격 높은 순' },
] as const;

// Attribute rows (Netflix-style browsing): each row is a plain attribute filter, never a ranking; cards keep brand order.
const FUELS = [
  { key: 'ev', label: '전기차', test: (c: DiscoverCard) => !!c.fuels?.includes('ev') },
  { key: 'hybrid', label: '하이브리드·PHEV', test: (c: DiscoverCard) => !!c.fuels?.some((x) => x === 'hev' || x === 'phev') },
] as const;
const ROWS: { key: string; title: string; note: string; test: (c: DiscoverCard) => boolean; min: number; apply?: Partial<Filters> }[] = [
  { key: 'ev', title: '전기차', note: '국내 판매 트림에 전기 모델이 있는 차', test: FUELS[0].test, min: 3, apply: { fuel: 'ev' } },
  { key: 'hybrid', title: '하이브리드·PHEV', note: '국내 판매 트림에 하이브리드·플러그인 하이브리드가 있는 차', test: FUELS[1].test, min: 3, apply: { fuel: 'hybrid' } },
  { key: 'suv-u10', title: '1억 원 이하 SUV', note: '공식 시작 가격 기준', test: (c) => c.body_type === 'SUV' && c.start_price != null && c.start_price < 100_000_000, min: 3, apply: { body: 'SUV' } },
  { key: 'o15', title: '1억 5천만 원 이상', note: '공식 시작 가격 기준', test: (c) => c.start_price != null && c.start_price >= 150_000_000, min: 3, apply: { band: 'o15' } },
  { key: 'review', title: '해외·국내 리뷰 분석이 있는 차', note: '항목별 리뷰 합의를 볼 수 있음', test: (c) => c.has_review_intelligence, min: 1 },
];

// below 640px each chip group is one swipeable line (four wrapped groups would take a whole screen); wrapped from sm up
const CHIP_ROW = '-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden [&>*]:shrink-0';

type Filters = { brand: string | null; body: string | null; band: string | null; fuel: string | null; sort: (typeof SORTS)[number]['key'] };

function inBand(c: DiscoverCard, band: string | null) {
  if (!band) return true;
  const b = PRICE_BANDS.find((x) => x.key === band)!;
  return c.start_price != null && c.start_price >= b.lo && c.start_price < b.hi;
}

export function DiscoverGrid({ cards }: { cards: DiscoverCard[] }) {
  const [f, setF] = useState<Filters>({ brand: null, body: null, band: null, fuel: null, sort: 'brand' });
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) { sent.current = true; track('DISCOVER_VIEW', { payload: { cards: cards.length } }); } }, [cards.length]);

  const brands = useMemo(() => [...new Map(cards.map((c) => [c.brand_slug, c.brand_name_ko ?? c.brand_name])).entries()], [cards]);
  const bodies = useMemo(() => [...new Set(cards.map((c) => c.body_type).filter(Boolean) as string[])], [cards]);
  const inFuel = (c: DiscoverCard, fuel: string | null) => !fuel || !!FUELS.find((x) => x.key === fuel)?.test(c);
  const match = (c: DiscoverCard, skip?: keyof Filters) =>
    (skip === 'brand' || !f.brand || c.brand_slug === f.brand) && (skip === 'body' || !f.body || c.body_type === f.body) && (skip === 'band' || inBand(c, f.band)) && (skip === 'fuel' || inFuel(c, f.fuel));
  const count = (k: 'brand' | 'body' | 'band' | 'fuel', v: string) => cards.filter((c) => match(c, k) && (k === 'brand' ? c.brand_slug === v : k === 'body' ? c.body_type === v : k === 'fuel' ? inFuel(c, v) : inBand(c, v))).length;
  const anyFilter = !!(f.brand || f.body || f.band || f.fuel);
  const rows = useMemo(() => ROWS.map((r) => ({ ...r, items: cards.filter(r.test) })).filter((r) => r.items.length >= r.min), [cards]);

  const shown = useMemo(() => {
    const list = cards.filter((c) => match(c));
    const price = (c: DiscoverCard) => c.start_price ?? (f.sort === 'price-asc' ? Infinity : -Infinity);
    if (f.sort === 'price-asc') list.sort((a, b) => price(a) - price(b));
    else if (f.sort === 'price-desc') list.sort((a, b) => price(b) - price(a));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, f]);

  const toggle = (k: 'brand' | 'body' | 'band' | 'fuel', v: string) => setF((p) => ({ ...p, [k]: p[k] === v ? null : v }));
  const Chip = ({ k, v, label }: { k: 'brand' | 'body' | 'band' | 'fuel'; v: string; label: string }) => {
    const n = count(k, v);
    return <button type="button" className="cl-chip" aria-pressed={f[k] === v} disabled={!n && f[k] !== v} onClick={() => toggle(k, v)}>{label} <span className="cl-num text-xs opacity-70">{n}</span></button>;
  };

  return (
    <section aria-labelledby="discover-h" className="mx-auto max-w-6xl px-4 pb-6">
      {!anyFilter && rows.length ? (
        <div className="flex flex-col gap-6 pt-4" data-theme-rows>
          {rows.map((r) => (
            <section key={r.key} aria-labelledby={`row-${r.key}`} className="flex flex-col gap-2" data-theme-row={r.key}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <h2 id={`row-${r.key}`} className="text-lg font-semibold tracking-tight">{r.title} <span className="cl-num text-sm font-normal text-[var(--cl-muted)]">{r.items.length}</span></h2>
                  <p className="text-xs text-[var(--cl-muted)]">{r.note}</p>
                </div>
                {r.apply ? <button type="button" className="inline-flex min-h-11 shrink-0 items-center px-1 text-sm underline" onClick={() => setF((p) => ({ ...p, ...r.apply }))}>모두 보기</button> : null}
              </div>
              <div className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="list">
                {r.items.map((c) => <div key={c.generation_id} role="listitem" className="w-[260px] shrink-0 snap-start"><CarCard c={c} compact row={r.key} /></div>)}
              </div>
            </section>
          ))}
          <h2 className="text-lg font-semibold tracking-tight">전체 차종</h2>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 py-4">
        <div role="group" aria-label="브랜드" className={CHIP_ROW}>{brands.map(([slug, name]) => <Chip key={slug} k="brand" v={slug} label={name} />)}</div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-2">
          <div role="group" aria-label="차체" className={CHIP_ROW}>{bodies.map((b) => <Chip key={b} k="body" v={b} label={BODY_KO[b] ?? b} />)}</div>
          <span aria-hidden="true" className="mx-1 hidden w-px bg-[var(--cl-line)] sm:block" />
          <div role="group" aria-label="시작 가격" className={CHIP_ROW}>{PRICE_BANDS.map((b) => <Chip key={b.key} k="band" v={b.key} label={b.label} />)}</div>
          <span aria-hidden="true" className="mx-1 hidden w-px bg-[var(--cl-line)] sm:block" />
          <div role="group" aria-label="연료" className={CHIP_ROW}>{FUELS.map((x) => <Chip key={x.key} k="fuel" v={x.key} label={x.label} />)}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p id="discover-h" className="cl-num text-[var(--cl-ink-2)]" aria-live="polite">{shown.length}개 차종{anyFilter ? <button type="button" className="ml-2 inline-flex min-h-11 items-center px-1 underline" onClick={() => setF((p) => ({ ...p, brand: null, body: null, band: null, fuel: null }))} data-filter-reset>필터 모두 풀기</button> : null}</p>
          <label className="flex items-center gap-2">정렬
            <select value={f.sort} onChange={(e) => setF((p) => ({ ...p, sort: e.target.value as Filters['sort'] }))} className="min-h-10 rounded-lg border border-[var(--cl-line)] bg-white px-2">
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
        </div>
      </div>
      {shown.length
        ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3" data-grid>{shown.map((c, i) => <CarCard key={c.generation_id} c={c} eager={i < 6} list />)}</div>
        : <p className="rounded-xl border border-dashed border-[var(--cl-line)] p-8 text-center text-[var(--cl-muted)]">{cards.length ? '조건에 맞는 차종이 없습니다. 필터를 하나 풀어 보세요.' : '공개된 차종을 준비하고 있습니다. 공식 가격표 대조와 사진 확인을 마친 차종부터 보여 드립니다.'}</p>}
    </section>
  );
}

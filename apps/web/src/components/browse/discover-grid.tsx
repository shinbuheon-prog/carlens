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

type Filters = { brand: string | null; body: string | null; band: string | null; sort: (typeof SORTS)[number]['key'] };

function inBand(c: DiscoverCard, band: string | null) {
  if (!band) return true;
  const b = PRICE_BANDS.find((x) => x.key === band)!;
  return c.start_price != null && c.start_price >= b.lo && c.start_price < b.hi;
}

export function DiscoverGrid({ cards }: { cards: DiscoverCard[] }) {
  const [f, setF] = useState<Filters>({ brand: null, body: null, band: null, sort: 'brand' });
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) { sent.current = true; track('DISCOVER_VIEW', { payload: { cards: cards.length } }); } }, [cards.length]);

  const brands = useMemo(() => [...new Map(cards.map((c) => [c.brand_slug, c.brand_name_ko ?? c.brand_name])).entries()], [cards]);
  const bodies = useMemo(() => [...new Set(cards.map((c) => c.body_type).filter(Boolean) as string[])], [cards]);
  const match = (c: DiscoverCard, skip?: keyof Filters) =>
    (skip === 'brand' || !f.brand || c.brand_slug === f.brand) && (skip === 'body' || !f.body || c.body_type === f.body) && (skip === 'band' || inBand(c, f.band));
  const count = (k: 'brand' | 'body' | 'band', v: string) => cards.filter((c) => match(c, k) && (k === 'brand' ? c.brand_slug === v : k === 'body' ? c.body_type === v : inBand(c, v))).length;

  const shown = useMemo(() => {
    const list = cards.filter((c) => match(c));
    const price = (c: DiscoverCard) => c.start_price ?? (f.sort === 'price-asc' ? Infinity : -Infinity);
    if (f.sort === 'price-asc') list.sort((a, b) => price(a) - price(b));
    else if (f.sort === 'price-desc') list.sort((a, b) => price(b) - price(a));
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, f]);

  const toggle = (k: 'brand' | 'body' | 'band', v: string) => setF((p) => ({ ...p, [k]: p[k] === v ? null : v }));
  const Chip = ({ k, v, label }: { k: 'brand' | 'body' | 'band'; v: string; label: string }) => {
    const n = count(k, v);
    return <button type="button" className="cl-chip" aria-pressed={f[k] === v} disabled={!n && f[k] !== v} onClick={() => toggle(k, v)}>{label} <span className="cl-num text-xs opacity-70">{n}</span></button>;
  };

  return (
    <section aria-labelledby="discover-h" className="mx-auto max-w-6xl px-4 pb-6">
      <div className="flex flex-col gap-3 py-4">
        <div role="group" aria-label="브랜드" className="flex flex-wrap gap-2">{brands.map(([slug, name]) => <Chip key={slug} k="brand" v={slug} label={name} />)}</div>
        <div className="flex flex-wrap gap-2">
          <div role="group" aria-label="차체" className="flex flex-wrap gap-2">{bodies.map((b) => <Chip key={b} k="body" v={b} label={BODY_KO[b] ?? b} />)}</div>
          <span aria-hidden="true" className="mx-1 hidden w-px bg-[var(--cl-line)] sm:block" />
          <div role="group" aria-label="시작 가격" className="flex flex-wrap gap-2">{PRICE_BANDS.map((b) => <Chip key={b.key} k="band" v={b.key} label={b.label} />)}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p id="discover-h" className="cl-num text-[var(--cl-ink-2)]" aria-live="polite">{shown.length}개 차종</p>
          <label className="flex items-center gap-2">정렬
            <select value={f.sort} onChange={(e) => setF((p) => ({ ...p, sort: e.target.value as Filters['sort'] }))} className="min-h-10 rounded-lg border border-[var(--cl-line)] bg-white px-2">
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
        </div>
      </div>
      {shown.length
        ? <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" data-grid>{shown.map((c, i) => <CarCard key={c.generation_id} c={c} eager={i < 6} />)}</div>
        : <p className="rounded-xl border border-dashed border-[var(--cl-line)] p-8 text-center text-[var(--cl-muted)]">{cards.length ? '조건에 맞는 차종이 없습니다. 필터를 하나 풀어 보세요.' : '공개된 차종을 준비하고 있습니다. 공식 가격표 대조와 사진 확인을 마친 차종부터 보여 드립니다.'}</p>}
    </section>
  );
}

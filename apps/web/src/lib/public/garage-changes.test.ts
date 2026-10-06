import { describe, expect, it } from 'vitest';
import { garageChanges, parseSnapshot, snapshotOf, type CarFacts } from './garage-changes';

const car = (o: Partial<CarFacts> = {}): CarFacts => ({ generation_slug: 'syn-a', name: 'SYNTHETIC A', start_price: 60_000_000, top_price: 80_000_000, priced_trim_count: 3, prices_verified_at: '2026-10-01T00:00:00Z', ...o });

describe('garage changes (G3-1)', () => {
  it('first visit or no change: nothing to show', () => {
    expect(garageChanges(null, [car()])).toEqual([]);
    expect(garageChanges(snapshotOf([car()], '2026-10-01'), [car()])).toEqual([]);
  });
  it('reports price, trim count and re-check changes as facts', () => {
    const prev = snapshotOf([car()], '2026-10-01');
    const [c] = garageChanges(prev, [car({ start_price: 61_500_000, priced_trim_count: 4, prices_verified_at: '2026-10-06T03:00:00Z' })]);
    expect(c!.lines).toEqual(['시작 가격 6,000만 원 → 6,150만 원', '공식 가격이 있는 국내 트림 3개 → 4개', '공식 가격 다시 확인 2026.10.06']);
    expect(c!.lines.join(' ')).not.toMatch(/추천|지금|기다|인상|하락|오름|내림/);
  });
  it('a car saved after the last visit is not reported', () => {
    expect(garageChanges(snapshotOf([car()], '2026-10-01'), [car({ generation_slug: 'syn-b', start_price: 1 })])).toEqual([]);
  });
  it('a broken snapshot is ignored', () => {
    expect(parseSnapshot('{oops')).toBeNull();
    expect(parseSnapshot(JSON.stringify({ cars: {} }))).toBeNull();
    expect(parseSnapshot(null)).toBeNull();
  });
});

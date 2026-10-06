// Track G · G3-1: what changed in the saved cars' official data since this browser's last /garage visit.
// The snapshot lives in the browser only (localStorage, no server, no contact details); this module is pure.
// Compared: start / top official price, number of priced KR trims, and the date the official prices were last checked.
// It reports facts only — no "price went up, buy now" advice, no ranking.
import { wonShort } from './browse';

export const SNAPSHOT_KEY = 'cl_garage_snapshot_v1';
export type CarFacts = { generation_slug: string; name: string; start_price: number | null; top_price: number | null; priced_trim_count: number; prices_verified_at: string | null };
export type Snapshot = { at: string; cars: Record<string, Omit<CarFacts, 'generation_slug' | 'name'>> };
export type CarChange = { generation_slug: string; name: string; lines: string[] };

const money = (n: number | null) => (n == null ? '가격 확인 전' : `${wonShort(n)} 원`);
const day = (s: string) => s.slice(0, 10).replace(/-/g, '.');

export function snapshotOf(cars: CarFacts[], at: string): Snapshot {
  return { at, cars: Object.fromEntries(cars.map(({ generation_slug, name: _n, ...f }) => [generation_slug, f])) };
}

// cars saved after the last visit have no previous facts and are not reported
export function garageChanges(prev: Snapshot | null, cars: CarFacts[]): CarChange[] {
  if (!prev) return [];
  const out: CarChange[] = [];
  for (const c of cars) {
    const p = prev.cars[c.generation_slug];
    if (!p) continue;
    const lines: string[] = [];
    if (p.start_price !== c.start_price) lines.push(`시작 가격 ${money(p.start_price)} → ${money(c.start_price)}`);
    if (p.top_price !== c.top_price) lines.push(`최고 가격 ${money(p.top_price)} → ${money(c.top_price)}`);
    if (p.priced_trim_count !== c.priced_trim_count) lines.push(`공식 가격이 있는 국내 트림 ${p.priced_trim_count}개 → ${c.priced_trim_count}개`);
    if (c.prices_verified_at && p.prices_verified_at !== c.prices_verified_at) lines.push(`공식 가격 다시 확인 ${day(c.prices_verified_at)}`);
    if (lines.length) out.push({ generation_slug: c.generation_slug, name: c.name, lines });
  }
  return out;
}

export function parseSnapshot(raw: string | null): Snapshot | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Snapshot;
    return s && typeof s.at === 'string' && s.cars && typeof s.cars === 'object' ? s : null;
  } catch { return null; }
}

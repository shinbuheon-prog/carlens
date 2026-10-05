// One car's official KR facts summarised for side-by-side reading (Garage, 00 D-85/D-93): ranges over the priced trims
// exactly as stated, fuels and drivetrains. Nothing is converted, scored or ranked; a value no trim states is absent.
import type { TrimSpecKey } from '@carlens/schemas';
import type { BrowseTrim } from './browse';
import { FUEL_KO } from './browse';

export const SUMMARY_SPECS: { key: TrimSpecKey; label: string; unit: string }[] = [
  { key: 'length_mm', label: '전장', unit: 'mm' }, { key: 'width_mm', label: '전폭', unit: 'mm' }, { key: 'height_mm', label: '전고', unit: 'mm' },
  { key: 'wheelbase_mm', label: '휠베이스', unit: 'mm' }, { key: 'trunk_l', label: '트렁크', unit: 'L' }, { key: 'seats', label: '승차 정원', unit: '인승' },
  { key: 'power_ps', label: '최고 출력', unit: '마력' }, { key: 'accel_0_100_s', label: '0→100km/h', unit: '초' },
  { key: 'fuel_economy_kmpl', label: '복합 연비', unit: 'km/L' }, { key: 'ev_efficiency_kmkwh', label: '복합 전비', unit: 'km/kWh' },
  { key: 'ev_range_km', label: '1회 충전 주행거리', unit: 'km' },
];

export type SpecSummary = { fuels: string[]; drivetrains: string[]; specs: Partial<Record<TrimSpecKey, string>> };

const n = (v: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export function specSummary(trims: Pick<BrowseTrim, 'fuel' | 'drivetrain' | 'specs'>[]): SpecSummary {
  const specs: SpecSummary['specs'] = {};
  for (const s of SUMMARY_SPECS) {
    const v = trims.map((t) => t.specs?.[s.key]).filter((x): x is number => typeof x === 'number');
    if (!v.length) continue;
    const lo = Math.min(...v), hi = Math.max(...v);
    specs[s.key] = `${lo === hi ? n(lo) : `${n(lo)}~${n(hi)}`} ${s.unit}`;
  }
  const uniq = (xs: (string | null)[]) => [...new Set(xs.filter(Boolean) as string[])];
  return { fuels: uniq(trims.map((t) => (t.fuel ? FUEL_KO[t.fuel] ?? t.fuel : null))), drivetrains: uniq(trims.map((t) => t.drivetrain)).sort(), specs };
}

// Official KR specs (00 D-93): numbers exactly as the manufacturer / importer states them, with the source link.
// Size facts shown once (or as a range across trims); performance and efficiency per trim. No score, no "best".
import type { TrimSpecKey } from '@carlens/schemas';
import { SourceCheckBadge } from './source-check-badge';
import type { BrowseHub } from '@/lib/public/browse';

const SIZE: { key: TrimSpecKey; label: string; unit: string }[] = [
  { key: 'length_mm', label: '전장', unit: 'mm' }, { key: 'width_mm', label: '전폭', unit: 'mm' }, { key: 'height_mm', label: '전고', unit: 'mm' },
  { key: 'wheelbase_mm', label: '휠베이스', unit: 'mm' }, { key: 'trunk_l', label: '트렁크', unit: 'L' }, { key: 'seats', label: '승차 정원', unit: '인승' },
  { key: 'curb_weight_kg', label: '공차 중량', unit: 'kg' },
];
const PER_TRIM: { key: TrimSpecKey; label: string; unit: string }[] = [
  { key: 'power_ps', label: '최고 출력', unit: '마력' }, { key: 'torque_kgm', label: '최대 토크', unit: 'kg·m' }, { key: 'torque_nm', label: '최대 토크', unit: 'Nm' },
  { key: 'accel_0_100_s', label: '0→100km/h', unit: '초' }, { key: 'top_speed_kmh', label: '최고 속도', unit: 'km/h' },
  { key: 'fuel_economy_kmpl', label: '복합 연비', unit: 'km/L' }, { key: 'ev_efficiency_kmkwh', label: '복합 전비', unit: 'km/kWh' },
  { key: 'ev_range_km', label: '1회 충전 주행거리', unit: 'km' }, { key: 'battery_kwh', label: '배터리', unit: 'kWh' },
];
const n = (v: number) => v.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

export function SpecBlock({ hub, failed = [] }: { hub: BrowseHub; failed?: readonly string[] }) {
  const trims = hub.kr_trims.filter((t) => t.specs && Object.keys(t.specs).length);
  if (!trims.length) return null;
  const vals = (k: TrimSpecKey) => trims.map((t) => t.specs?.[k]).filter((v): v is number => typeof v === 'number');
  const size = SIZE.map((s) => ({ ...s, v: vals(s.key) })).filter((s) => s.v.length);
  const cols = PER_TRIM.filter((c) => vals(c.key).length);
  const sources = [...new Set(trims.map((t) => t.specs_source_url).filter(Boolean) as string[])];
  // one source -> one link under the table; several (one page per trim) -> each trim carries its own link
  const multi = sources.length > 1;
  return (
    <section aria-labelledby="spec-h" className="flex flex-col gap-3" data-spec-block>
      <h2 id="spec-h" className="text-lg font-semibold">제원 · 국내 공식</h2>
      {size.length ? (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-px overflow-hidden rounded-xl border border-[var(--cl-line)] bg-[var(--cl-line)]">
          {size.map((s) => {
            const lo = Math.min(...s.v), hi = Math.max(...s.v);
            return (
              <div key={s.key} className="flex flex-col gap-0.5 bg-white p-3">
                <dt className="text-xs text-[var(--cl-muted)]">{s.label}</dt>
                <dd className="cl-num text-base font-semibold">{lo === hi ? n(lo) : `${n(lo)}~${n(hi)}`}<span className="ml-0.5 text-xs font-normal text-[var(--cl-muted)]">{s.unit}</span></dd>
              </div>
            );
          })}
        </dl>
      ) : null}
      {cols.length ? (
        <div className="overflow-x-auto rounded-xl border border-[var(--cl-line)] bg-white">
          <table className="w-full text-sm" data-spec-table>
            <thead className="text-left text-xs text-[var(--cl-muted)]"><tr><th className="sticky left-0 z-10 min-w-[9.5rem] bg-white p-3 font-medium sm:min-w-[12rem]">트림</th>{cols.map((c) => <th key={c.key} className="whitespace-nowrap p-3 text-right font-medium">{c.label} <span className="font-normal">({c.unit})</span></th>)}</tr></thead>
            <tbody>
              {trims.map((t) => (
                <tr key={t.trim_id} className="border-t border-[var(--cl-line)]">
                  <td className="sticky left-0 z-10 min-w-[9.5rem] bg-white p-3 font-medium sm:min-w-[12rem]">
                    {t.name}
                    {t.specs?.note || (multi && t.specs_source_url) ? (
                      <span className="mt-1 flex flex-wrap items-start gap-x-3 text-xs font-normal text-[var(--cl-muted)]">
                        {t.specs?.note ? <details><summary className="inline-flex min-h-6 cursor-pointer select-none items-center">기준</summary><p className="mt-1 max-w-[46ch] leading-relaxed">{t.specs.note}</p></details> : null}
                        {multi && t.specs_source_url ? <a className="inline-flex min-h-6 items-center underline" href={t.specs_source_url} target="_blank" rel="noopener noreferrer" data-spec-source>출처 ↗</a> : null}
                        {multi ? <SourceCheckBadge urls={[t.specs_source_url]} failed={failed} /> : null}
                      </span>
                    ) : null}
                  </td>
                  {cols.map((c) => <td key={c.key} className="cl-num p-3 text-right">{typeof t.specs?.[c.key] === 'number' ? n(t.specs[c.key]!) : <span className="text-[var(--cl-muted)]">—</span>}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="text-xs text-[var(--cl-muted)]">
        제조사·공식 수입사가 국내에 표시한 값입니다. 브랜드마다 표기 기준(시스템 합산·엔진 단독 출력 등)이 달라 트림별 '기준'을 함께 보세요. 옵션·휠 크기에 따라 다를 수 있으며, 표시되지 않은 항목은 비워 둡니다(—) ·{' '}
        {multi ? '출처는 트림 이름 아래에 있습니다.' : sources.map((u) => <a key={u} className="underline" href={u} target="_blank" rel="noopener noreferrer" data-spec-source>공식 제원</a>)}{multi ? null : <SourceCheckBadge urls={sources} failed={failed} />}
      </p>
    </section>
  );
}

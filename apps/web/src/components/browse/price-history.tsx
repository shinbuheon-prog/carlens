// Vehicle hub "공식 가격 변경 이력" (track G · G2-2): the official price periods kept since the first check (0026 never
// overwrites a price). Trims whose price changed are listed period by period with the source; when nothing changed
// the block says so with the last check date. No forecast, no "buy now / wait" wording, no ranking of trims.
import type { PricePeriod } from '@/lib/public/browse';
import { officialLink, VAT_NOT_STATED_KO } from '@/lib/public/browse';

const day = (d: string) => d.slice(0, 10).replace(/-/g, '.');
const kst = (s: string) => new Date(s).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });

export function PriceHistory({ periods }: { periods: PricePeriod[] }) {
  if (!periods.length) return null;
  const byTrim = new Map<string, PricePeriod[]>();
  for (const p of periods) byTrim.set(p.trim_id, [...(byTrim.get(p.trim_id) ?? []), p]);
  const changed = [...byTrim.values()].filter((rows) => rows.length > 1);
  const checked = periods.map((p) => p.verified_at).filter(Boolean).sort().at(-1) ?? null;
  return (
    <section aria-labelledby="price-history-h" className="flex flex-col gap-3" data-price-history>
      <h2 id="price-history-h" className="text-lg font-semibold">공식 가격 변경 이력</h2>
      {!changed.length ? (
        <p className="text-sm text-[var(--cl-ink-2)]" data-price-history-none>변경 이력 없음{checked ? ` · 확인 ${kst(checked)}` : ''}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[var(--cl-line)] bg-white">
          <table className="w-full text-sm" data-price-history-table>
            <thead className="text-left text-xs text-[var(--cl-muted)]"><tr><th className="p-3 font-medium">트림</th><th className="p-3 font-medium">적용 기간</th><th className="p-3 text-right font-medium">공식 가격</th><th className="p-3 font-medium">출처</th></tr></thead>
            <tbody>
              {changed.flatMap((rows) => rows.map((p, k) => (
                <tr key={`${p.trim_id}-${p.valid_from}`} className="border-t border-[var(--cl-line)]" data-price-period={p.valid_to ? 'closed' : 'current'}>
                  <td className="p-3 font-medium">{k === 0 ? p.trim_name : ''}</td>
                  <td className="cl-num p-3 text-[var(--cl-ink-2)]">{day(p.valid_from)} ~ {p.valid_to ? day(p.valid_to) : '현재'}</td>
                  <td className="cl-num p-3 text-right">{p.price.toLocaleString('ko-KR')}원{p.vat_status === 'NOT_STATED' ? <span className="block text-[11px] text-[var(--cl-muted)]">{VAT_NOT_STATED_KO}</span> : null}</td>
                  <td className="p-3 text-xs">{p.official_source_url ? <a className="underline" href={officialLink(p.official_source_url)} target="_blank" rel="noopener noreferrer">공식 가격표</a> : '—'}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-[var(--cl-muted)]">carlens가 공식 가격표를 확인한 시점마다 남긴 기록입니다. 확인하지 않은 기간의 변동은 담기지 않으며, 옵션·등록비·프로모션은 제외합니다.</p>
    </section>
  );
}

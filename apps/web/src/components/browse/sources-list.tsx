// Filter form (plain GET, no script, no data collected) and the list for /sources (00 D-117).
import { countryLabel, safeHref, type SourceFilters, type SourceRow } from '@/lib/public/sources';

export function SourcesFilter({ options, current }: { options: { cars: { slug: string; label: string }[]; countries: { code: string; label: string }[] }; current: SourceFilters }) {
  const sel = 'h-11 min-w-0 rounded-lg border border-[var(--cl-line)] bg-white px-3 text-sm';
  return (
    <form method="get" action="/sources" className="flex flex-col gap-2 sm:flex-row sm:items-end" data-sources-filter>
      <label className="flex min-w-0 flex-col gap-1 text-xs text-[var(--cl-muted)]">차종
        <select name="car" defaultValue={current.car ?? ''} className={sel}>
          <option value="">전체</option>
          {options.cars.map((c) => <option key={c.slug} value={c.slug}>{c.label}</option>)}
        </select>
      </label>
      <label className="flex min-w-0 flex-col gap-1 text-xs text-[var(--cl-muted)]">국가
        <select name="country" defaultValue={current.country ?? ''} className={sel}>
          <option value="">전체</option>
          {options.countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
        </select>
      </label>
      <button type="submit" className="h-11 rounded-lg bg-[var(--cl-ink)] px-4 text-sm text-white">보기</button>
      {current.car || current.country ? <a href="/sources" className="inline-flex h-11 items-center px-2 text-sm underline">필터 지우기</a> : null}
    </form>
  );
}

export function SourcesList({ rows }: { rows: SourceRow[] }) {
  return (
    <ul className="flex flex-col gap-3" data-sources-list>
      {rows.map((r) => {
        const href = safeHref(r.url);
        return (
          <li key={r.url} className="rounded-xl border border-[var(--cl-line)] bg-white p-4" data-source-row>
            <p className="text-sm text-[var(--cl-muted)]"><span data-source-publisher>{r.publisher ?? '매체 미상'}</span> · {countryLabel(r.country_code)}{r.published_on ? <> · <time dateTime={r.published_on}>{r.published_on}</time></> : null}</p>
            <p className="mt-1 break-words font-semibold">{r.title ?? r.url}</p>
            {r.car_label ? <p className="mt-1 text-sm text-[var(--cl-ink-2)]">관련 차종: {r.car_label}</p> : null}
            {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-11 items-center text-sm underline" data-source-link>원문 보기</a> : null}
          </li>
        );
      })}
    </ul>
  );
}

// G1-5b "이 분석에 쓴 출처" (00 D-117): under the review analysis of a hub and a report. Data-product styling (CLAUDE.md
// rule 13): a plain list, no cards, photos or ads. Nothing is rendered when no source qualifies.
import { countryLabel, safeHref, type PublicSource } from '@/lib/public/sources';

export function AnalysisSources({ rows, slug, heading = '이 분석에 쓴 출처' }: { rows: PublicSource[]; slug: string; heading?: string }) {
  if (!rows.length) return null;
  return (
    <section aria-labelledby="analysis-sources" className="flex flex-col gap-2 border-t border-[var(--cl-line)] pt-5" data-analysis-sources>
      <h2 id="analysis-sources" className="text-lg font-semibold">{heading}</h2>
      <p className="text-sm text-[var(--cl-ink-2)]">위 분석의 승인된 리뷰 의견이 나온 글입니다. 전문은 싣지 않고 원문 링크로만 안내합니다. <span className="cl-num">{rows.length}건</span></p>
      <ul className="flex flex-col divide-y divide-[var(--cl-line)] text-sm">
        {rows.map((r) => {
          const href = safeHref(r.url);
          return (
            <li key={r.url} className="flex flex-col gap-0.5 py-2" data-analysis-source>
              <span className="text-[var(--cl-muted)]">{r.publisher ?? '매체 미상'} · {countryLabel(r.country_code)}{r.published_on ? <> · <time dateTime={r.published_on}>{r.published_on}</time></> : null}</span>
              {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="break-words underline" data-source-link>{r.title ?? r.url}</a> : <span className="break-words">{r.title ?? r.url}</span>}
            </li>
          );
        })}
      </ul>
      <a href={`/sources?car=${encodeURIComponent(slug)}`} className="inline-flex min-h-11 items-center text-sm underline" data-all-sources>참고한 출처 전체 보기</a>
    </section>
  );
}

// Small public building blocks (no client state). V1 data product: bars, grade, KR badge, source count, verified_at.
// No animation, no images, no score (CLAUDE.md rule 13). The bar has a fixed width: inside an auto-width flex row a
// w-full bar collapsed to 0 px (found 2026-10-04 on the report page).
import { GRADE_LABEL } from '@/lib/public/labels';
import type { ConsensusRow } from '@/lib/public/data';

const MIN = 3; // MIN_REVIEWS_FOR_DISPLAY

export function Bar({ row, label }: { row: Pick<ConsensusRow, 'review_count' | 'pos' | 'neu' | 'neg' | 'insufficient'> | null; label: string }) {
  if (!row || row.review_count === 0) return <span className="text-xs text-neutral-500" data-bar="none">해당 리뷰 없음</span>;
  if (row.insufficient || row.review_count < MIN) return <span className="text-xs text-neutral-500" data-bar="insufficient">데이터 부족 ({row.review_count}편)</span>;
  const pct = (n: number) => `${(n / row.review_count) * 100}%`;
  return (
    <div className="flex items-center gap-2" data-bar="shown">
      <div role="img" aria-label={`${label}: 긍정 ${row.pos}, 중립 ${row.neu}, 부정 ${row.neg} (리뷰 ${row.review_count}편)`} className="flex h-3 w-36 shrink-0 overflow-hidden rounded-sm bg-neutral-100 sm:w-56">
        <span style={{ width: pct(row.pos) }} className="bg-emerald-600" />
        <span style={{ width: pct(row.neu) }} className="bg-neutral-400" />
        <span style={{ width: pct(row.neg) }} className="bg-orange-600" />
      </div>
      <span className="whitespace-nowrap text-xs tabular-nums text-neutral-700">+{row.pos} · {row.neu} · −{row.neg}</span>
    </div>
  );
}

export function Grade({ row }: { row: Pick<ConsensusRow, 'grade' | 'disagreement_index' | 'insufficient'> | null }) {
  if (!row || !row.grade || row.insufficient) return null;
  return <span className="text-xs" data-grade={row.grade}>{GRADE_LABEL[row.grade]} <span className="tabular-nums text-neutral-500">{row.disagreement_index?.toFixed(2)}</span></span>;
}

export function KrBadge({ badge }: { badge: string | null }) {
  if (!badge) return null;
  const tone = badge === '전체 적용' ? 'border-emerald-700 text-emerald-800' : badge === '일부 적용' ? 'border-amber-600 text-amber-800' : 'border-neutral-400 text-neutral-600';
  return <span className={`rounded border px-1.5 py-0.5 text-[11px] ${tone}`} data-kr-badge={badge}>{badge}</span>;
}

export function Legend() {
  return (
    <p className="flex flex-wrap gap-3 text-xs text-neutral-600">
      <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-emerald-600" />긍정</span>
      <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-neutral-400" />중립</span>
      <span><span className="mr-1 inline-block size-2.5 rounded-sm bg-orange-600" />부정</span>
      <span>막대는 리뷰 수(절대값)입니다. 리뷰 1편 × 항목 1개 = 1표.</span>
    </p>
  );
}

export function Disclosure({ sources }: { sources: number }) {
  return (
    <footer className="mt-10 border-t pt-4 text-xs text-neutral-600">
      <p>{sources}개 출처를 AI가 구조화하고 운영자가 검수했습니다. 이 값은 객관적 성능 점수가 아니라 출처 의견을 정규화한 편집 지표입니다.</p>
      <p className="mt-1">차량 사이의 우열은 매기지 않습니다. 원문은 각 출처 링크에서 확인하세요.</p>
      <p className="mt-1"><a className="underline" href="/privacy">개인정보·쿠키 안내</a></p>
    </footer>
  );
}

export function Breadcrumbs({ items }: { items: { name: string; url: string }[] }) {
  const json = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })) };
  return (
    <>
      <nav aria-label="경로" className="text-xs text-neutral-500">
        {items.map((it, i) => <span key={it.url}>{i ? ' / ' : ''}{i < items.length - 1 ? <a href={new URL(it.url).pathname} className="underline">{it.name}</a> : it.name}</span>)}
      </nav>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, '\\u003c') }} />
    </>
  );
}

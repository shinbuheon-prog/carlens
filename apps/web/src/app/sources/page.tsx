// /sources — "참고한 출처" (00 D-117 PUBLIC_SOURCE_LIST). Reads v_public_sources only. The page exists only while at least
// one content is PUBLISHED (otherwise 404) and is not in the sitemap. No ads, scores or ranks; no form that collects data
// (the filter is a plain GET). Removal and correction requests go to the operating e-mail shown on the page (D-117).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BrowseFrame } from '@/components/browse/chrome';
import { SourcesFilter, SourcesList } from '@/components/browse/sources-list';
import { anonClient } from '@/lib/public/data';
import { pageMetadata } from '@/lib/public/route-meta';
import { SOURCES_CONTACT_EMAIL, filterOptions, filterSources, hasPublishedContent, publicSources } from '@/lib/public/sources';

export const dynamic = 'force-dynamic'; // the page appears and disappears with published contents and rights changes
export const metadata: Metadata = pageMetadata('참고한 출처', 'carlens가 리뷰를 모을 때 참고한 매체와 글의 목록입니다. 원문 링크로 이동할 수 있습니다.', '/sources', false);

const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const db = anonClient();
  if (!(await hasPublishedContent(db))) notFound();
  const sp = await searchParams;
  const all = await publicSources(db);
  const options = filterOptions(all);
  const car = one(sp.car);
  const country = one(sp.country)?.toUpperCase() ?? null;
  // an unknown filter value shows nothing rather than silently widening
  const rows = filterSources(all, { car, country });
  return (
    <BrowseFrame current="sources">
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8" data-sources-page>
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">참고한 출처</h1>
          <p className="text-sm text-[var(--cl-ink-2)]">carlens가 리뷰를 모을 때 참고한 매체와 글입니다. 글 전문은 싣지 않고, 출처 표시와 원문 링크로만 안내합니다. 사람이 인용 방식을 확인하고 링크가 열리는 것을 점검한 글만 보여 줍니다.</p>
          <p className="text-sm text-[var(--cl-ink-2)]" data-sources-request>
            수정이나 삭제를 원하는 매체·저작자는 <a href={`mailto:${SOURCES_CONTACT_EMAIL}`} className="underline">{SOURCES_CONTACT_EMAIL}</a> 로 알려 주세요. 사람이 확인해 목록에서 내립니다. 이 화면에는 입력란이 없고 연락처를 받지 않습니다.
          </p>
        </header>
        {all.length ? <SourcesFilter options={options} current={{ car, country }} /> : null}
        {all.length === 0 ? <p className="text-sm text-[var(--cl-muted)]" data-sources-empty>아직 공개할 출처가 없습니다.</p>
          : rows.length === 0 ? <p className="text-sm text-[var(--cl-muted)]" data-sources-empty>선택한 조건에 맞는 출처가 없습니다.</p>
          : <><p className="cl-num text-sm text-[var(--cl-muted)]" data-sources-count>{rows.length}건</p><SourcesList rows={rows} /></>}
      </main>
    </BrowseFrame>
  );
}

// /discover — "오늘은 어떤 차를 구경할까요?" (Phase 2, 04 §1). Listed generations only (D-88), ISR.
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';
import { DiscoverGrid } from '@/components/browse/discover-grid';
import { anonClient } from '@/lib/public/data';
import { discoverCards } from '@/lib/public/browse';
import { DiscoverProof } from '@/components/browse/discover-proof';
import { pageMetadata } from '@/lib/public/route-meta';
import { THEMES } from '@/lib/public/themes';

export const revalidate = 3600;

const base = pageMetadata('구경하기', '수입차를 브랜드·차체·가격대로 둘러보고, 공식 가격과 해외·국내 리뷰 분석을 한곳에서 확인하세요.', '/discover', false);
export const metadata: Metadata = { ...base, openGraph: { ...base.openGraph, images: [{ url: '/discover/share-card.png', width: 1200, height: 630, alt: 'carlens 구경하기' }] } };

export default async function DiscoverPage() {
  const db = anonClient();
  const [cards, photos] = await Promise.all([discoverCards(db), db.from('v_vehicle_images').select('image_id', { count: 'exact', head: true })]);
  const proof = { cars: cards.length, pricedTrims: cards.reduce((a, c) => a + (c.priced_trim_count ?? 0), 0), photos: photos.count ?? 0, reviewCars: cards.filter((c) => c.has_review_intelligence).length };
  return (
    <BrowseFrame current="discover">
      <main>
        <div className="mx-auto max-w-6xl px-4 pt-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">오늘은 어떤 차를 구경할까요?</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--cl-ink-2)]">제조사 공식 가격표를 대조한 국내 가격, 출처를 밝힌 사진, 그리고 리뷰 분석이 있는 차종은 해외·국내 리뷰가 어디서 합의하고 갈리는지까지 볼 수 있습니다.</p>
          {cards.length ? <DiscoverProof p={proof} /> : null}
          {cards.length ? (
            <nav aria-label="바로 가기" className="mt-4 flex flex-wrap items-center gap-2 text-sm" data-discover-shortcuts>
              <a href="/cars" className="cl-chip">브랜드별로 보기</a>
              {THEMES.filter((t) => cards.filter(t.test).length >= t.min).slice(0, 6).map((t) => <a key={t.slug} href={`/discover/${t.slug}`} className="cl-chip">{t.title}</a>)}
            </nav>
          ) : null}
        </div>
        <DiscoverGrid cards={cards} />
      </main>
    </BrowseFrame>
  );
}

// /cars — brand index: every brand with listed cars, its car count and official price span, and the condition pages
// (themes). Entry point from the header ("브랜드"). Brands in 가나다 order; no ranking. Listed data only (D-88).
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';
import { anonClient } from '@/lib/public/data';
import { discoverCards, priceRange } from '@/lib/public/browse';
import { pageMetadata } from '@/lib/public/route-meta';
import { breadcrumbLd, ldJson } from '@/lib/public/json-ld';
import { THEMES } from '@/lib/public/themes';

export const revalidate = 3600;
export const metadata: Metadata = pageMetadata('브랜드별 수입차', '국내에서 판매 중인 수입차를 브랜드별로 둘러보세요. 공식 가격 범위와 차종 수를 함께 보여 줍니다.', '/cars', false);

export default async function BrandsIndex() {
  const cards = await discoverCards(anonClient()).catch(() => []);
  const brands = [...new Map(cards.map((c) => [c.brand_slug, c.brand_name_ko ?? c.brand_name])).entries()]
    .map(([slug, name]) => {
      const mine = cards.filter((c) => c.brand_slug === slug);
      const lo = Math.min(...mine.map((c) => c.start_price ?? Infinity)), hi = Math.max(...mine.map((c) => c.top_price ?? c.start_price ?? -Infinity));
      return { slug, name, count: mine.length, range: Number.isFinite(lo) && Number.isFinite(hi) ? priceRange(lo, hi) : null, review: mine.filter((c) => c.has_review_intelligence).length };
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const themes = THEMES.map((t) => ({ t, n: cards.filter(t.test).length })).filter((x) => x.n >= x.t.min);
  return (
    <BrowseFrame current="brands">
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-8" data-brands-index>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: '구경하기', path: '/discover' }, { name: '브랜드', path: '/cars' }])) }} />
        <header>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">브랜드별로 보기</h1>
          <p className="mt-2 text-sm text-[var(--cl-ink-2)]">국내에서 판매 중인 차종을 브랜드마다 모았습니다. 가격은 제조사·공식 수입사 가격표 기준이며 브랜드 이름순입니다.</p>
        </header>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((b) => (
            <li key={b.slug}>
              <a href={`/cars/${b.slug}`} className="cl-card cl-lift flex h-full flex-col gap-1 p-4" data-brand-card={b.slug}>
                <span className="text-lg font-semibold">{b.name}</span>
                <span className="cl-num text-sm text-[var(--cl-ink-2)]">공개 차종 {b.count}개{b.review ? ` · 리뷰 분석 ${b.review}개` : ''}</span>
                <span className="cl-num text-sm font-semibold">{b.range ?? '가격 확인 전'}</span>
              </a>
            </li>
          ))}
        </ul>
        {themes.length ? (
          <section aria-labelledby="themes-h" className="flex flex-col gap-2">
            <h2 id="themes-h" className="text-lg font-semibold">조건으로 보기</h2>
            <div className="flex flex-wrap gap-2">{themes.map(({ t, n }) => <a key={t.slug} href={`/discover/${t.slug}`} className="cl-chip">{t.title} <span className="cl-num text-xs opacity-70">{n}</span></a>)}</div>
          </section>
        ) : null}
      </main>
    </BrowseFrame>
  );
}

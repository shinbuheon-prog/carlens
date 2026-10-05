// /cars/{brand} — brand page (browse surface, docs/strategy/monetization_reverse.md P0-1): the brand's listed
// generations, an official KR price map (each model's range on one scale, ordered by starting price — a neutral sort,
// not a ranking), the brand's own test-drive page (D-92) and the cards. Listed data only (D-88); 404 when none.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BrowseFrame } from '@/components/browse/chrome';
import { CarCard } from '@/components/browse/car-card';
import { TestDriveLink } from '@/components/browse/test-drive-link';
import { anonClient } from '@/lib/public/data';
import { brandCards, brandTestDriveUrl, priceRange, VAT_NOT_STATED_KO, wonShort } from '@/lib/public/browse';
import { pageMetadata } from '@/lib/public/route-meta';
import { breadcrumbLd, ldJson } from '@/lib/public/json-ld';
import { AdSlot } from '@/components/browse/ad-slot';
import { adSlots } from '@/lib/public/ads';

export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type P = { params: Promise<{ brand: string }> };

async function load(brand: string) {
  if (!/^[a-z0-9-]{1,64}$/.test(brand)) return null;
  const db = anonClient();
  const [cards, testDrive, ads] = await Promise.all([brandCards(db, brand), brandTestDriveUrl(db, brand), adSlots(db, 'brand_footer', brand)]);
  if (!cards.length) return null;
  return { cards, testDrive, ads, name: cards[0]!.brand_name_ko ?? cards[0]!.brand_name };
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { brand } = await params;
  const d = await load(brand);
  if (!d) return { title: 'carlens', robots: { index: false } };
  const m = pageMetadata(`${d.name} 국내 판매 차종·공식 가격`, `${d.name} 국내 판매 차종 ${d.cards.length}개의 공식 가격 범위와 사진, 제원을 한곳에서 둘러보세요.`, `/cars/${brand}`, false);
  return { ...m, openGraph: { ...m.openGraph, images: [{ url: '/discover/share-card.png', width: 1200, height: 630, alt: `${d.name} 차종 둘러보기` }] } };
}

export default async function BrandPage({ params }: P) {
  const { brand } = await params;
  const d = await load(brand);
  if (!d) notFound();
  const { cards, testDrive, ads, name } = d;
  const priced = cards.filter((c) => c.start_price != null).sort((a, b) => a.start_price! - b.start_price! || a.model_slug.localeCompare(b.model_slug));
  const lo = Math.min(...priced.map((c) => c.start_price!)), hi = Math.max(...priced.map((c) => c.top_price ?? c.start_price!));
  const x = (p: number) => (hi === lo ? 0 : ((p - lo) / (hi - lo)) * 100);
  const trims = cards.reduce((n, c) => n + (c.priced_trim_count ?? 0), 0);
  const withReview = cards.filter((c) => c.has_review_intelligence).length;
  const vatNote = cards.some((c) => c.prices_vat_not_stated);
  const facts: [string, string][] = [['공개 차종', `${cards.length}개`], ['국내 트림', trims ? `${trims}개` : '—'], ['공식 가격 범위', priced.length ? priceRange(lo, hi)! : '확인 전'], ['리뷰 분석', withReview ? `${withReview}개 차종` : '준비 중']];
  return (
    <BrowseFrame current="brands">
      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6" data-brand-page={brand}>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: '구경하기', path: '/discover' }, { name, path: `/cars/${brand}` }])) }} />
        <nav aria-label="경로" className="text-xs text-[var(--cl-muted)]"><a href="/discover" className="underline">구경하기</a> › <a href="/cars" className="underline">브랜드</a> › {name}</nav>
        <header className="flex flex-col gap-3">
          <h1 className="text-3xl font-bold tracking-tight">{name}</h1>
          <p className="text-[var(--cl-ink-2)]">국내에서 판매 중인 {name} 차종을 공식 가격표 기준으로 모았습니다. 차종을 열면 트림별 가격·제원·사진을 볼 수 있습니다.</p>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[var(--cl-line)] bg-[var(--cl-line)] sm:grid-cols-4" data-brand-facts>
            {facts.map(([k, v]) => <div key={k} className="flex flex-col gap-0.5 bg-white p-3"><dt className="text-xs text-[var(--cl-muted)]">{k}</dt><dd className="cl-num text-base font-semibold">{v}</dd></div>)}
          </dl>
          {vatNote ? <p className="text-xs text-[var(--cl-muted)]">일부 차종은 공식 페이지에 표시된 소비자 가격이며 {VAT_NOT_STATED_KO}.</p> : null}
          {testDrive ? <div><TestDriveLink href={testDrive} brand={brand} generation="" /></div> : null}
        </header>

        {priced.length > 1 ? (
          <section aria-labelledby="map-h" className="flex flex-col gap-3" data-price-map>
            <div>
              <h2 id="map-h" className="text-lg font-semibold">공식 가격 지도</h2>
              <p className="text-xs text-[var(--cl-muted)]">차종마다 국내 트림의 시작~최고 가격을 같은 눈금에 놓았습니다. 시작 가격 순이며, 순위가 아닙니다.</p>
            </div>
            <ul className="flex flex-col gap-1.5 rounded-xl border border-[var(--cl-line)] bg-white p-3 sm:p-4">
              {priced.map((c) => {
                const a = x(c.start_price!), b = x(c.top_price ?? c.start_price!);
                return (
                  <li key={c.generation_id} className="grid grid-cols-[7.5rem_1fr] items-center gap-3 sm:grid-cols-[11rem_1fr_11.5rem]" data-price-map-row={c.generation_slug}>
                    <a href={`/cars/${c.brand_slug}/${c.model_slug}`} className="truncate text-sm underline-offset-2 hover:underline">{c.model_name_ko ?? c.model_name}{c.generation_code !== '현행' ? <span className="text-[var(--cl-muted)]"> {c.generation_code}</span> : null}</a>
                    <div className="relative h-3 rounded-full bg-[var(--cl-bg)]" role="img" aria-label={`${c.model_name_ko ?? c.model_name} ${priceRange(c.start_price, c.top_price)}`}>
                      <span className="absolute inset-y-0 rounded-full bg-[var(--cl-ink-2)]" style={{ left: `${a}%`, width: `max(${b - a}%, 0.75rem)` }} />
                    </div>
                    <span className="cl-num col-span-2 -mt-1 whitespace-nowrap text-xs text-[var(--cl-ink-2)] sm:col-span-1 sm:mt-0 sm:text-right">{priceRange(c.start_price, c.top_price)}</span>
                  </li>
                );
              })}
              <li className="cl-num mt-1 flex justify-between text-[11px] text-[var(--cl-muted)] sm:ml-[12rem] sm:mr-[12.5rem]"><span>{wonShort(lo)}원</span><span>{wonShort(hi)}원</span></li>
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="models-h" className="flex flex-col gap-3">
          <h2 id="models-h" className="text-lg font-semibold">차종 <span className="cl-num text-sm font-normal text-[var(--cl-muted)]">{cards.length}</span></h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">{cards.map((c, i) => <CarCard key={c.generation_id} c={c} surface="BRAND" eager={i < 3} />)}</div>
        </section>
        <AdSlot slots={ads} scope="brand_footer" />
      </main>
    </BrowseFrame>
  );
}

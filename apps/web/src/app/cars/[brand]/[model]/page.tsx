// /cars/{brand}/{model} — Vehicle Hub (public, ISR).
//   listed generation (D-88)       -> browse header (photos, KR price ladder, next car, ♡) on top
//   PUBLISHED VEHICLE_HUB content  -> review-intelligence section (V1 HubBody, data styling, CLAUDE.md rule 13)
//   neither                        -> 404
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HubBody, hubName } from '@/components/public/pages';
import { BrowseFrame } from '@/components/browse/chrome';
import { HubHeader } from '@/components/browse/hub-header';
import { HubView } from '@/components/browse/hub-view';
import { anonClient, hubByModel, publishedContent, PUBLIC_VIEWS } from '@/lib/public/data';
import { browseHubByModel, failedSourceUrls, imageSrc, imagesFor, nextCars, priceHistory } from '@/lib/public/browse';
import { PriceHistory } from '@/components/browse/price-history';
import { pageMetadata } from '@/lib/public/route-meta';
import { breadcrumbLd, ldJson } from '@/lib/public/json-ld';
import { AdSlot } from '@/components/browse/ad-slot';
import { adSlots } from '@/lib/public/ads';
import { hubVideos } from '@/lib/public/videos';
import { HubVideos } from '@/components/browse/hub-videos';
import { AnalysisSources } from '@/components/public/analysis-sources';
import { analysisSources } from '@/lib/public/sources';

export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type P = { params: Promise<{ brand: string; model: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { brand, model } = await params;
  const db = anonClient();
  const [c, hub, browse] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}`), hubByModel(db, PUBLIC_VIEWS, brand, model), browseHubByModel(db, brand, model)]);
  if (c && hub) {
    const m = pageMetadata(hubName(hub), `${hubName(hub)} 한국 트림·공식 가격과 해외·국내 시승 리뷰의 항목별 합의를 출처와 함께 정리했습니다.`, c.canonical_path, false);
    // S14: the deterministic consensus card is the share image
    return { ...m, openGraph: { ...m.openGraph, images: [{ url: `${c.canonical_path}/consensus-card.png`, width: 1200, alt: `${hubName(hub)} 리뷰 합의 카드` }] } };
  }
  if (browse) {
    const name = `${browse.brand_name_ko ?? browse.brand_name} ${browse.model_name_ko ?? browse.model_name} (${browse.generation_code})`;
    const m = pageMetadata(name, `${name} 국내 트림별 공식 가격과 사진, 함께 볼 만한 차.`, `/cars/${brand}/${model}`, false);
    return { ...m, openGraph: { ...m.openGraph, images: [{ url: `/cars/${brand}/${model}/share-card.png`, width: 1200, height: 630, alt: `${name} 공식 가격 요약` }] } };
  }
  return { title: 'carlens', robots: { index: false } };
}

export default async function HubPage({ params }: P) {
  const { brand, model } = await params;
  const db = anonClient();
  const [content, hub, browse] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}`), hubByModel(db, PUBLIC_VIEWS, brand, model), browseHubByModel(db, brand, model)]);
  const published = !!(content && content.page_type === 'VEHICLE_HUB' && hub);
  // G1-5b: sources behind the published analysis, right under it and before the ad slot (D-98)
  const used = published ? <AnalysisSources rows={await analysisSources(db, hub!.generation_slug)} slug={hub!.generation_slug} /> : null;
  const review = published ? <><HubBody db={db} v={PUBLIC_VIEWS} content={content!} hub={hub!} embedded={!!browse} />{used}</> : null;
  // D-98: the hub_footer slot sits after everything else, outside the review-intelligence section
  if (!browse) {
    if (!review) notFound();
    const ads = await adSlots(db, 'hub_footer', brand);
    return <main className="mx-auto flex max-w-5xl flex-col gap-10 p-4 sm:p-6">{review}<AdSlot slots={ads} scope="hub_footer" /></main>;
  }
  const [images, next, ads, failed, videos, history] = await Promise.all([imagesFor(db, browse.generation_slug), nextCars(db, browse.generation_slug), adSlots(db, 'hub_footer', brand), failedSourceUrls(db), hubVideos(db, browse.generation_slug), priceHistory(db, browse.generation_slug)]);
  return (
    <BrowseFrame current="hub">
      <main className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(breadcrumbLd([{ name: '구경하기', path: '/discover' }, { name: `${browse.brand_name_ko ?? browse.brand_name} ${browse.model_name_ko ?? browse.model_name}`, path: `/cars/${brand}/${model}` }])) }} />
        <HubView slug={browse.generation_slug} />
        <HubHeader hub={browse} images={images} srcs={images.map((i) => imageSrc(i))} next={next} failed={failed} />
        <PriceHistory periods={history} />
        <HubVideos videos={videos} />
        {review ? <div className="rounded-2xl border border-[var(--cl-line)] bg-white p-4 sm:p-6">{review}<p className="mt-4 text-xs text-[var(--cl-muted)]">공유용 <a className="underline" href={`/cars/${brand}/${model}/consensus-card.png`} data-consensus-card-link>리뷰 합의 카드 이미지</a> (승인된 데이터로 자동 생성)</p></div> : null}
        <AdSlot slots={ads} scope="hub_footer" />
      </main>
    </BrowseFrame>
  );
}

// /partners/dealers — official dealer channels (00 D-101 DEALER_TAB_IS_AD): every card is an ad and says so, with the
// contract period; ordered by brand (가나다) then contract start, never by spend. No form, no contact collection, no
// quote brokering. Not linked from hubs, compare or report (D-98).
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';
import { AdSlot } from '@/components/browse/ad-slot';
import { anonClient } from '@/lib/public/data';
import { adSlots, dealerChannels, DEALER_NOTICE } from '@/lib/public/ads';
import { pageMetadata } from '@/lib/public/route-meta';
import { OutboundLink } from './outbound-link';

export const revalidate = 3600;
export const metadata: Metadata = pageMetadata('공식 딜러 채널 (광고)', '수입차 브랜드 공식 딜러의 채널을 브랜드별로 모았습니다. 모든 항목은 광고입니다.', '/partners/dealers', false);

const ymd = (d: string) => d.replaceAll('-', '.');

export default async function DealersPage() {
  const db = anonClient();
  const [channels, ads] = await Promise.all([dealerChannels(db), adSlots(db, 'partners')]);
  const brands = [...new Map(channels.map((c) => [c.brand_slug, c.brand_name_ko ?? c.brand_name])).entries()];
  return (
    <BrowseFrame current="partners">
      <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-10" data-dealers>
        <header className="flex flex-col gap-2">
          <a href="/partners" className="text-xs underline">← 제휴·광고 문의</a>
          <p className="sticky top-14 z-10 -mx-4 border-y border-[var(--cl-line)] bg-[var(--cl-bg)]/95 px-4 py-2 text-sm font-medium backdrop-blur" data-dealers-notice>{DEALER_NOTICE}</p>
          <h1 className="text-3xl font-bold tracking-tight">공식 딜러 채널</h1>
          <p className="text-[var(--cl-ink-2)]">브랜드 공식 딜러가 운영하는 채널입니다. <b>이 페이지의 모든 항목은 광고</b>이며, 순서는 브랜드 이름순과 계약 시작일순입니다. 견적·상담은 각 채널에서 직접 하며 carlens는 연락처를 받지 않습니다.</p>
        </header>
        {brands.length ? brands.map(([slug, name]) => (
          <section key={slug} aria-labelledby={`dealer-${slug}`} className="flex flex-col gap-3" data-dealer-brand={slug}>
            <h2 id={`dealer-${slug}`} className="text-lg font-semibold">{name}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {channels.filter((c) => c.brand_slug === slug).map((c) => (
                <li key={c.channel_id} className="flex flex-col gap-2 rounded-xl border border-[var(--cl-line)] bg-white p-4" data-dealer-card={c.channel_id}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{c.dealer_name}</span>
                    <span className="rounded bg-[var(--cl-ink)] px-1.5 py-0.5 text-[11px] font-medium text-white" data-ad-label>{c.disclosure_label}</span>
                  </div>
                  <p className="cl-num text-xs text-[var(--cl-muted)]">광고 기간 {ymd(c.contract_start)} ~ {ymd(c.contract_end)}</p>
                  <OutboundLink href={c.channel_url} channel={c.channel_id} brand={slug} />
                </li>
              ))}
            </ul>
          </section>
        )) : <p className="rounded-xl border border-dashed border-[var(--cl-line)] p-8 text-center text-[var(--cl-muted)]" data-dealers-empty>등록된 딜러 채널이 없습니다.</p>}
        <AdSlot slots={ads} scope="partners" />
      </main>
    </BrowseFrame>
  );
}

'use client';
// Discover card (benchmark spec: photo 16:9 · brand · model+code · KR price range · meta · data line). No score, no rank.
import { useState } from 'react';
import type { DiscoverCard } from '@carlens/schemas';
import { BODY_KO, imageSrc, imageSrcSet, licenseLabel, priceRange, VAT_NOT_STATED_KO } from '@/lib/public/browse';
import { track } from '@/lib/events/track';
import { SaveButton } from './garage';
import { BodySilhouette } from './body-silhouette';

export function CarPhoto({ src: given, srcSet, sizes, alt, credit, ratio = 'aspect-[16/9]', eager = false, body, thumb = false }: { src: string | null; srcSet?: string; sizes?: string; alt: string; credit?: string | null; ratio?: string; eager?: boolean; body?: string | null; thumb?: boolean }) {
  // a photo that fails to load (Commons rate limit, moved file) falls back to the illustration, never to alt text
  const [failed, setFailed] = useState(false);
  const src = failed ? null : given;
  return (
    <div className={`relative ${ratio} w-full bg-[var(--cl-photo-bg)]`}>
      {src
        ? <img src={src} srcSet={srcSet} sizes={srcSet ? sizes : undefined} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={() => setFailed(true)} />
        : (
          <div className={`absolute inset-0 flex flex-col items-center justify-center gap-1 text-center ${thumb ? 'px-2 sm:px-6' : 'px-6'}`} aria-hidden="true">
            {body ? <BodySilhouette body={body} className={thumb ? 'w-full max-w-[260px] sm:w-[62%]' : 'w-[62%] max-w-[260px]'} /> : null}
            <span className={`${body ? 'text-base' : 'text-2xl'} font-bold tracking-tight text-[var(--cl-ink-2)] ${thumb && body ? 'hidden sm:inline' : ''}`}>{alt}</span>
            <span className={`text-[11px] text-[var(--cl-muted)] ${thumb ? 'hidden sm:inline' : ''}`}>출처가 확인된 사진 준비 중{body ? ' · 차체 일러스트' : ''}</span>
          </div>
        )}
      {src && credit ? <span className={`absolute bottom-1.5 left-2 max-w-[85%] truncate rounded bg-black/45 px-1.5 py-0.5 text-white ${thumb ? 'text-[9px] sm:text-[10px]' : 'text-[10px]'}`}>{credit}</span> : null}
    </div>
  );
}

// `list`: below 640px the card is a row (thumbnail left, facts right) so the full grid stays scannable on a phone
export function CarCard({ c, surface = 'DISCOVER', compact = false, eager = false, row, list = false }: { c: DiscoverCard; surface?: string; compact?: boolean; eager?: boolean; row?: string; list?: boolean }) {
  const name = `${c.brand_name_ko ?? c.brand_name} ${c.model_name_ko ?? c.model_name}`;
  const href = `/cars/${c.brand_slug}/${c.model_slug}`;
  const lic = c.image_license ? licenseLabel(c.image_license) : null;
  const credit = c.image_author ? `${c.image_author} · ${lic}` : lic;
  const range = priceRange(c.start_price, c.top_price);
  return (
    <article className="cl-card cl-lift relative" data-card={row ? undefined : c.generation_slug} data-row-card={row ? `${row}:${c.generation_slug}` : undefined}>
      <a href={href} className={`${list ? 'flex items-stretch sm:block' : 'block'} focus:outline-none`} onClick={() => track('VEHICLE_OPEN', { payload: { generation: c.generation_slug, surface, ...(row ? { row } : {}) } })}>
        <div className={list ? 'w-[40%] shrink-0 self-center sm:w-full' : ''}>
          <CarPhoto src={imageSrc(c, 800)} srcSet={imageSrcSet(c)} sizes={list ? '(min-width: 1024px) 380px, (min-width: 640px) 50vw, 40vw' : '(min-width: 1024px) 380px, (min-width: 640px) 50vw, 100vw'} alt={name} credit={credit} eager={eager} body={c.body_type} thumb={list} ratio={list ? 'aspect-[4/3] sm:aspect-[16/9]' : undefined} />
        </div>
        <div className={compact ? 'p-3' : list ? 'min-w-0 flex-1 py-3 pl-3 pr-12 sm:p-4' : 'p-4'}>
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--cl-muted)]">{c.brand_name_ko ?? c.brand_name}</p>
          <h3 className={`${compact ? 'text-base' : 'text-[17px]'} mt-0.5 font-semibold leading-snug`}>{c.model_name_ko ?? c.model_name}{c.generation_code !== '현행' ? <span className="font-normal text-[var(--cl-muted)]"> ({c.generation_code})</span> : null}</h3>
          <p className="cl-num mt-2 text-[15px] font-bold">{range ?? <span className="font-normal text-[var(--cl-muted)]">가격 확인 전</span>}{range && c.prices_vat_not_stated ? <span className="ml-1.5 inline-block whitespace-nowrap text-xs font-normal text-[var(--cl-muted)]">{VAT_NOT_STATED_KO}</span> : null}</p>
          {!compact ? (
            <>
              <p className="mt-1 text-[13px] text-[var(--cl-muted)]">{[c.body_type ? BODY_KO[c.body_type] ?? c.body_type : null, c.priced_trim_count ? `국내 트림 ${c.priced_trim_count}` : null].filter(Boolean).join(' · ')}</p>
              <p className={`mt-3 text-xs text-[var(--cl-ink-2)] ${list ? 'hidden sm:block' : ''}`}>
                {c.has_review_intelligence ? <span className="rounded bg-[var(--cl-ink)] px-1.5 py-0.5 text-white">리뷰 분석 있음</span> : <span className="rounded border border-[var(--cl-line)] px-1.5 py-0.5">리뷰 분석 준비 중</span>}
                {c.prices_verified_at ? <span className="ml-2 text-[var(--cl-muted)]">가격 확인 {new Date(c.prices_verified_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit' })}</span> : null}
              </p>
            </>
          ) : null}
        </div>
      </a>
      <div className="absolute right-2 top-2"><SaveButton slug={c.generation_slug} name={name} surface={surface} /></div>
    </article>
  );
}

'use client';
// Hub photo gallery (D-83): human_checked photos only, author · license · source on every photo, no autoplay,
// instant swap (no transition), "n / N" counter and a skip link for keyboard users.
import { useState } from 'react';
import { licenseLabel, type VehicleImage } from '@/lib/public/browse';
import { CarPhoto } from './car-card';
import { SourceCheckBadge } from './source-check-badge';

export function Gallery({ images, name, srcs, body, failed = [] }: { images: VehicleImage[]; name: string; srcs: (string | null)[]; body?: string | null; failed?: readonly string[] }) {
  const [i, setI] = useState(0);
  if (!images.length) return <div className="cl-card"><CarPhoto src={null} alt={name} body={body} /><p className="p-3 text-xs text-[var(--cl-muted)]">출처·라이선스가 확인된 사진을 준비하고 있습니다.</p></div>;
  const img = images[i]!;
  return (
    <div className="cl-card" data-gallery>
      <a href="#after-gallery" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:p-2">사진 {images.length}장 건너뛰기</a>
      <CarPhoto src={srcs[i] ?? null} alt={img.alt_ko ?? `${name} 사진 ${i + 1}`} />
      <div className="flex items-start justify-between gap-3 p-3 text-xs text-[var(--cl-ink-2)]">
        <p data-photo-credit>
          사진: {img.author ?? '작성자 미표기'} · <a className="underline" href={img.license_url ?? img.source_page_url} target="_blank" rel="noopener noreferrer">{licenseLabel(img.license)}</a> · <a className="underline" href={img.source_page_url} target="_blank" rel="noopener noreferrer">출처</a><SourceCheckBadge urls={[img.source_page_url, img.license_url]} failed={failed} />
          {img.changes ? <span className="text-[var(--cl-muted)]"> · {img.changes}</span> : null}
        </p>
        <p className="cl-num shrink-0 text-[var(--cl-muted)]" aria-live="polite">{i + 1} / {images.length}</p>
      </div>
      {images.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto px-3 pb-3" role="group" aria-label="사진 선택">
          {images.map((im, k) => (
            <button key={im.image_id} type="button" aria-label={`사진 ${k + 1}`} aria-current={k === i} onClick={() => setI(k)}
              className={`h-14 w-24 shrink-0 overflow-hidden rounded-md border-2 ${k === i ? 'border-[var(--cl-ink)]' : 'border-transparent'}`}>
              {srcs[k] ? <img src={srcs[k]!} alt="" loading="lazy" className="h-full w-full object-cover" /> : null}
            </button>
          ))}
        </div>
      ) : null}
      <span id="after-gallery" />
    </div>
  );
}

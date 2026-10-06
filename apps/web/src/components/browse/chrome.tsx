// Shared frame for the browse surfaces: header (구경하기 · Garage ♡ n) and footer with the data-use notice.
import type { ReactNode } from 'react';
import { GarageCount } from './garage';
import { anonClient } from '@/lib/public/data';
import { hasPublishedContent } from '@/lib/public/sources';

// the header link needs room, so a phone gets the footer link only. /sources exists only while a content is published (D-117), so the links appear only then; a failed check hides them
async function sourcesOpen(): Promise<boolean> {
  try { return await hasPublishedContent(anonClient()); } catch { return false; }
}

export async function BrowseFrame({ children, current }: { children: ReactNode; current?: 'discover' | 'garage' | 'hub' | 'brands' | 'partners' | 'sources' }) {
  const showSources = await sourcesOpen();
  return (
    <div className="cl-browse">
      <header className="sticky top-0 z-20 border-b border-[var(--cl-line)] bg-[var(--cl-bg)]/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:gap-6">
          <a href="/discover" className="inline-flex h-11 items-center text-lg font-bold tracking-tight">carlens</a>
          <nav aria-label="주 메뉴" className="flex items-center gap-3 text-sm">
            <a href="/discover" aria-current={current === 'discover' ? 'page' : undefined} className={`inline-flex h-11 items-center px-1 ${current === 'discover' ? 'font-semibold' : 'text-[var(--cl-ink-2)]'}`}>구경하기</a>
            <a href="/cars" aria-current={current === 'brands' ? 'page' : undefined} className={`inline-flex h-11 items-center px-1 ${current === 'brands' ? 'font-semibold' : 'text-[var(--cl-ink-2)]'}`} data-nav-brands>브랜드</a>
            <a href="/garage" aria-current={current === 'garage' ? 'page' : undefined} className={`inline-flex h-11 items-center gap-1.5 px-1 ${current === 'garage' ? 'font-semibold' : 'text-[var(--cl-ink-2)]'}`}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.9 0 6 3.9 4.5 7.3C19.5 16.4 12 21 12 21z" /></svg>
              Garage <GarageCount />
            </a>
            {showSources ? <a href="/sources" aria-current={current === 'sources' ? 'page' : undefined} className={`hidden h-11 items-center px-1 sm:inline-flex ${current === 'sources' ? 'font-semibold' : 'text-[var(--cl-ink-2)]'}`} data-nav-sources>출처</a> : null}
          </nav>
          <a href="/partners" aria-current={current === 'partners' ? 'page' : undefined} className={`ml-auto inline-flex h-9 shrink-0 items-center rounded-full border border-[var(--cl-line)] px-3 text-xs sm:text-sm ${current === 'partners' ? 'bg-[var(--cl-ink)] text-white' : 'bg-white'}`} data-nav-partners>제휴·광고 문의</a>
        </div>
      </header>
      {children}
      <footer className="mx-auto max-w-6xl px-4 py-10 text-xs leading-relaxed text-[var(--cl-muted)]">
        <p>가격은 제조사 공식 가격표를 사람이 대조해 옮긴 값이며, 실제 구매가는 옵션·프로모션에 따라 다릅니다. 사진은 출처·라이선스를 표기한 공개 라이선스 또는 제조사 보도자료만 씁니다.</p>
        <p className="mt-1">carlens는 차량 사이의 우열을 매기지 않습니다. <a className="inline-flex min-h-6 items-center underline" href="/privacy">개인정보·쿠키 안내</a> · {showSources ? <><a className="inline-flex min-h-6 items-center underline" href="/sources" data-sources-link>참고한 출처</a> · </> : null}<a className="inline-flex min-h-6 items-center underline" href="/partners" data-partners-link>제휴·광고 문의</a></p>
      </footer>
    </div>
  );
}

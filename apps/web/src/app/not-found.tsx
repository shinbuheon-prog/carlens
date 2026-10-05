// 404 for every route (unknown car, unpublished report, typo): Korean copy inside the browse frame, with a way back.
// Next.js answers with status 404 and noindex.
import type { Metadata } from 'next';
import { BrowseFrame } from '@/components/browse/chrome';

export const metadata: Metadata = { title: '페이지를 찾을 수 없습니다 · carlens', robots: { index: false } };

export default function NotFound() {
  return (
    <BrowseFrame>
      <main className="mx-auto flex max-w-2xl flex-col items-start gap-4 px-4 py-16" data-not-found>
        <p className="cl-num text-sm text-[var(--cl-muted)]">404</p>
        <h1 className="text-2xl font-bold tracking-tight">찾는 페이지가 없습니다</h1>
        <p className="text-[var(--cl-ink-2)]">주소가 바뀌었거나, 아직 공개하지 않은 차종·리포트일 수 있습니다. 공개된 차종은 구경하기에서 모두 볼 수 있습니다.</p>
        <div className="flex flex-wrap gap-2">
          <a href="/discover" className="inline-flex h-11 items-center rounded-full bg-[var(--cl-ink)] px-5 text-sm font-medium text-white">구경하기로 가기</a>
          <a href="/garage" className="inline-flex h-11 items-center rounded-full border border-[var(--cl-line)] bg-white px-5 text-sm">My Garage</a>
        </div>
      </main>
    </BrowseFrame>
  );
}

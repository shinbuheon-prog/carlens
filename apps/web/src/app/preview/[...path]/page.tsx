// Preview of a not-yet-published page (00 PREVIEW, C-06, D-19). proxy.ts rewrites "<public path>?preview=<token>" here.
// No valid token -> 404 (release test 10). Valid -> same body from the v_*_preview views, noindex (meta + X-Robots-Tag).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CompareBody, GlobalBody, HubBody } from '@/components/public/pages';
import { hubsByGeneration, PREVIEW_VIEWS } from '@/lib/public/data';
import { previewContent } from '@/lib/preview/content';
import { parsePair } from '@/lib/public/route-meta';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '미리보기 · carlens', robots: { index: false, follow: false } };

type P = { params: Promise<{ path: string[] }>; searchParams: Promise<{ preview?: string }> };

export default async function PreviewPage({ params, searchParams }: P) {
  const [{ path }, { preview }] = await Promise.all([params, searchParams]);
  const canonical = `/${path.map(decodeURIComponent).join('/')}`;
  const p = await previewContent(canonical, preview);
  if (!p) notFound();
  const { db, content } = p;
  let body;
  if (content.page_type === 'COMPARE') {
    const slugs = parsePair(path[1] ?? '');
    if (!slugs) notFound();
    body = <CompareBody db={db} v={PREVIEW_VIEWS} content={content} slugs={slugs} preview />;
  } else {
    const [hub] = await hubsByGeneration(db, PREVIEW_VIEWS, content.generation_slugs);
    if (!hub) notFound();
    body = content.page_type === 'GLOBAL_REVIEWS'
      ? <GlobalBody db={db} v={PREVIEW_VIEWS} content={content} hub={hub} preview />
      : <HubBody db={db} v={PREVIEW_VIEWS} content={content} hub={hub} preview />;
  }
  return (
    <main className="mx-auto max-w-5xl p-4 sm:p-6">
      <p role="note" className="mb-4 rounded border border-amber-500 bg-amber-50 p-2 text-sm text-amber-900" data-preview-banner>미리보기 · 아직 공개되지 않은 페이지입니다 (v{content.version}). 검색에 노출되지 않습니다.</p>
      {body}
    </main>
  );
}

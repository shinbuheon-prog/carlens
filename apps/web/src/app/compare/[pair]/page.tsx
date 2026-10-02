// /compare/{a}-vs-{b} (public, ISR). Reverse order is redirected 301 in proxy.ts (release test 11).
// Shown only when the COMPARE content for this path is PUBLISHED (v_published_contents); otherwise 404 (test 10).
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CompareBody } from '@/components/public/pages';
import { anonClient, publishedContent, PUBLIC_VIEWS } from '@/lib/public/data';
import { pageMetadata, parsePair } from '@/lib/public/route-meta';

export const revalidate = 3600; // ISR_REVALIDATE fallback; publishing calls revalidatePath
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type P = { params: Promise<{ pair: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { pair } = await params;
  const c = await publishedContent(anonClient(), `/compare/${pair}`);
  if (!c) return { title: 'carlens', robots: { index: false } };
  return pageMetadata(c.title ?? pair, `${c.title ?? pair}: 해외·국내 시승 리뷰를 항목별로 모아 공통점과 엇갈림을 보여 줍니다. 리뷰 수와 이견 정도를 항목별로 표시합니다.`, c.canonical_path, false);
}

export default async function ComparePage({ params }: P) {
  const { pair } = await params;
  const slugs = parsePair(pair);
  if (!slugs) notFound();
  const db = anonClient();
  const content = await publishedContent(db, `/compare/${pair}`);
  if (!content || content.page_type !== 'COMPARE') notFound();
  return <main className="mx-auto max-w-5xl p-4 sm:p-6"><CompareBody db={db} v={PUBLIC_VIEWS} content={content} slugs={slugs} /></main>;
}

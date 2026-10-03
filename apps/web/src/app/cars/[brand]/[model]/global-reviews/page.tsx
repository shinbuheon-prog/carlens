// /cars/{brand}/{model}/global-reviews (public, ISR). PUBLISHED GLOBAL_REVIEWS content only.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GlobalBody, hubName } from '@/components/public/pages';
import { anonClient, hubByModel, publishedContent, PUBLIC_VIEWS } from '@/lib/public/data';
import { pageMetadata } from '@/lib/public/route-meta';

export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type P = { params: Promise<{ brand: string; model: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { brand, model } = await params;
  const db = anonClient();
  const [c, hub] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}/global-reviews`), hubByModel(db, PUBLIC_VIEWS, brand, model)]);
  if (!c || !hub) return { title: 'carlens', robots: { index: false } };
  return pageMetadata(`${hubName(hub)} 해외·국내 리뷰`, `${hubName(hub)}의 해외·국내 시승 리뷰 14개 항목 집계, 리뷰 출처와 트림 차이로 설명되는 이견을 정리했습니다.`, c.canonical_path, false);
}

export default async function GlobalReviewsPage({ params }: P) {
  const { brand, model } = await params;
  const db = anonClient();
  const [content, hub] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}/global-reviews`), hubByModel(db, PUBLIC_VIEWS, brand, model)]);
  if (!content || content.page_type !== 'GLOBAL_REVIEWS' || !hub) notFound();
  return <main className="mx-auto max-w-5xl p-4 sm:p-6"><GlobalBody db={db} v={PUBLIC_VIEWS} content={content} hub={hub} /></main>;
}

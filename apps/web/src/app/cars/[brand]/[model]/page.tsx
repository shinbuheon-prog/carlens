// /cars/{brand}/{model} — Vehicle Hub (public, ISR). PUBLISHED VEHICLE_HUB content only.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { HubBody, hubName } from '@/components/public/pages';
import { anonClient, hubByModel, publishedContent, PUBLIC_VIEWS } from '@/lib/public/data';
import { pageMetadata } from '@/lib/public/route-meta';

export const revalidate = 3600;
export const dynamicParams = true;
export function generateStaticParams() { return []; }

type P = { params: Promise<{ brand: string; model: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { brand, model } = await params;
  const db = anonClient();
  const [c, hub] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}`), hubByModel(db, PUBLIC_VIEWS, brand, model)]);
  if (!c || !hub) return { title: 'carlens', robots: { index: false } };
  return pageMetadata(hubName(hub), `${hubName(hub)} 한국 트림·공식 가격과 해외·국내 시승 리뷰의 항목별 합의를 출처와 함께 정리했습니다.`, c.canonical_path, false);
}

export default async function HubPage({ params }: P) {
  const { brand, model } = await params;
  const db = anonClient();
  const [content, hub] = await Promise.all([publishedContent(db, `/cars/${brand}/${model}`), hubByModel(db, PUBLIC_VIEWS, brand, model)]);
  if (!content || content.page_type !== 'VEHICLE_HUB' || !hub) notFound();
  return <main className="mx-auto max-w-5xl p-4 sm:p-6"><HubBody db={db} v={PUBLIC_VIEWS} content={content} hub={hub} /></main>;
}

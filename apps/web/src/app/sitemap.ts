// Sitemap: PUBLISHED contents only (00 PREVIEW, 05 §6). Rebuilt at most hourly; publishing revalidates it.
import type { MetadataRoute } from 'next';
import { allPublished, anonClient } from '@/lib/public/data';
import { siteUrl } from '@/lib/public/labels';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const rows = await allPublished(anonClient());
  return rows.map((r) => ({ url: `${siteUrl()}${r.canonical_path}`, lastModified: r.updated_at ?? r.published_at ?? undefined }));
}

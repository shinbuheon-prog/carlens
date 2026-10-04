// Shared metadata for the public page types (title, description, canonical, robots).
import type { Metadata } from 'next';
import { siteUrl } from './labels';

export function pageMetadata(title: string, description: string, path: string, preview: boolean): Metadata {
  return {
    title: `${title} · carlens`,
    description,
    alternates: { canonical: `${siteUrl()}${path}` },
    robots: preview ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { title, description, url: `${siteUrl()}${path}`, type: 'website', locale: 'ko_KR', siteName: 'carlens' },
    twitter: { card: 'summary_large_image' },
  };
}

// "/compare/a-vs-b" -> [a, b] (slugs may contain hyphens; "-vs-" separates them)
export function parsePair(pair: string): [string, string] | null {
  const i = pair.indexOf('-vs-');
  if (i <= 0) return null;
  const a = pair.slice(0, i);
  const b = pair.slice(i + 4);
  return a && b && a !== b ? [a, b] : null;
}

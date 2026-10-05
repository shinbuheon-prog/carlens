// Sitemap (00 PREVIEW, 05 §6, D-96): PUBLISHED contents + the vehicle hubs of generations a person listed for the
// browse surfaces (D-88), their brand pages + /discover. Drafts, previews, admin and image routes never appear. Rebuilt at most hourly;
// publishing and listing revalidate the pages themselves.
import type { MetadataRoute } from 'next';
import { allPublished, anonClient } from '@/lib/public/data';
import { siteUrl } from '@/lib/public/labels';
import { discoverCards } from '@/lib/public/browse';
import { THEMES } from '@/lib/public/themes';
import { dealerChannels } from '@/lib/public/ads';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const db = anonClient();
  const [rows, hubs, cards] = await Promise.all([
    allPublished(db),
    db.from('v_browse_hub').select('brand_slug,model_slug').then((r) => (r.data ?? []) as { brand_slug: string; model_slug: string }[]),
    discoverCards(db).catch(() => []),
  ]);
  const base = siteUrl();
  const seen = new Set<string>();
  const out: MetadataRoute.Sitemap = [];
  const add = (path: string, lastModified?: string | null) => {
    if (seen.has(path)) return;
    seen.add(path);
    out.push({ url: `${base}${path}`, ...(lastModified ? { lastModified } : {}) });
  };
  for (const r of rows) add(r.canonical_path, r.updated_at ?? r.published_at);
  if (hubs.length) add('/discover');
  if (hubs.length) add('/cars');
  add('/partners');
  if ((await dealerChannels(db)).length) add('/partners/dealers');
  for (const t of THEMES) if (cards.filter(t.test).length >= t.min) add(`/discover/${t.slug}`); // theme pages at their minimum
  for (const b of new Set(hubs.map((h) => h.brand_slug))) add(`/cars/${b}`); // brand pages (strategy P0-1)
  for (const h of hubs) add(`/cars/${h.brand_slug}/${h.model_slug}`);
  return out;
}

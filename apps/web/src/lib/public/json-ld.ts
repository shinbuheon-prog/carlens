// Structured data for search (schema.org): breadcrumbs only describe where a page sits; no ratings, reviews or
// offers are claimed (the site publishes no score, and prices are shown as the importer states them).
import { siteUrl } from './labels';

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: `${siteUrl()}${it.path}` })),
  };
}
// JSON inside <script>: escape "<" so text can never close the tag
export const ldJson = (v: unknown) => JSON.stringify(v).replace(/</g, '\u003c');

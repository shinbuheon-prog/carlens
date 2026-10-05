// Browse themes (docs/strategy/monetization_reverse.md P0-4): plain attribute filters over the listed cards — fuel,
// body, official starting price. Each has a fixed URL (/discover/{slug}) for search and sharing, and the /discover rows
// use the same definitions. Never a ranking: cards keep a neutral order and the copy states the rule, not a verdict.
import type { DiscoverCard } from '@carlens/schemas';

export type Theme = {
  key: string; // analytics row key (unchanged from the /discover rows)
  slug: string;
  title: string;
  rule: string; // what puts a car in the theme, shown on the page
  test: (c: DiscoverCard) => boolean;
  min: number; // fewer cards than this: no row on /discover, page noindex and out of the sitemap
  row: boolean; // shown as a row on /discover
};

const start = (c: DiscoverCard) => c.start_price;
const ev = (c: DiscoverCard) => !!c.fuels?.includes('ev');
const hybrid = (c: DiscoverCard) => !!c.fuels?.some((x) => x === 'hev' || x === 'phev');

export const THEMES: Theme[] = [
  { key: 'ev', slug: 'electric', title: '전기차', rule: '국내 판매 트림에 전기 모델이 있는 차', test: ev, min: 3, row: true },
  { key: 'hybrid', slug: 'hybrid', title: '하이브리드·PHEV', rule: '국내 판매 트림에 하이브리드·플러그인 하이브리드가 있는 차', test: hybrid, min: 3, row: true },
  { key: 'suv-u10', slug: 'suv-under-100m', title: '1억 원 이하 SUV', rule: 'SUV 중 공식 시작 가격이 1억 원 미만인 차', test: (c) => c.body_type === 'SUV' && start(c) != null && start(c)! < 100_000_000, min: 3, row: true },
  { key: 'o15', slug: 'over-150m', title: '1억 5천만 원 이상', rule: '공식 시작 가격이 1억 5천만 원 이상인 차', test: (c) => start(c) != null && start(c)! >= 150_000_000, min: 3, row: true },
  { key: 'sedan', slug: 'sedan', title: '세단', rule: '차체가 세단인 차', test: (c) => c.body_type === 'SEDAN', min: 3, row: false },
  { key: 'suv', slug: 'suv', title: 'SUV', rule: '차체가 SUV인 차', test: (c) => c.body_type === 'SUV', min: 3, row: false },
  { key: 'u7', slug: 'under-70m', title: '7천만 원 이하', rule: '공식 시작 가격이 7천만 원 미만인 차', test: (c) => start(c) != null && start(c)! < 70_000_000, min: 3, row: false },
  { key: '7to10', slug: '70m-to-100m', title: '7천만~1억 원', rule: '공식 시작 가격이 7천만 원 이상 1억 원 미만인 차', test: (c) => start(c) != null && start(c)! >= 70_000_000 && start(c)! < 100_000_000, min: 3, row: false },
  { key: 'ev-suv', slug: 'electric-suv', title: '전기 SUV', rule: 'SUV 중 국내 판매 트림에 전기 모델이 있는 차', test: (c) => c.body_type === 'SUV' && ev(c), min: 3, row: false },
];

export const themeBySlug = (slug: string) => THEMES.find((t) => t.slug === slug) ?? null;

// neutral order inside a theme: starting price, then name (the page says so); unpriced cars last
export function themeCards(cards: DiscoverCard[], t: Theme): DiscoverCard[] {
  return cards.filter(t.test).sort((a, b) => (a.start_price ?? Infinity) - (b.start_price ?? Infinity) || `${a.brand_slug}/${a.model_slug}`.localeCompare(`${b.brand_slug}/${b.model_slug}`));
}

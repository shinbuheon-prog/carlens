import { describe, expect, it } from 'vitest';
import type { DiscoverCard } from '@carlens/schemas';
import { THEMES, themeBySlug, themeCards } from './themes';

// SYNTHETIC cards: only the fields the theme rules read
const card = (slug: string, body: string | null, start: number | null, fuels: string[] = ['gasoline']) =>
  ({ generation_slug: slug, brand_slug: 'syn', model_slug: slug, body_type: body, start_price: start, top_price: start, fuels }) as unknown as DiscoverCard;

describe('browse themes', () => {
  it('slugs are unique, URL-safe, and keys stay the analytics row keys', () => {
    expect(new Set(THEMES.map((t) => t.slug)).size).toBe(THEMES.length);
    expect(THEMES.every((t) => /^[a-z0-9-]+$/.test(t.slug))).toBe(true);
    expect(THEMES.filter((t) => t.row).map((t) => t.key)).toEqual(['ev', 'hybrid', 'suv-u10', 'o15']);
  });
  it('rules are plain attributes and the order is starting price, unpriced last', () => {
    const cards = [card('c', 'SUV', 98_000_000), card('a', 'SUV', 61_000_000, ['ev']), card('x', 'SUV', null), card('s', 'SEDAN', 50_000_000), card('b', 'SUV', 120_000_000)];
    expect(themeCards(cards, themeBySlug('suv-under-100m')!).map((c) => c.generation_slug)).toEqual(['a', 'c']);
    expect(themeCards(cards, themeBySlug('suv')!).map((c) => c.generation_slug)).toEqual(['a', 'c', 'b', 'x']);
    expect(themeCards(cards, themeBySlug('electric-suv')!).map((c) => c.generation_slug)).toEqual(['a']);
    expect(themeCards(cards, themeBySlug('under-70m')!).map((c) => c.generation_slug)).toEqual(['s', 'a']);
    expect(themeBySlug('nope')).toBeNull();
  });
});

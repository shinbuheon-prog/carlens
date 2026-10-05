import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHOTO_PICKS } from './photo-picks';

// the picks must point at rows the seed actually loads, one per generation
const csv = readFileSync(path.resolve(__dirname, '../../../../../supabase/seed/vehicle_images.csv'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).slice(1);
const pages = new Map(csv.map((l) => { const c = l.match(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)!.map((x) => x.replace(/^,/, '').replace(/^"|"$/g, '')); return [c[3]!, c[0]!]; }));

describe('PHOTO_PICKS', () => {
  it('every pick is a seeded photo of the same generation, one pick per generation', () => {
    const gens = Object.values(PHOTO_PICKS).map((p) => p.generation);
    expect(new Set(gens).size).toBe(gens.length);
    for (const [url, p] of Object.entries(PHOTO_PICKS)) expect(pages.get(url), url).toBe(p.generation);
  });
  it('covers every generation that has a candidate', () => {
    expect(new Set(Object.values(PHOTO_PICKS).map((p) => p.generation))).toEqual(new Set(pages.values()));
  });
});

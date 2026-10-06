import { describe, expect, it } from 'vitest';
import { pickAnalysisSources, type PublicSource } from './sources';

const src = (url: string, published_on: string | null, publisher = 'SYNTHETIC Pub'): PublicSource => ({ publisher, title: `SYNTHETIC ${url}`, country_code: 'US', published_on, url, generation_slug: 'syn-gen' });

describe('pickAnalysisSources (G1-5b)', () => {
  it('keeps only public sources used by published claims, once each, newest first', () => {
    const pub = [src('https://a.invalid/1', '2024-01-01'), src('https://a.invalid/2', '2025-03-01'), src('https://a.invalid/3', '2024-06-01'), src('https://a.invalid/2', '2025-03-01')];
    const used = ['https://a.invalid/2', 'https://a.invalid/1', 'https://a.invalid/9'];
    expect(pickAnalysisSources(pub, used).map((s) => s.url)).toEqual(['https://a.invalid/2', 'https://a.invalid/1']);
  });
  it('is empty when nothing overlaps', () => {
    expect(pickAnalysisSources([src('https://a.invalid/1', null)], [])).toEqual([]);
  });
});

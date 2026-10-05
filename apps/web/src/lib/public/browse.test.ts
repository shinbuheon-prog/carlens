import { describe, expect, it } from 'vitest';
import { imageSrc, imageSrcSet, priceRange, wonShort } from './browse';
import { visitorKey } from '../garage/service';

describe('KR price formatting (다나와식, 만원 단위)', () => {
  it('formats 만 and 억 without decimals', () => {
    expect(wonShort(72_000_000)).toBe('7,200만');
    expect(wonShort(116_700_000)).toBe('1억 1,670만');
    expect(wonShort(100_000_000)).toBe('1억');
  });
  it('range shows one value when there is one trim, null when no price', () => {
    expect(priceRange(72_000_000, 116_700_000)).toBe('7,200만~1억 1,670만 원');
    expect(priceRange(72_000_000, 72_000_000)).toBe('7,200만 원');
    expect(priceRange(null, null)).toBeNull();
  });
});

describe('garage visitor key (00 D-85)', () => {
  it('is an HMAC of the session, never the session itself', () => {
    process.env.PREVIEW_TOKEN_SECRET = 'SYNTHETIC-test-secret-0123456789abcdef';
    const sid = '6f1c2a4e-1b7d-4c1a-9a7e-2f3b4c5d6e7f';
    const k = visitorKey(sid);
    expect(k).toMatch(/^[0-9a-f]{64}$/);
    expect(k).not.toContain(sid.replace(/-/g, ''));
    expect(visitorKey(sid)).toBe(k);
    expect(visitorKey('7f1c2a4e-1b7d-4c1a-9a7e-2f3b4c5d6e7f')).not.toBe(k);
  });
});

describe('imageSrc', () => {
  it('asks Commons Special:FilePath for the requested width; other URLs unchanged', () => {
    const u = 'https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg?width=1600';
    expect(imageSrc({ image_url: u }, 800)).toBe('https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg?width=800');
    expect(imageSrc({ image_url: u })).toBe(u);
    expect(imageSrc({ image_url: 'https://media.example-oem.invalid/a.jpg' }, 800)).toBe('https://media.example-oem.invalid/a.jpg');
    expect(imageSrc({ image_url: null })).toBeNull();
  });
  it('serves our D-91 copy when there is one: 800 px for small slots, 1600 px otherwise', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://syn.supabase.invalid';
    const i = { storage_path: 'vehicle-images/g/i-1600.jpg', image_url: 'https://commons.wikimedia.org/wiki/Special:FilePath/X.jpg?width=1600' };
    expect(imageSrc(i, 800)).toBe('https://syn.supabase.invalid/storage/v1/object/public/vehicle-images/g/i-800.jpg');
    expect(imageSrc(i)).toBe('https://syn.supabase.invalid/storage/v1/object/public/vehicle-images/g/i-1600.jpg');
    expect(imageSrc({ image_storage_path: 'vehicle-images/g/i-1600.png' }, 640)).toBe('https://syn.supabase.invalid/storage/v1/object/public/vehicle-images/g/i-800.png');
  });
  it('offers 800w/1600w only for our D-91 copies', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://syn.supabase.invalid';
    expect(imageSrcSet({ storage_path: 'vehicle-images/g/i-1600.jpg' })).toBe('https://syn.supabase.invalid/storage/v1/object/public/vehicle-images/g/i-800.jpg 800w, https://syn.supabase.invalid/storage/v1/object/public/vehicle-images/g/i-1600.jpg 1600w');
    expect(imageSrcSet({ storage_path: null })).toBeUndefined();
    expect(imageSrcSet({ image_storage_path: 'other/path.jpg' })).toBeUndefined();
  });
});

describe('officialLink', async () => {
  const { officialLink } = await import('./browse');
  it('restores the trailing slash only for hosts that need it', () => {
    expect(officialLink('https://www.audi.co.kr/ko/models/q5/q5-suv-2025')).toBe('https://www.audi.co.kr/ko/models/q5/q5-suv-2025/');
    expect(officialLink('https://www.audi.co.kr/ko/models/q6-e-tron/q6-suv-e-tron-2025/index')).toBe('https://www.audi.co.kr/ko/models/q6-e-tron/q6-suv-e-tron-2025/index');
    expect(officialLink('https://www.audi.co.kr/files/price.pdf')).toBe('https://www.audi.co.kr/files/price.pdf');
    expect(officialLink('https://www.bmw.co.kr/ko/all-models.html')).toBe('https://www.bmw.co.kr/ko/all-models.html');
    expect(officialLink('not a url')).toBe('not a url');
  });
});

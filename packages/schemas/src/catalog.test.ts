import { describe, expect, it } from 'vitest';
import { VehicleImageCsv, DiscoveryEdgeCsv } from './catalog';

const base = { generation_slug: 'syn-gen', image_url: 'https://upload.wikimedia.org/x.jpg', source_page_url: 'https://commons.wikimedia.org/wiki/File:X.jpg', license: 'CC BY-SA 4.0', retrieved_at: '2026-10-03' };

describe('VehicleImageCsv (D-83)', () => {
  it('accepts a Commons photo with an explicit license', () => {
    expect(VehicleImageCsv.safeParse(base).success).toBe(true);
  });
  it('rejects a CC photo that is not from Commons (e.g. a review site)', () => {
    expect(VehicleImageCsv.safeParse({ ...base, source_page_url: 'https://www.carscoops.com/photo.jpg' }).success).toBe(false);
  });
  it('accepts Flickr CC and free Unsplash / Pexels photos only from their own pages; rejects paid stock (D-83 2026-10-04)', () => {
    expect(VehicleImageCsv.safeParse({ ...base, source_page_url: 'https://www.flickr.com/photos/syn/123', image_url: 'https://live.staticflickr.com/1/123_b.jpg' }).success).toBe(true);
    expect(VehicleImageCsv.safeParse({ ...base, license: 'UNSPLASH', source_page_url: 'https://unsplash.com/photos/syn-abc', image_url: 'https://images.unsplash.com/photo-1' }).success).toBe(true);
    expect(VehicleImageCsv.safeParse({ ...base, license: 'UNSPLASH', source_page_url: 'https://unsplash.com/photos/syn-abc', image_url: 'https://plus.unsplash.com/premium_photo-1' }).success).toBe(false);
    expect(VehicleImageCsv.safeParse({ ...base, license: 'PEXELS', source_page_url: 'https://commons.wikimedia.org/wiki/File:X.jpg' }).success).toBe(false);
    expect(VehicleImageCsv.safeParse({ ...base, license: 'PEXELS', source_page_url: 'https://www.pexels.com/photo/syn-1/', image_url: 'https://images.pexels.com/photos/1/a.jpeg' }).success).toBe(true);
  });
  it('rejects an unknown license and a missing image', () => {
    expect(VehicleImageCsv.safeParse({ ...base, license: 'All rights reserved' }).success).toBe(false);
    expect(VehicleImageCsv.safeParse({ ...base, image_url: '' }).success).toBe(false);
  });
  it('OEM_MEDIA must come from a manufacturer media page', () => {
    expect(VehicleImageCsv.safeParse({ ...base, license: 'OEM_MEDIA' }).success).toBe(false);
    expect(VehicleImageCsv.safeParse({ ...base, license: 'OEM_MEDIA', source_page_url: 'https://media.example-oem.invalid/photo/1' }).success).toBe(true);
  });
});

describe('DiscoveryEdgeCsv (D-84)', () => {
  it('rejects self edges and unknown types', () => {
    expect(DiscoveryEdgeCsv.safeParse({ from_generation_slug: 'a', to_generation_slug: 'a', edge_type: 'SAME_SEGMENT' }).success).toBe(false);
    expect(DiscoveryEdgeCsv.safeParse({ from_generation_slug: 'a', to_generation_slug: 'b', edge_type: 'AI_PICK' }).success).toBe(false);
    expect(DiscoveryEdgeCsv.safeParse({ from_generation_slug: 'a', to_generation_slug: 'b', edge_type: 'PRICE_NEIGHBOR' }).success).toBe(true);
  });
});

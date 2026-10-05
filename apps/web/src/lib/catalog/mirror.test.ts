import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { blurRegions, validRegions } from './mirror';

// SYNTHETIC test image: vertical black/white stripes 2px wide, so a blur turns the region grey
async function stripes(w = 200, h = 100): Promise<ArrayBuffer> {
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) px.fill(Math.floor(x / 2) % 2 ? 255 : 0, (y * w + x) * 3, (y * w + x) * 3 + 3);
  const b = await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
async function stddev(img: ArrayBuffer, left: number, top: number, width: number, height: number) {
  // materialise the crop first: stats() reads the pipeline input, not the extracted region
  const crop = await sharp(Buffer.from(img)).extract({ left, top, width, height }).greyscale().toBuffer();
  return (await sharp(crop).stats()).channels[0]!.stdev;
}

describe('validRegions (D-91 plate blur)', () => {
  it('accepts up to 8 rectangles inside the image, rounds to 4 digits', () => {
    expect(validRegions([{ x: 0.1, y: 0.62345678, w: 0.2, h: 0.1 }])).toEqual([{ x: 0.1, y: 0.6235, w: 0.2, h: 0.1 }]);
    expect(validRegions([])).toEqual([]);
  });
  it('rejects rectangles outside the image, tiny ones, too many, or wrong shapes', () => {
    expect(validRegions([{ x: 0.9, y: 0, w: 0.2, h: 0.1 }])).toBeNull();
    expect(validRegions([{ x: 0, y: 0, w: 0.001, h: 0.1 }])).toBeNull();
    expect(validRegions(Array.from({ length: 9 }, () => ({ x: 0, y: 0, w: 0.1, h: 0.1 })))).toBeNull();
    expect(validRegions([{ x: '0', y: 0, w: 0.1, h: 0.1 }])).toBeNull();
    expect(validRegions('x')).toBeNull();
  });
});

describe('blurRegions', () => {
  it('blurs only inside the region', async () => {
    const src = await stripes();
    const out = await blurRegions(src, [{ x: 0.5, y: 0.5, w: 0.25, h: 0.3 }]);
    const inside = await stddev(out, 110, 55, 30, 20);
    const outside = await stddev(out, 10, 10, 30, 20);
    expect(inside).toBeLessThan(40); // stripes smeared to grey
    expect(outside).toBeGreaterThan(100); // untouched stripes keep full contrast
  });
  it('returns the input unchanged when there is nothing to blur', async () => {
    const src = await stripes();
    expect(await blurRegions(src, [])).toBe(src);
  });
});

describe('versioned copy names (browser cache of unblurred copies)', async () => {
  const { blurVersion, copyIsStale, pathFor } = await import('./mirror');
  const box = [{ x: 0.1, y: 0.6, w: 0.2, h: 0.1 }];
  it('no boxes keep the plain name; boxes add a version that changes with the boxes', () => {
    expect(pathFor({ id: 'i', generation_id: 'g' }, 1600, 'jpg')).toBe('vehicle-images/g/i-1600.jpg');
    const v = blurVersion(box);
    expect(v).toMatch(/^b[0-9a-z]+$/);
    expect(pathFor({ id: 'i', generation_id: 'g', blur_regions: box }, 800, 'jpg')).toBe(`vehicle-images/g/i-${v}-800.jpg`);
    expect(blurVersion([{ ...box[0]!, w: 0.3 }])).not.toBe(v);
  });
  it('a blurred photo whose copy has the old name is stale; an unblurred or current copy is not', () => {
    expect(copyIsStale({ storage_path: 'vehicle-images/g/i-1600.jpg', blur_regions: box })).toBe(true);
    expect(copyIsStale({ storage_path: `vehicle-images/g/i-${blurVersion(box)}-1600.jpg`, blur_regions: box })).toBe(false);
    expect(copyIsStale({ storage_path: 'vehicle-images/g/i-1600.jpg', blur_regions: [] })).toBe(false);
    expect(copyIsStale({ storage_path: null, blur_regions: box })).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import type { BrowseHub, BrowseTrim } from './browse';
import { BANNED, priceCards, specCard } from './card-data';
import { cardSvg, DIMS, ellipsis, layoutCard, type Prim } from './card-svg';

const trim = (name: string, price: number): BrowseTrim => ({
  trim_id: name, name, drivetrain: 'RWD', fuel: 'gasoline', price, currency: 'KRW', valid_from: '2026-09-01', verified_at: '2026-10-01T03:00:00Z',
  official_source_url: 'https://example.invalid/pricelist', vat_status: 'NOT_STATED',
  specs: { length_mm: 4949, width_mm: 1880, height_mm: 1468, wheelbase_mm: 2961, power_ps: 204 }, specs_source_url: 'https://example.invalid/specs', specs_checked_at: '2026-10-04T12:00:00+09:00',
});
const hub: BrowseHub = {
  generation_id: 'g', generation_slug: 'syn2', generation_code: 'SYN2', start_year: 2026, kr_launch_date: null,
  brand_slug: 'synthetic', brand_name: 'Synthetic Motors', brand_name_ko: '신세틱 모터스', model_slug: 's2', model_name: 'S2 (SYNTHETIC)', model_name_ko: 'S2 (SYNTHETIC)',
  segment_code: 'E', segment_name_ko: null, body_type: 'SEDAN', tier: 'TIER_B', has_review_intelligence: false, brand_test_drive_url: null,
  kr_trims: Array.from({ length: 8 }, (_, k) => trim(`SYNTHETIC S2 ${200 + k * 50}`, 76_900_000 + k * 7_000_000)),
};
const host = 'carlens.example.invalid/cars/synthetic/s2';

describe('data card SVG', () => {
  it('is deterministic and sized 1080×1350 / 1200×630', () => {
    const price = priceCards(hub)[0]!;
    const a = cardSvg(price, 'card', host), b = cardSvg(price, 'card', host);
    expect(a).toBe(b);
    expect(a).toContain(`width="${DIMS.card.w}" height="${DIMS.card.h}"`);
    expect(cardSvg(price, 'og', host)).toContain(`width="${DIMS.og.w}" height="${DIMS.og.h}"`);
  });
  it('shows every bar, the unit, the VAT line, the source line, the check date and 출처: carlens', () => {
    const price = priceCards(hub)[0]!;
    const svg = cardSvg(price, 'card', host);
    for (const b of price.bars) { expect(svg).toContain(b.label); expect(svg).toContain(b.value); }
    expect(svg).toContain('7,690만 원'); // hero: lowest official price
    expect(svg).toContain('7,690만~1억 2,590만 원 · 트림 8개');
    expect(svg).toContain('VAT 표기 없음');
    expect(svg).toContain('example.invalid 공식 가격');
    expect(svg).toContain('가격 확인일 2026-10-01');
    expect(svg).toContain(`출처: carlens · ${host}`);
    expect(svg).not.toMatch(BANNED);
    expect((svg.match(/<rect /g) ?? []).length).toBeGreaterThanOrEqual(price.bars.length * 2); // a track and a bar per trim
  });
  it('spec card lists the items with a rule each and the check date', () => {
    const spec = specCard(hub)!;
    const svg = cardSvg(spec, 'card', host);
    for (const it of spec.items) { expect(svg).toContain(it.label); expect(svg).toContain(it.detail); }
    expect(svg).toContain('제원 확인일 2026-10-04');
    expect(svg).toContain('example.invalid 공식 제원');
  });
  it('keeps every primitive inside the canvas for both sizes', () => {
    for (const size of ['card', 'og'] as const) for (const card of [priceCards(hub)[0]!, specCard(hub)!]) {
      const l = layoutCard(card, size, host);
      for (const p of l.prims) {
        expect(p.x).toBeGreaterThanOrEqual(0); expect(p.y).toBeGreaterThanOrEqual(0);
        expect(p.x).toBeLessThanOrEqual(l.w); expect(p.y).toBeLessThanOrEqual(l.h);
        if (p.t === 'rect') expect(p.x + p.w).toBeLessThanOrEqual(l.w + 0.001);
      }
    }
  });
  it('shrinks a long model name instead of cutting it', () => {
    const long = priceCards({ ...hub, model_name_ko: 'SYNTHETIC 아주아주아주 긴 모델 이름 테스트 라인' })[0]!;
    const l = layoutCard(long, 'card', host);
    const name = l.prims.find((p) => p.t === 'text' && p.text === long.model) as Extract<Prim, { t: 'text' }>;
    expect(name.size).toBeLessThan(92);
    expect(name.size).toBeGreaterThanOrEqual(40);
  });
  it('escapes markup in text and shortens long labels', () => {
    const odd = priceCards({ ...hub, kr_trims: [trim('SYNTHETIC <b>&"x"', 70_000_000)] })[0]!;
    expect(cardSvg(odd, 'card', host)).toContain('SYNTHETIC &lt;b&gt;&amp;&quot;x&quot;');
    expect(ellipsis('가나다라마바사아자차카타파하가나다라마바사아자차카타파하가나다라', 30)).toHaveLength(30);
  });
});

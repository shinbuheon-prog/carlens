import { describe, expect, it } from 'vitest';
import type { BrowseHub, BrowseTrim } from './browse';
import { BANNED, BANNED_AD, cardById, cardWording, dataCards, hostLines, millionWon, priceCards, specCard, type PriceCard } from './card-data';

// SYNTHETIC hub shaped like one v_browse_hub row (0029: specs_checked_at inside kr_trims)
const trim = (name: string, price: number, extra: Partial<BrowseTrim> = {}): BrowseTrim => ({
  trim_id: name, name, drivetrain: 'RWD', fuel: 'gasoline', price, currency: 'KRW', valid_from: '2026-09-01', verified_at: '2026-10-01T03:00:00Z',
  official_source_url: 'https://example.invalid/pricelist', vat_status: 'INCLUDED_STATED',
  specs: { length_mm: 5060, width_mm: 1900, height_mm: 1515, wheelbase_mm: 2995, power_ps: 190, fuel_economy_kmpl: 12.1, seats: 5 },
  specs_source_url: 'https://example.invalid/specs', specs_checked_at: '2026-10-04T12:00:00+09:00', ...extra,
});
const hub = (trims: BrowseTrim[]): BrowseHub => ({
  generation_id: 'g', generation_slug: 'syn1', generation_code: 'SYN1', start_year: 2026, kr_launch_date: null,
  brand_slug: 'synthetic', brand_name: 'Synthetic Motors', brand_name_ko: '신세틱 모터스', model_slug: 's1', model_name: 'S1 (SYNTHETIC)', model_name_ko: 'S1 (SYNTHETIC)',
  segment_code: 'E', segment_name_ko: 'E세그먼트', body_type: 'SEDAN', tier: 'TIER_B', has_review_intelligence: false, kr_trims: trims, brand_test_drive_url: null,
});
const four = [trim('SYNTHETIC 30d', 93_200_000), trim('SYNTHETIC 20i', 71_800_000), trim('SYNTHETIC e40', 108_000_000, { vat_status: 'NOT_STATED', fuel: 'ev', specs: { length_mm: 5060, ev_range_km: 450 } }), trim('SYNTHETIC 20i M', 79_500_000)];

describe('price card (D-90)', () => {
  it('formats 백만 원 with one decimal and no trailing zero', () => {
    expect(millionWon(71_800_000)).toBe('71.8백만 원');
    expect(millionWon(108_000_000)).toBe('108백만 원');
  });
  it('sorts trims ascending, keeps the count and range, one card up to 8 trims', () => {
    const [c] = priceCards(hub(four));
    expect(priceCards(hub(four))).toHaveLength(1);
    expect(c!.id).toBe('price');
    expect(c!.bars.map((b) => b.label)).toEqual(['SYNTHETIC 20i', 'SYNTHETIC 20i M', 'SYNTHETIC 30d', 'SYNTHETIC e40']);
    expect(c!.bars.map((b) => b.frac)).toEqual([...c!.bars.map((b) => b.frac)].sort((a, b) => a - b));
    expect(c!.bars.at(-1)!.frac).toBe(1);
    expect(c!.trim_count).toBe(4);
    expect(c!.range).toBe('7,180만~1억 800만 원');
    expect(c!.verified_at).toBe('2026-10-01');
  });
  it('splits more than 8 trims into price-1, price-2 and answers "price" with part 1', () => {
    const many = Array.from({ length: 11 }, (_, k) => trim(`SYNTHETIC T${String(k).padStart(2, '0')}`, 60_000_000 + k * 1_000_000));
    const cards = priceCards(hub(many));
    expect(cards.map((c) => [c.id, c.bars.length, c.part, c.parts])).toEqual([['price-1', 8, 1, 2], ['price-2', 3, 2, 2]]);
    expect(cardById(hub(many), 'price')?.id).toBe('price-1');
    expect((cardById(hub(many), 'price-2') as PriceCard).bars[0]!.label).toBe('SYNTHETIC T08');
    expect(cardById(hub(many), 'price-3')).toBeNull();
  });
  it('carries "VAT 표기 없음" whenever one price is NOT_STATED, and the stated line only when one is stated', () => {
    const mixed = priceCards(hub(four))[0]!;
    expect(mixed.vat_lines.some((l) => l.includes('VAT 표기 없음'))).toBe(true);
    expect(mixed.vat_lines.some((l) => l.includes('VAT 포함이 명시'))).toBe(true);
    const allNot = priceCards(hub(four.map((t) => ({ ...t, vat_status: 'NOT_STATED' as const }))))[0]!;
    expect(allNot.vat_lines.some((l) => l.includes('VAT 포함이 명시'))).toBe(false);
    expect(allNot.vat_note).toContain('VAT 표기 없음');
  });
  it('makes no card without a price', () => {
    expect(priceCards(hub([]))).toEqual([]);
    expect(cardById(hub([]), 'price')).toBeNull();
  });
  it('writes one source line per site with the page count', () => {
    expect(hostLines(['https://a.example/x/1', 'https://www.a.example/x/2', 'https://b.example/y'], '공식 가격')).toEqual(['a.example 공식 가격 · 페이지 2개', 'b.example 공식 가격']);
  });
});

describe('spec card (D-93)', () => {
  it('takes up to 5 specs as trim ranges plus 연료, with sources and check dates from the view', () => {
    const c = specCard(hub(four))!;
    expect(c.items.map((i) => i.label)).toEqual(['전장', '전폭', '전고', '휠베이스', '승차 정원', '연료']);
    expect(c.items[0]).toEqual({ label: '전장', detail: '5,060 mm' });
    expect(c.items.at(-1)).toEqual({ label: '연료', detail: '가솔린 · 전기' });
    expect(c.sources).toEqual(['https://example.invalid/specs']);
    expect(c.checked_at).toEqual(['2026-10-04']);
  });
  it('is null below 4 values or without a source (no estimate, no empty card)', () => {
    expect(specCard(hub(four.map((t) => ({ ...t, specs: { length_mm: 5060 } }))))).toBeNull();
    expect(specCard(hub(four.map((t) => ({ ...t, specs_source_url: null }))))).toBeNull();
  });
  it('reads "미기록" style when the view has no check date (before 0029)', () => {
    expect(specCard(hub(four.map((t) => ({ ...t, specs_checked_at: undefined }))))!.checked_at).toEqual([]);
  });
});

describe('wording guard', () => {
  it('lists both cards and finds no banned word in synthetic data', () => {
    const cards = dataCards(hub(four));
    expect(cards.map((c) => c.id)).toEqual(['price', 'specs']);
    for (const c of cards) expect(cardWording(c)).toEqual([]);
  });
  it('flags a trim name with a verdict word, but not the spec name 최고 출력', () => {
    const bad = priceCards(hub([trim('SYNTHETIC 1위 에디션', 70_000_000), trim('SYNTHETIC Base', 60_000_000)]))[0]!;
    expect(cardWording(bad)).toHaveLength(1);
    expect(BANNED.test('최고 출력 190 마력')).toBe(false);
    expect(BANNED.test('최고의 선택')).toBe(true);
    expect(BANNED_AD.test('딜러 문의')).toBe(true);
  });
});

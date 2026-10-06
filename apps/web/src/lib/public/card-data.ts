// S15 data cards (00 D-82 · D-83 · D-90 · D-93; CLAUDE.md rule 13): the numbers and lines of a vehicle hub's data cards,
// built only from one v_browse_hub row. Two cards: official KR prices (ascending bars in 백만 원, VAT statement,
// sources, check date) and official KR specs (4~6 values as trim ranges, sources, check date). Nothing is converted,
// estimated or ranked; a card with no data is not made (no empty card). scripts/video/scenes.ts reads the same
// functions, so the video scenes and the hub cards can never disagree.
import type { BrowseHub, BrowseTrim } from './browse';
import { FUEL_KO, priceRange, VAT_NOT_STATED_KO } from './browse';
import { SUMMARY_SPECS } from './spec-summary';

// 05 §금지어 + P3-2 video rules: score / rank / recommendation / best / popularity / value-for-money / lowest price /
// superiority. "최고 출력·최고 속도" are spec names, so only the verdict forms of 최고 are banned.
export const BANNED = /총점|점수|순위|1위|추천|승자|최고의|최고급|베스트|가장 좋은|인기|가성비|최저가|우위|우월|압도|더 낫|넘버 ?원|no\.? ?1/i;
// No ads, dealer channels, contact collection or appeals on a data surface.
export const BANNED_AD = /광고|딜러|문의|연락처|상담|구독|좋아요|알림 설정|지금 바로|놓치지/;

export const MAX_BARS_PER_CARD = 8;
export const PRICE_UNIT = '백만 원';
export type VatStatus = BrowseTrim['vat_status'];
export type Bar = { label: string; value: string; frac: number; price: number };
export type Item = { label: string; detail: string };
export type PriceCard = {
  kind: 'price'; id: string; part: number; parts: number; name: string; brand: string; model: string; title: string; unit: typeof PRICE_UNIT;
  start: string; // lowest official price, 다나와식 (e.g. 7,690만 원)
  bars: Bar[]; trim_count: number; range: string; vat_statuses: VatStatus[]; vat_lines: string[]; vat_note: string;
  sources: string[]; source_lines: string[]; verified_at: string | null;
};
export type SpecCard = {
  kind: 'specs'; id: 'specs'; name: string; brand: string; model: string; title: string; items: Item[]; fuels: string[];
  sources: string[]; source_lines: string[]; checked_at: string[];
};
export type DataCard = PriceCard | SpecCard;

export const millionWon = (n: number) => `${(n / 1_000_000).toLocaleString('ko-KR', { maximumFractionDigits: 1 })}${PRICE_UNIT}`;
export const krDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }) : null);
export const hostOf = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
// one line per site: per-trim pages on the same site read as one source ("configure.bmw.co.kr 공식 제원 · 페이지 12개")
export const hostLines = (urls: string[], label: string) => [...new Set(urls.map(hostOf))].map((h) => { const n = urls.filter((u) => hostOf(u) === h).length; return n > 1 ? `${h} ${label} · 페이지 ${n}개` : `${h} ${label}`; });
export const hostList = (urls: string[]) => [...new Set(urls.map(hostOf))].join(', ');
type NameParts = Pick<BrowseHub, 'brand_name' | 'brand_name_ko' | 'model_name' | 'model_name_ko' | 'generation_code'>;
export const brandLine = (hub: NameParts) => hub.brand_name_ko ?? hub.brand_name;
export const modelLine = (hub: NameParts) => `${hub.model_name_ko ?? hub.model_name}${hub.generation_code && hub.generation_code !== '현행' ? ` ${hub.generation_code}` : ''}`;
export const carName = (hub: NameParts) => `${brandLine(hub)} ${modelLine(hub)}`;

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x))];
const sortedTrims = (hub: BrowseHub): BrowseTrim[] => [...hub.kr_trims].filter((t) => typeof t.price === 'number').sort((a, b) => a.price - b.price || a.name.localeCompare(b.name, 'ko'));

export function vatLines(statuses: VatStatus[]): string[] {
  return [
    statuses.includes('INCLUDED_STATED') ? '공식 가격표에 VAT 포함이 명시된 가격' : '',
    statuses.includes('NOT_STATED') ? `${VAT_NOT_STATED_KO}: 공식 페이지가 VAT 포함 여부를 적지 않음` : '',
    '옵션·프로모션·세제 혜택 제외',
  ].filter(Boolean);
}
export const vatNote = (statuses: VatStatus[]) => (statuses.includes('NOT_STATED') ? `공식 페이지 표시 가격 · ${VAT_NOT_STATED_KO}` : '공식 가격표 기준(VAT 포함 명시) · 옵션·프로모션 제외');

// official KR prices, ascending; up to MAX_BARS_PER_CARD per card, more trims → price-1, price-2, …
export function priceCards(hub: BrowseHub): PriceCard[] {
  const trims = sortedTrims(hub);
  if (!trims.length) return [];
  const max = Math.max(...trims.map((t) => t.price));
  const parts = Math.ceil(trims.length / MAX_BARS_PER_CARD);
  const statuses = [...new Set(trims.map((t) => t.vat_status))];
  const sources = uniq(trims.map((t) => t.official_source_url));
  const range = priceRange(trims[0]!.price, trims.at(-1)!.price)!;
  return Array.from({ length: parts }, (_, k) => {
    const bars = trims.slice(k * MAX_BARS_PER_CARD, (k + 1) * MAX_BARS_PER_CARD).map((t) => ({ label: t.name, value: millionWon(t.price), frac: t.price / max, price: t.price }));
    return {
      kind: 'price' as const, id: parts === 1 ? 'price' : `price-${k + 1}`, part: k + 1, parts, name: carName(hub), brand: brandLine(hub), model: modelLine(hub),
      title: parts === 1 ? '국내 공식 가격 · 낮은 가격부터' : `국내 공식 가격 · 낮은 가격부터 (${k + 1}/${parts})`, unit: PRICE_UNIT,
      start: priceRange(trims[0]!.price, null)!,
      bars, trim_count: trims.length, range, vat_statuses: statuses, vat_lines: vatLines(statuses), vat_note: vatNote(statuses),
      sources, source_lines: hostLines(sources, '공식 가격'), verified_at: krDate(trims.map((t) => t.verified_at).sort().at(-1) ?? null),
    };
  });
}

// official KR specs as trim ranges: 4~6 values (SUMMARY_SPECS order) + 연료; null when fewer than 4 or no source
export function specCard(hub: BrowseHub): SpecCard | null {
  const trims = hub.kr_trims;
  const n = (x: number) => x.toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  const specs = SUMMARY_SPECS.map((s) => {
    const v = trims.map((t) => t.specs?.[s.key]).filter((x): x is number => typeof x === 'number');
    if (!v.length) return null;
    const lo = Math.min(...v), hi = Math.max(...v);
    return { label: s.label, detail: `${lo === hi ? n(lo) : `${n(lo)}~${n(hi)}`} ${s.unit}` };
  }).filter((x): x is Item => !!x);
  const fuels = uniq(trims.map((t) => (t.fuel ? FUEL_KO[t.fuel] ?? t.fuel : null)));
  const items = [...specs.slice(0, fuels.length ? 5 : 6), ...(fuels.length ? [{ label: '연료', detail: fuels.join(' · ') }] : [])];
  const sources = uniq(trims.map((t) => t.specs_source_url));
  if (items.length < 4 || !sources.length) return null;
  return {
    kind: 'specs', id: 'specs', name: carName(hub), brand: brandLine(hub), model: modelLine(hub), title: '국내 공식 제원 · 트림 범위', items, fuels,
    sources, source_lines: hostLines(sources, '공식 제원'), checked_at: uniq(trims.map((t) => krDate(t.specs_checked_at))).sort(),
  };
}

export const dataCards = (hub: BrowseHub): DataCard[] => [...priceCards(hub), ...(specCard(hub) ? [specCard(hub)!] : [])];
// "price" also answers for part 1 of a split ladder, so the hub can always link /cards/price.png
export function cardById(hub: BrowseHub, id: string): DataCard | null {
  if (id === 'specs') return specCard(hub);
  const prices = priceCards(hub);
  if (id === 'price') return prices[0] ?? null;
  const m = id.match(/^price-(\d+)$/);
  return m ? prices[Number(m[1]) - 1] ?? null : null;
}

export function cardText(card: DataCard): string[] {
  return card.kind === 'price'
    ? [card.name, card.title, ...card.bars.map((b) => `${b.label} ${b.value}`), ...card.vat_lines, ...card.source_lines]
    : [card.name, card.title, ...card.items.map((i) => `${i.label} ${i.detail}`), ...card.source_lines];
}
// banned-word findings (empty = clean). Trim names come from official price lists, so a hit means a data row to fix.
export function cardWording(card: DataCard): string[] {
  return cardText(card).flatMap((line) => [...(BANNED.test(line) ? [`banned wording: ${line}`] : []), ...(BANNED_AD.test(line) ? [`ad / dealer / contact wording: ${line}`] : [])]);
}

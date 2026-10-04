// S14 consensus card: a deterministic picture of a published vehicle's review consensus (CLAUDE.md rule 3, 13).
// Every number comes from the public views (v_consensus_latest, v_claim_public); no model draws or writes anything.
// Per dimension: positive / neutral / negative bar, review count and disagreement grade. No total, no rank, no winner.
import type { SupabaseClient } from '@supabase/supabase-js';
import { claimsFor, consensusFor, hubByModel, publishedContent, PUBLIC_VIEWS } from './data';
import { DIM_LABEL, GLOBAL_DIMS, GRADE_LABEL } from './labels';

export type CardRow = { dimension: string; label: string; pos: number; neu: number; neg: number; reviews: number; grade: string | null; insufficient: boolean };
export type CardData = { name: string; path: string; asOf: string; reviews: number; sources: number; countries: number; rows: CardRow[] };

export async function consensusCardData(db: SupabaseClient, brand: string, model: string): Promise<CardData | null> {
  const path = `/cars/${brand}/${model}`;
  const [content, hub] = await Promise.all([publishedContent(db, path), hubByModel(db, PUBLIC_VIEWS, brand, model)]);
  if (!content || content.page_type !== 'VEHICLE_HUB' || !hub) return null; // published review intelligence only
  const [rows, claims] = await Promise.all([consensusFor(db, PUBLIC_VIEWS, [hub.generation_slug]), claimsFor(db, PUBLIC_VIEWS, [hub.generation_slug])]);
  const global = rows.filter((r) => r.scope === 'GLOBAL');
  if (!global.length) return null;
  const byDim = new Map(global.map((r) => [r.dimension, r]));
  return {
    name: `${hub.brand_name_ko ?? hub.brand_name} ${hub.model_name_ko ?? hub.model_name} (${hub.generation_code})`,
    path,
    asOf: global.map((r) => r.as_of).sort().at(-1)!.slice(0, 10),
    reviews: Math.max(...global.map((r) => r.review_count)),
    sources: Math.max(...global.map((r) => r.source_count)),
    countries: new Set(claims.map((c) => c.country_code).filter(Boolean)).size,
    rows: GLOBAL_DIMS.filter((d) => byDim.has(d)).map((d) => {
      const r = byDim.get(d)!;
      return { dimension: d, label: DIM_LABEL[d] ?? d, pos: r.pos, neu: r.neu, neg: r.neg, reviews: r.review_count, grade: r.grade, insufficient: r.insufficient };
    }),
  };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// 1200 x (150 + 46/row + 70) SVG; colours as in the hub bars (emerald / neutral / rose)
export function consensusCardSvg(d: CardData, origin: string): string {
  const W = 1200, top = 150, rowH = 46, H = top + d.rows.length * rowH + 70, barX = 330, barW = 520;
  const font = "font-family=\"'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif\"";
  const rows = d.rows.map((r, i) => {
    const y = top + i * rowH;
    const n = r.pos + r.neu + r.neg || 1;
    const w = (v: number) => (v / n) * barW;
    const bar = r.insufficient
      ? `<rect x="${barX}" y="${y + 8}" width="${barW}" height="20" rx="3" fill="#f1f1ef"/><text x="${barX + 10}" y="${y + 23}" font-size="15" fill="#6b6e76" ${font}>리뷰 부족</text>`
      : `<rect x="${barX}" y="${y + 8}" width="${w(r.pos)}" height="20" fill="#059669"/><rect x="${barX + w(r.pos)}" y="${y + 8}" width="${w(r.neu)}" height="20" fill="#a3a3a3"/><rect x="${barX + w(r.pos) + w(r.neu)}" y="${y + 8}" width="${w(r.neg)}" height="20" fill="#e11d48"/>`;
    return `<g data-dim="${r.dimension}"><text x="60" y="${y + 24}" font-size="20" fill="#111214" ${font}>${esc(r.label)}</text>${bar}`
      + `<text x="${barX + barW + 20}" y="${y + 24}" font-size="17" fill="#3d4148" ${font}>+${r.pos} · ${r.neu} · −${r.neg} (${r.reviews}편)</text>`
      + `<text x="${W - 60}" y="${y + 24}" font-size="17" text-anchor="end" fill="#3d4148" ${font}>${r.insufficient ? '' : esc(GRADE_LABEL[r.grade ?? ''] ?? '')}</text></g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-consensus-card>`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + `<text x="60" y="64" font-size="34" font-weight="700" fill="#111214" ${font}>${esc(d.name)} · 리뷰 합의</text>`
    + `<text x="60" y="104" font-size="18" fill="#3d4148" ${font} data-summary>리뷰 ${d.reviews}편 · 출처 ${d.sources}곳 · ${d.countries}개국 · 기준일 ${d.asOf} · 항목별 긍정·중립·부정 리뷰 수</text>`
    + rows
    + `<text x="60" y="${H - 28}" font-size="16" fill="#6b6e76" ${font}>근거: ${esc(origin.replace(/^https?:\/\//, ''))}${esc(d.path)} · carlens</text></svg>`;
}

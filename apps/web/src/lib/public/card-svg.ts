// S15 data card layout + SVG: one deterministic list of primitives per (card, size), rendered as an SVG string here and
// as positioned boxes by the PNG route (next/og). Same data in → same output. No photo, no motion, no model.
//   card: 1080×1350 (4:5)   og: 1200×630 (link preview)
import type { DataCard } from './card-data';

export type Size = 'card' | 'og';
export const DIMS: Record<Size, { w: number; h: number }> = { card: { w: 1080, h: 1350 }, og: { w: 1200, h: 630 } };
export type Prim =
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill: string; rx?: number }
  | { t: 'text'; x: number; y: number; size: number; weight: 400 | 700; fill: string; text: string; anchor?: 'start' | 'end' };
export type Layout = { w: number; h: number; bg: string; prims: Prim[] };

const INK = '#111214', INK2 = '#3d4148', MUTED = '#6b6e76', LINE = '#e3e4e1', BAR = '#111214', TRACK = '#ececea', BG = '#f5f5f3';
export const ellipsis = (s: string, max: number) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s);

export function layoutCard(card: DataCard, size: Size, host: string): Layout {
  const { w, h } = DIMS[size];
  const P: Prim[] = [];
  const text = (x: number, y: number, sz: number, weight: 400 | 700, fill: string, t: string, anchor: 'start' | 'end' = 'start') => P.push({ t: 'text', x, y, size: sz, weight, fill, text: t, anchor });
  const rect = (x: number, y: number, rw: number, rh: number, fill: string, rx = 0) => P.push({ t: 'rect', x, y, w: rw, h: rh, fill, rx });
  const m = size === 'card' ? 72 : 60;
  const right = w - m;
  // footer: source lines + check date above the fixed "출처: carlens" line; footerTop is where the body must end
  const footerTop = (lines: number) => h - m - (lines - 1) * (size === 'card' ? 36 : 27) - (size === 'card' ? 48 : 34) - (size === 'card' ? 30 : 22);
  const footer = (lines: string[]) => {
    const fs = size === 'card' ? 24 : 18, pitch = fs * 1.5;
    const y0 = h - m - (lines.length - 1) * pitch - (size === 'card' ? 48 : 34);
    lines.forEach((l, k) => text(m, y0 + k * pitch, fs, 400, MUTED, l));
    text(m, h - m + (size === 'card' ? 0 : 6), size === 'card' ? 26 : 20, 700, INK, `출처: carlens · ${host}`);
  };
  // header
  text(m, size === 'card' ? 140 : 84, size === 'card' ? 56 : 42, 700, INK, ellipsis(card.name, size === 'card' ? 22 : 30));
  text(m, size === 'card' ? 196 : 124, size === 'card' ? 30 : 22, 400, INK2, card.title);
  rect(m, size === 'card' ? 222 : 144, w - 2 * m, 2, LINE);

  if (card.kind === 'price') {
    const n = card.bars.length;
    const top = size === 'card' ? 300 : 192;
    const vatBlock = size === 'card' ? card.vat_lines.length * 36 + 24 : 24 + 10; // og: one VAT line
    const avail = footerTop(card.source_lines.length + 1) - top - vatBlock;
    const pitch = size === 'card' ? Math.min(100, Math.floor(avail / Math.max(n, 1))) : Math.min(50, Math.floor(avail / Math.max(n, 1)));
    const labelSz = size === 'card' ? 28 : 18, valueSz = size === 'card' ? 30 : 20, barH = size === 'card' ? 22 : 14;
    const valueW = size === 'card' ? 230 : 170;
    text(m, top - (size === 'card' ? 40 : 26), size === 'card' ? 24 : 16, 400, MUTED, `단위: ${card.unit} · 트림 ${card.trim_count}개 · ${card.range}`);
    card.bars.forEach((b, k) => {
      const y = top + k * pitch;
      if (size === 'card') {
        text(m, y, labelSz, 400, INK, ellipsis(b.label, 30));
        rect(m, y + 14, w - 2 * m - valueW, barH, TRACK, barH / 2);
        rect(m, y + 14, Math.max(barH, (w - 2 * m - valueW) * b.frac), barH, BAR, barH / 2);
        text(right, y + 14 + barH - 2, valueSz, 400, INK, b.value, 'end');
      } else {
        const labelW = 340, bx = m + labelW + 20, bw = w - m - valueW - bx;
        text(m, y + barH, labelSz, 400, INK, ellipsis(b.label, 24));
        rect(bx, y, bw, barH, TRACK, barH / 2);
        rect(bx, y, Math.max(barH, bw * b.frac), barH, BAR, barH / 2);
        text(right, y + barH, valueSz, 400, INK, b.value, 'end');
      }
    });
    const vy = top + n * pitch + (size === 'card' ? 24 : 10);
    if (size === 'card') card.vat_lines.forEach((l, k) => text(m, vy + k * 36, 24, k === 0 ? 700 : 400, INK2, l));
    else text(m, vy + 16, 16, 700, INK2, card.vat_note);
    footer([...card.source_lines, `가격 확인일 ${card.verified_at ?? '미기록'}`]);
  } else {
    const top = size === 'card' ? 300 : 190;
    const avail = footerTop(card.source_lines.length + 1) - top;
    const pitch = size === 'card' ? Math.min(96, Math.floor(avail / Math.max(card.items.length, 1))) : Math.min(56, Math.floor(avail / Math.max(card.items.length, 1)));
    const sz = size === 'card' ? 34 : 22;
    text(m, top - (size === 'card' ? 40 : 26), size === 'card' ? 24 : 16, 400, MUTED, '표기 기준은 브랜드 공식 자료 그대로');
    card.items.forEach((it, k) => {
      const y = top + k * pitch;
      text(m, y, sz, 700, INK, it.label);
      text(right, y, sz, 400, INK, ellipsis(it.detail, size === 'card' ? 26 : 30), 'end');
      rect(m, y + (size === 'card' ? 22 : 14), w - 2 * m, 2, LINE);
    });
    footer([...card.source_lines, `제원 확인일 ${card.checked_at.join(', ') || '미기록'}`]);
  }
  return { w, h, bg: BG, prims: P };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const FONT = `font-family="'Noto Sans KR','Noto Sans CJK KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif"`;

export function cardSvg(card: DataCard, size: Size, host: string): string {
  const l = layoutCard(card, size, host);
  const body = l.prims.map((p) => p.t === 'rect'
    ? `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="${p.fill}"${p.rx ? ` rx="${p.rx}"` : ''}/>`
    : `<text x="${p.x}" y="${p.y}" font-size="${p.size}" font-weight="${p.weight}" fill="${p.fill}"${p.anchor === 'end' ? ' text-anchor="end"' : ''} ${FONT}>${esc(p.text)}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${l.w}" height="${l.h}" viewBox="0 0 ${l.w} ${l.h}" data-data-card="${card.id}" data-size="${size}"><rect width="${l.w}" height="${l.h}" fill="${l.bg}"/>${body}</svg>`;
}

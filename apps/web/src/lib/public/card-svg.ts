// S15 data card layout + SVG (minimal, black on white): one deterministic list of primitives per (card, size), rendered
// as an SVG string here and as positioned boxes by the PNG route (next/og). Same data in → same output. No photo, no
// motion, no model. Long names shrink the type size instead of being cut.
//   card: 1080×1350 (4:5)   og: 1200×630 (link preview)
import type { DataCard } from './card-data';

export type Size = 'card' | 'og';
export const DIMS: Record<Size, { w: number; h: number }> = { card: { w: 1080, h: 1350 }, og: { w: 1200, h: 630 } };
export type Prim =
  | { t: 'rect'; x: number; y: number; w: number; h: number; fill: string; rx?: number }
  | { t: 'text'; x: number; y: number; size: number; weight: 400 | 700; fill: string; text: string; anchor?: 'start' | 'end' };
export type Layout = { w: number; h: number; bg: string; prims: Prim[] };

const INK = '#111111', MUTED = '#6f6f6f', LINE = '#d9d9d9', TRACK = '#ededed', PAPER = '#ffffff';
export const ellipsis = (s: string, max: number) => (s.length > max ? `${s.slice(0, Math.max(1, max - 1))}…` : s);
// estimated text width in em (CJK 1.0, Latin/digits 0.56, narrow punctuation 0.3) — enough to pick a size that fits
export const textEm = (s: string) => [...s].reduce((w, ch) => w + (/[ᄀ-ᇿ㄰-㆏가-힯一-鿿぀-ヿ＀-￯]/.test(ch) ? 1 : /[A-Z]/.test(ch) ? 0.7 : /[0-9]/.test(ch) ? 0.6 : /[ .,:;'"|()\-·~]/.test(ch) ? 0.32 : 0.56), 0);
export const fitSize = (s: string, size: number, maxWidth: number, min = 24) => Math.max(min, Math.min(size, Math.floor(maxWidth / Math.max(textEm(s), 0.1))));

export function layoutCard(card: DataCard, size: Size, host: string): Layout {
  const { w, h } = DIMS[size];
  const P: Prim[] = [];
  const text = (x: number, y: number, sz: number, weight: 400 | 700, fill: string, t: string, anchor: 'start' | 'end' = 'start') => P.push({ t: 'text', x, y, size: sz, weight, fill, text: t, anchor });
  const rect = (x: number, y: number, rw: number, rh: number, fill: string, rx = 0) => P.push({ t: 'rect', x, y, w: rw, h: rh, fill, rx });
  const m = size === 'card' ? 72 : 60;
  const right = w - m;
  const inner = w - 2 * m;

  // footer band: black, white type — the identity of every card (출처 · 확인일 · carlens)
  const bandH = size === 'card' ? 150 : 86;
  const bandTop = h - bandH;
  const footer = (lines: string[]) => {
    rect(0, bandTop, w, bandH, INK);
    if (size === 'card') {
      text(m, bandTop + 58, 26, 700, PAPER, `출처: carlens · ${host}`);
      text(m, bandTop + 100, 22, 400, '#bdbdbd', lines.join('  ·  '));
    } else {
      text(m, bandTop + 36, 20, 700, PAPER, `출처: carlens · ${host}`);
      text(m, bandTop + 64, 16, 400, '#bdbdbd', lines.join('  ·  '));
    }
  };

  if (size === 'card') {
    // masthead
    text(m, 108, 22, 700, INK, 'carlens');
    text(right, 108, 22, 400, MUTED, card.title, 'end');
    rect(m, 128, inner, 2, INK);
    // name: brand small, model large (shrinks to fit)
    text(m, 196, 28, 400, MUTED, card.brand);
    const modelSz = fitSize(card.model, 92, inner, 40);
    text(m, 196 + modelSz + 12, modelSz, 700, INK, card.model);
    const afterName = 196 + modelSz + 12;

    if (card.kind === 'price') {
      // hero: lowest official price, then the range
      const heroY = afterName + 150;
      const heroSz = fitSize(card.start, 116, inner, 48);
      text(m, heroY, heroSz, 700, INK, card.start);
      text(m, heroY + 54, 30, 400, MUTED, `${card.range} · 트림 ${card.trim_count}개`);
      rect(m, heroY + 86, inner, 6, INK);
      // bars: label left, value right, thin bar below
      const n = card.bars.length;
      const top = heroY + 140;
      const vatH = 52;
      const avail = bandTop - 48 - vatH - top;
      const pitch = Math.min(66, Math.floor(avail / Math.max(n, 1)));
      card.bars.forEach((b, k) => {
        const y = top + k * pitch;
        text(m, y, 24, 400, INK, ellipsis(b.label, 34));
        text(right, y, 24, 700, INK, b.value, 'end');
        rect(m, y + 12, inner, 6, TRACK, 3);
        rect(m, y + 12, Math.max(6, inner * b.frac), 6, INK, 3);
      });
      const vy = top + n * pitch + 8;
      text(m, vy, 22, 700, INK, card.vat_lines[0] ?? '');
      text(m, vy + 30, 20, 400, MUTED, card.vat_lines.slice(1).join(' · '));
      footer([...card.source_lines, `가격 확인일 ${card.verified_at ?? '미기록'}`]);
    } else {
      // specs: 2 × 3 grid of big values with small labels
      const top = afterName + 110;
      rect(m, top - 40, inner, 6, INK);
      const cols = 2, colW = inner / cols, rowH = Math.min(190, Math.floor((bandTop - 60 - top) / Math.ceil(card.items.length / cols)));
      card.items.forEach((it, k) => {
        const cx = m + (k % cols) * colW, cy = top + Math.floor(k / cols) * rowH;
        text(cx, cy + 30, 22, 400, MUTED, it.label);
        text(cx, cy + 30 + fitSize(it.detail, 54, colW - 32, 28) + 12, fitSize(it.detail, 54, colW - 32, 28), 700, INK, it.detail);
        rect(cx, cy + rowH - 18, colW - 32, 2, LINE);
      });
      text(m, bandTop - 24, 20, 400, MUTED, '표기 기준은 브랜드 공식 자료 그대로 · 값은 트림 범위');
      footer([...card.source_lines, `제원 확인일 ${card.checked_at.join(', ') || '미기록'}`]);
    }
  } else {
    // og: left column name + hero, right column list
    const colL = m, colR = 640, colRW = right - colR;
    text(colL, 80, 18, 700, INK, 'carlens');
    text(right, 80, 18, 400, MUTED, card.title, 'end');
    rect(colL, 96, inner, 2, INK);
    text(colL, 160, 22, 400, MUTED, card.brand);
    const modelSz = fitSize(card.model, 60, colR - colL - 60, 30);
    text(colL, 160 + modelSz + 8, modelSz, 700, INK, card.model);
    if (card.kind === 'price') {
      const heroSz = fitSize(card.start, 72, colR - colL - 40, 36);
      text(colL, 390, heroSz, 700, INK, card.start);
      text(colL, 430, 20, 400, MUTED, `${card.range} · 트림 ${card.trim_count}개`);
      text(colL, 470, 17, 700, INK, card.vat_lines[0] ?? '');
      const n = card.bars.length, top = 150, pitch = Math.min(46, Math.floor((bandTop - 40 - top) / Math.max(n, 1)));
      card.bars.forEach((b, k) => {
        const y = top + k * pitch;
        text(colR, y, 17, 400, INK, ellipsis(b.label, 24));
        text(right, y, 17, 700, INK, b.value, 'end');
        rect(colR, y + 9, colRW, 4, TRACK, 2);
        rect(colR, y + 9, Math.max(4, colRW * b.frac), 4, INK, 2);
      });
      footer([...card.source_lines, `가격 확인일 ${card.verified_at ?? '미기록'}`]);
    } else {
      text(colL, 400, 17, 400, MUTED, '표기 기준은 브랜드 공식 자료 그대로');
      text(colL, 430, 17, 400, MUTED, '값은 트림 범위');
      const cols = 2, colW = colRW / cols, top = 140, rowH = Math.min(120, Math.floor((bandTop - 30 - top) / Math.ceil(card.items.length / cols)));
      card.items.forEach((it, k) => {
        const cx = colR + (k % cols) * colW, cy = top + Math.floor(k / cols) * rowH;
        text(cx, cy + 18, 15, 400, MUTED, it.label);
        const vs = fitSize(it.detail, 30, colW - 24, 18);
        text(cx, cy + 18 + vs + 8, vs, 700, INK, it.detail);
        rect(cx, cy + rowH - 12, colW - 24, 2, LINE);
      });
      footer([...card.source_lines, `제원 확인일 ${card.checked_at.join(', ') || '미기록'}`]);
    }
  }
  return { w, h, bg: PAPER, prims: P };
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

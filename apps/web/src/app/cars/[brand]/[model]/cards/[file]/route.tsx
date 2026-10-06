// GET /cars/{brand}/{model}/cards/{price|price-N|specs}.{png|svg}[?size=og] — S15 data cards drawn by the server from
// v_browse_hub only (00 D-82 · D-83 · D-90 · D-93). 1080×1350 by default, 1200×630 with ?size=og. Listed generations
// only; a card with no data is 404. Deterministic: same view data → same SVG. PNG needs the Korean font (og-fonts);
// when it cannot be loaded the request is redirected to the SVG. Not indexable (X-Robots-Tag noindex).
import { ImageResponse } from 'next/og';
import { anonClient } from '@/lib/public/data';
import { browseHubByModel } from '@/lib/public/browse';
import { cardById, cardWording } from '@/lib/public/card-data';
import { cardSvg, DIMS, layoutCard, type Size } from '@/lib/public/card-svg';
import { loadFonts } from '@/lib/public/og-fonts';

export const runtime = 'nodejs';
export const revalidate = 3600;

const HEADERS = { 'cache-control': 'public, max-age=600, s-maxage=3600', 'X-Robots-Tag': 'noindex' };
const notFound = () => new Response('not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });

export async function GET(req: Request, ctx: { params: Promise<{ brand: string; model: string; file: string }> }) {
  const { brand, model, file } = await ctx.params;
  const m = file.match(/^(price(?:-\d+)?|specs)\.(png|svg)$/);
  if (!m) return notFound();
  const [, id, ext] = m as [string, string, 'png' | 'svg'];
  const url = new URL(req.url);
  const size: Size = url.searchParams.get('size') === 'og' ? 'og' : 'card';
  const hub = await browseHubByModel(anonClient(), brand, model);
  const card = hub ? cardById(hub, id) : null;
  if (!card) return notFound();
  const bad = cardWording(card);
  if (bad.length) { console.error(`data card ${brand}/${model}/${id}: ${bad.join('; ')}`); return notFound(); }
  const host = `${url.host}/cars/${brand}/${model}`;
  if (ext === 'svg') return new Response(cardSvg(card, size, host), { headers: { ...HEADERS, 'content-type': 'image/svg+xml; charset=utf-8' } });
  const fonts = await loadFonts();
  if (!fonts) return Response.redirect(new URL(`/cars/${brand}/${model}/cards/${id}.svg${size === 'og' ? '?size=og' : ''}`, req.url), 302);
  const l = layoutCard(card, size, host);
  const { w, h } = DIMS[size];
  return new ImageResponse(
    (
      <div style={{ width: w, height: h, display: 'flex', position: 'relative', background: l.bg, fontFamily: 'Noto Sans KR', color: '#111214' }}>
        {l.prims.map((p, k) => p.t === 'rect'
          ? <div key={k} style={{ position: 'absolute', left: p.x, top: p.y, width: p.w, height: p.h, background: p.fill, borderRadius: p.rx ?? 0 }} />
          : <div key={k} style={{ position: 'absolute', top: p.y - p.size * 0.95, ...(p.anchor === 'end' ? { right: w - p.x } : { left: p.x }), fontSize: p.size, fontWeight: p.weight, color: p.fill, whiteSpace: 'nowrap', lineHeight: 1.1 }}>{p.text}</div>)}
      </div>
    ),
    { width: w, height: h, fonts, headers: HEADERS },
  );
}

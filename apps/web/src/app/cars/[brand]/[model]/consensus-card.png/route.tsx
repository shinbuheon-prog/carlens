// GET /cars/{brand}/{model}/consensus-card.png — the consensus card as PNG for sharing (social previews take no SVG).
// Same data and layout rules as the SVG (lib/public/consensus-card): numbers from public views only, no total/rank.
// Korean text needs a font: Noto Sans KR (SIL OFL) is fetched once from Google Fonts and cached in memory; if that
// fails the request falls back to the SVG.
import { ImageResponse } from 'next/og';
import { anonClient } from '@/lib/public/data';
import { consensusCardData } from '@/lib/public/consensus-card';
import { GRADE_LABEL } from '@/lib/public/labels';

export const runtime = 'nodejs';
export const revalidate = 3600;

let fonts: { name: string; data: ArrayBuffer; weight: 400 | 700 }[] | null = null;
async function loadFonts() {
  if (fonts) return fonts;
  try {
    // an old user agent makes Google Fonts answer with TTF, which the renderer reads (it does not read WOFF2)
    const css = await (await fetch('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700', { headers: { 'user-agent': 'Mozilla/4.0' }, signal: AbortSignal.timeout(4000) })).text();
    const urls = [...css.matchAll(/font-weight:\s*(\d+);[\s\S]*?url\((https:[^)]+)\)/g)].map((m) => ({ w: Number(m[1]) as 400 | 700, u: m[2]! }));
    if (!urls.length) return null;
    fonts = await Promise.all(urls.slice(0, 2).map(async ({ w, u }) => ({ name: 'Noto Sans KR', weight: w, data: await (await fetch(u, { signal: AbortSignal.timeout(8000) })).arrayBuffer() })));
    return fonts;
  } catch { return null; }
}

export async function GET(req: Request, ctx: { params: Promise<{ brand: string; model: string }> }) {
  const { brand, model } = await ctx.params;
  const d = await consensusCardData(anonClient(), brand, model);
  if (!d) return new Response('not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const f = await loadFonts();
  if (!f) return Response.redirect(new URL(`/cars/${brand}/${model}/consensus-card.svg`, req.url), 302);
  const host = new URL(req.url).host;
  const H = 150 + d.rows.length * 46 + 70;
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: H, display: 'flex', flexDirection: 'column', background: '#fff', padding: '40px 60px', fontFamily: 'Noto Sans KR', color: '#111214' }}>
        <div style={{ fontSize: 34, fontWeight: 700 }}>{`${d.name} · 리뷰 합의`}</div>
        <div style={{ fontSize: 18, color: '#3d4148', marginTop: 8, marginBottom: 20 }}>{`리뷰 ${d.reviews}편 · 출처 ${d.sources}곳 · ${d.countries}개국 · 기준일 ${d.asOf} · 항목별 긍정·중립·부정 리뷰 수`}</div>
        {d.rows.map((r) => {
          const n = r.pos + r.neu + r.neg || 1;
          return (
            <div key={r.dimension} style={{ display: 'flex', alignItems: 'center', height: 46, fontSize: 18 }}>
              <div style={{ width: 270 }}>{r.label}</div>
              {r.insufficient
                ? <div style={{ width: 520, height: 20, background: '#f1f1ef', fontSize: 15, color: '#6b6e76', paddingLeft: 10, display: 'flex', alignItems: 'center' }}>리뷰 부족</div>
                : <div style={{ width: 520, height: 20, display: 'flex' }}>
                    <div style={{ width: (r.pos / n) * 520, background: '#059669' }} />
                    <div style={{ width: (r.neu / n) * 520, background: '#a3a3a3' }} />
                    <div style={{ width: (r.neg / n) * 520, background: '#e11d48' }} />
                  </div>}
              <div style={{ marginLeft: 20, width: 200, fontSize: 17, color: '#3d4148' }}>{`+${r.pos} · ${r.neu} · −${r.neg} (${r.reviews}편)`}</div>
              <div style={{ flex: 1, textAlign: 'right', fontSize: 17, color: '#3d4148', display: 'flex', justifyContent: 'flex-end' }}>{r.insufficient ? '' : GRADE_LABEL[r.grade ?? ''] ?? ''}</div>
            </div>
          );
        })}
        <div style={{ marginTop: 'auto', fontSize: 16, color: '#6b6e76' }}>{`근거: ${host}${d.path} · carlens`}</div>
      </div>
    ),
    { width: 1200, height: H, fonts: f, headers: { 'cache-control': 'public, max-age=600, s-maxage=3600', 'X-Robots-Tag': 'noindex' } },
  );
}

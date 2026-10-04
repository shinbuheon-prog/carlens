// GET /cars/{brand}/{model}/share-card.png — share preview for a listed browse hub (1200×630). Only listed, verified
// data: brand, model and generation, the KR official price range, trim count and a generic body silhouette (00 D-83:
// illustration, not a photo of the car). No score, rank or recommendation. Hubs with PUBLISHED review intelligence use
// the consensus card instead (page metadata picks it).
import { ImageResponse } from 'next/og';
import { BodySilhouette } from '@/components/browse/body-silhouette';
import { anonClient } from '@/lib/public/data';
import { BODY_KO, browseHubByModel, priceRange, VAT_NOT_STATED_KO } from '@/lib/public/browse';
import { loadFonts } from '@/lib/public/og-fonts';

export const runtime = 'nodejs';
export const revalidate = 3600;

export async function GET(req: Request, ctx: { params: Promise<{ brand: string; model: string }> }) {
  const { brand, model } = await ctx.params;
  const hub = await browseHubByModel(anonClient(), brand, model);
  const f = hub ? await loadFonts() : null;
  if (!hub || !f) return new Response('not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const t = hub.kr_trims;
  const range = priceRange(t[0]?.price ?? null, t.at(-1)?.price ?? null);
  const body = hub.body_type ? BODY_KO[hub.body_type] ?? hub.body_type : null;
  const meta = [hub.segment_name_ko, body && !hub.segment_name_ko?.includes(body) ? body : null, t.length ? `국내 트림 ${t.length}` : null].filter(Boolean).join(' · ');
  const host = new URL(req.url).host;
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: 'flex', flexDirection: 'column', background: '#f5f5f3', padding: '56px 72px', fontFamily: 'Noto Sans KR', color: '#111214' }}>
        <div style={{ fontSize: 28, color: '#6b6e76' }}>{hub.brand_name_ko ?? hub.brand_name}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 18, marginTop: 4 }}>
          <div style={{ fontSize: 68, fontWeight: 700 }}>{hub.model_name_ko ?? hub.model_name}</div>
          {hub.generation_code !== '현행' ? <div style={{ fontSize: 36, color: '#6b6e76' }}>{hub.generation_code}</div> : null}
        </div>
        <div style={{ fontSize: 44, fontWeight: 700, marginTop: 12 }}>{range ?? '가격 확인 전'}</div>
        <div style={{ fontSize: 24, color: '#3d4148', marginTop: 8 }}>{[meta, t.some((r) => r.vat_status === 'NOT_STATED') ? `공식 표시 가격 · ${VAT_NOT_STATED_KO}` : '공식 가격표 기준'].filter(Boolean).join(' · ')}</div>
        <div style={{ display: 'flex', position: 'absolute', right: 56, bottom: 70 }}>
          <BodySilhouette body={hub.body_type} width={520} palette={{ line: '#d9dad6', sil: '#e7e8ea', ink: '#3d4148', bg: '#f5f5f3', muted: '#6b6e76' }} />
        </div>
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', fontSize: 20, color: '#6b6e76' }}>
          <div>차체 일러스트 · 실제 차량 사진 아님</div>
          <div style={{ marginTop: 4, color: '#111214', fontWeight: 700 }}>{`carlens · ${host}/cars/${brand}/${model}`}</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: f, headers: { 'cache-control': 'public, max-age=600, s-maxage=3600', 'X-Robots-Tag': 'noindex' } },
  );
}

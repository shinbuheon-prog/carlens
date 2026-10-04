// GET /discover/share-card.png — share preview for /discover (1200×630): what the site holds, counted from the listed
// cards (same floors as the on-page proof, D-96). No car is singled out, nothing is ranked.
import { ImageResponse } from 'next/og';
import { BodySilhouette } from '@/components/browse/body-silhouette';
import { anonClient } from '@/lib/public/data';
import { discoverCards } from '@/lib/public/browse';
import { loadFonts } from '@/lib/public/og-fonts';

export const runtime = 'nodejs';
export const revalidate = 3600;

export async function GET() {
  const [cards, f] = await Promise.all([discoverCards(anonClient()).catch(() => []), loadFonts()]);
  if (!f) return new Response('not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  const brands = new Set(cards.map((c) => c.brand_slug)).size;
  const trims = cards.reduce((n, c) => n + (c.priced_trim_count ?? 0), 0);
  const line = cards.length ? `${brands}개 브랜드 · ${cards.length}개 차종${trims ? ` · 국내 트림 ${trims}개 공식 가격` : ''}` : '수입차를 브랜드·차체·가격대로 둘러보세요';
  const pal = { line: '#d9dad6', sil: '#e7e8ea', ink: '#3d4148', bg: '#f5f5f3', muted: '#6b6e76' };
  return new ImageResponse(
    (
      <div style={{ width: 1200, height: 630, display: 'flex', flexDirection: 'column', background: '#f5f5f3', padding: '64px 72px', fontFamily: 'Noto Sans KR', color: '#111214' }}>
        <div style={{ fontSize: 40, fontWeight: 700 }}>carlens</div>
        <div style={{ fontSize: 64, fontWeight: 700, marginTop: 28 }}>오늘은 어떤 차를 구경할까요?</div>
        <div style={{ fontSize: 30, color: '#3d4148', marginTop: 16 }}>{line}</div>
        <div style={{ fontSize: 24, color: '#6b6e76', marginTop: 8 }}>공식 가격 · 출처를 밝힌 사진 · 해외·국내 리뷰 분석</div>
        <div style={{ display: 'flex', gap: 24, marginTop: 'auto' }}>
          {['SEDAN', 'SUV', 'COUPE'].map((b) => <BodySilhouette key={b} body={b} width={320} palette={pal} />)}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: f, headers: { 'cache-control': 'public, max-age=600, s-maxage=3600', 'X-Robots-Tag': 'noindex' } },
  );
}

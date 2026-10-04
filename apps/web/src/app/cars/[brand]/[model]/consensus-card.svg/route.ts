// GET /cars/{brand}/{model}/consensus-card.svg — S14 consensus card (deterministic, numbers from public views only).
// Published review intelligence only; 404 otherwise. Not an indexable page (X-Robots-Tag noindex).
import { anonClient } from '@/lib/public/data';
import { consensusCardData, consensusCardSvg } from '@/lib/public/consensus-card';

export const revalidate = 3600;

export async function GET(req: Request, ctx: { params: Promise<{ brand: string; model: string }> }) {
  const { brand, model } = await ctx.params;
  const d = await consensusCardData(anonClient(), brand, model);
  if (!d) return new Response('not found', { status: 404, headers: { 'X-Robots-Tag': 'noindex' } });
  return new Response(consensusCardSvg(d, new URL(req.url).origin), {
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=3600', 'X-Robots-Tag': 'noindex' },
  });
}

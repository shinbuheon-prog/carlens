// GET /api/v1/generations/{slug}/consensus — latest GLOBAL / KR_APPLICABLE rows from v_consensus_latest (03 §2, G6).
import { NextResponse } from 'next/server';
import { apiError } from '@/lib/http';
import { anonClient } from '@/lib/public/data';

export const revalidate = 3600;

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const { data, error } = await anonClient().from('v_consensus_latest')
    .select('generation_slug,dimension,scope,as_of,review_count,pos,neu,neg,disagreement_index,grade,insufficient,source_count,algorithm_version')
    .eq('generation_slug', slug).order('scope').order('dimension');
  if (error) return apiError(500, 'DB_ERROR', error.message);
  if (!data?.length) return apiError(404, 'NOT_FOUND', `no published consensus for ${slug}`);
  return NextResponse.json({ generation: slug, consensus: data });
}

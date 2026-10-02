// GET /api/v1/claims/{id}/evidence — public evidence for one APPROVED claim from v_claim_public (03 §2, G6).
// The view has no original_excerpt / excerpt (05 §1): only paraphrase, source, reviewed trim, mapping, locator, link.
import { NextResponse } from 'next/server';
import { apiError } from '@/lib/http';
import { anonClient } from '@/lib/public/data';

export const revalidate = 3600;
const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return apiError(422, 'VALIDATION_FAILED', 'id must be a UUID');
  const { data, error } = await anonClient().from('v_claim_public')
    .select('claim_id,generation_slug,dimension,polarity,claim_type,paraphrase_ko,review_market_code,reviewed_trim_name,mapping_equivalence,locator_type,locator_value,evidence_url,source_type,publisher,country_code,published_at,canonical_url')
    .eq('claim_id', id);
  if (error) return apiError(500, 'DB_ERROR', error.message);
  if (!data?.length) return apiError(404, 'NOT_FOUND', 'no public claim with this id');
  const [first] = data;
  return NextResponse.json({
    claim_id: first!.claim_id, generation: first!.generation_slug, dimension: first!.dimension, polarity: first!.polarity, claim_type: first!.claim_type,
    paraphrase_ko: first!.paraphrase_ko, reviewed_trim: first!.reviewed_trim_name, review_market: first!.review_market_code, mapping_equivalence: first!.mapping_equivalence,
    evidence: data.map((e) => ({ locator_type: e.locator_type, locator_value: e.locator_value, url: e.evidence_url ?? e.canonical_url, source_type: e.source_type, publisher: e.publisher, country: e.country_code, published_at: e.published_at })),
  });
}

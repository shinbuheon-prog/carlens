// Public page data (CLAUDE.md rule 6, G6): only v_* views. Published pages read the anon views with the anon key;
// a verified preview (lib/preview) reads the v_*_preview twins with the service client (C-06). Same shapes either way.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publicEnv } from '../db/env';

export type Views = { consensus: string; hub: string; compare: string; claims: string; deltas: string };
export const PUBLIC_VIEWS: Views = { consensus: 'v_consensus_latest', hub: 'v_vehicle_hub', compare: 'v_compare', claims: 'v_claim_public', deltas: 'v_trim_deltas' };
export const PREVIEW_VIEWS: Views = { consensus: 'v_consensus_latest_preview', hub: 'v_vehicle_hub_preview', compare: 'v_compare_preview', claims: 'v_claim_public_preview', deltas: 'v_trim_deltas_preview' };

// anon key, no cookies: safe for ISR pages and public API routes
export function anonClient(): SupabaseClient {
  const { url, anonKey } = publicEnv();
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export type ConsensusRow = {
  generation_slug: string; dimension: string; scope: 'GLOBAL' | 'KR_APPLICABLE'; as_of: string; review_count: number; pos: number; neu: number; neg: number;
  disagreement_index: number | null; grade: 'AGREEMENT' | 'SOME_DISAGREEMENT' | 'DISAGREEMENT' | null; insufficient: boolean; source_count: number;
  trim_split: { trim_id: string; pos: number; neu: number; neg: number }[] | null;
};
export type KrTrim = { trim_id: string; name: string; powertrain: { fuel?: string } | null; drivetrain: string | null; price: number | null; currency: string | null; valid_from: string | null; verified_at: string | null; official_source_url: string | null };
export type Hub = {
  generation_id: string; generation_slug: string; generation_code: string; kr_launch_date: string | null; brand_slug: string; brand_name: string; brand_name_ko: string | null;
  model_slug: string; model_name: string; model_name_ko: string | null; segment_code: string | null; kr_trims: KrTrim[]; competitor_slugs: string[];
};
export type PublicClaim = {
  claim_id: string; generation_slug: string; dimension: string; polarity: 'POS' | 'NEU' | 'NEG' | null; claim_type: string; paraphrase_ko: string;
  review_market_code: string | null; reviewed_trim_name: string | null; mapping_equivalence: string | null; locator_type: string; locator_value: string;
  publisher: string | null; country_code: string | null; published_at: string | null; canonical_url: string; source_type: string;
};
export type TrimDelta = { generation_slug: string; review_trim_name: string; review_market_code: string; kr_trim_name: string; equivalence: string; delta_notes: string | null };

async function rows<T>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>, what: string): Promise<T[]> {
  const { data, error } = await p;
  if (error) throw new Error(`${what}: ${error.message}`);
  return (data ?? []) as T[];
}

export async function hubByModel(db: SupabaseClient, v: Views, brand: string, model: string): Promise<Hub | null> {
  const r = await rows<Hub>(db.from(v.hub).select('generation_id,generation_slug,generation_code,kr_launch_date,brand_slug,brand_name,brand_name_ko,model_slug,model_name,model_name_ko,segment_code,kr_trims,competitor_slugs').eq('brand_slug', brand).eq('model_slug', model).order('generation_slug'), 'hub');
  return r[0] ?? null;
}
export async function hubsByGeneration(db: SupabaseClient, v: Views, slugs: string[]): Promise<Hub[]> {
  return rows<Hub>(db.from(v.hub).select('generation_id,generation_slug,generation_code,kr_launch_date,brand_slug,brand_name,brand_name_ko,model_slug,model_name,model_name_ko,segment_code,kr_trims,competitor_slugs').in('generation_slug', slugs), 'hub');
}
export async function consensusFor(db: SupabaseClient, v: Views, slugs: string[]): Promise<ConsensusRow[]> {
  return rows<ConsensusRow>(db.from(v.consensus).select('generation_slug,dimension,scope,as_of,review_count,pos,neu,neg,disagreement_index,grade,insufficient,source_count,trim_split').in('generation_slug', slugs), 'consensus');
}
export async function claimsFor(db: SupabaseClient, v: Views, slugs: string[]): Promise<PublicClaim[]> {
  return rows<PublicClaim>(db.from(v.claims).select('claim_id,generation_slug,dimension,polarity,claim_type,paraphrase_ko,review_market_code,reviewed_trim_name,mapping_equivalence,locator_type,locator_value,publisher,country_code,published_at,canonical_url,source_type').in('generation_slug', slugs).order('claim_id'), 'claims');
}
export async function deltasFor(db: SupabaseClient, v: Views, slugs: string[]): Promise<TrimDelta[]> {
  return rows<TrimDelta>(db.from(v.deltas).select('generation_slug,review_trim_name,review_market_code,kr_trim_name,equivalence,delta_notes').in('generation_slug', slugs), 'deltas');
}

export type PublishedContent = { content_id: string; page_type: string; canonical_path: string; title: string | null; version: number; published_at: string | null; updated_at: string; body: { sections?: { section_key: string; text: string; claim_ids: string[]; trim_ids: string[] }[] }; generation_slugs: string[] };
export async function publishedContent(db: SupabaseClient, path: string): Promise<PublishedContent | null> {
  const r = await rows<PublishedContent>(db.from('v_published_contents').select('content_id,page_type,canonical_path,title,version,published_at,updated_at,body,generation_slugs').eq('canonical_path', path), 'contents');
  return r[0] ?? null;
}
export async function allPublished(db: SupabaseClient): Promise<Pick<PublishedContent, 'canonical_path' | 'updated_at' | 'published_at'>[]> {
  return rows(db.from('v_published_contents').select('canonical_path,updated_at,published_at').order('canonical_path'), 'contents');
}

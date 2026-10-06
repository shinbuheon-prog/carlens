// Ads and dealer channels for the public pages (00 D-98 ADS_FIREWALL, D-101 DEALER_TAB_IS_AD): read only through the
// v_ad_slots / v_dealer_channels views (listed rows inside their dates). Slots exist for three scopes only; the
// review-intelligence surfaces (consensus, evidence, compare, report, checklist) never ask for ads.
import type { SupabaseClient } from '@supabase/supabase-js';

// D-104: fixed notice at the top of /partners/dealers
export const DEALER_NOTICE = '광고 · carlens의 비교·합의·사진 선정에 영향을 주지 않습니다';
// words no public page may show (on top of the score/rank words), checked by E2E
export const BANNED_AD_WORDS = /추천 딜러|베스트 딜러|인기 딜러|법률 확인 요청|법률 검토 완료|문제없음/;

export type AdScope = 'hub_footer' | 'brand_footer' | 'partners';
export type AdSlot = { slot_key: string; page_scope: AdScope; partner_name: string; creative_url: string; target_url: string; alt_ko: string; disclosure_label: '광고'; brand_slug: string | null };
export type DealerChannel = { channel_id: string; brand_slug: string; brand_name: string; brand_name_ko: string | null; dealer_name: string; channel_url: string; disclosure_label: '광고'; contract_start: string; contract_end: string };

// brand: show slots for this brand plus slots with no brand; a failure shows no ad (never breaks the page)
export async function adSlots(db: SupabaseClient, scope: AdScope, brand?: string | null): Promise<AdSlot[]> {
  const { data, error } = await db.from('v_ad_slots').select('*').eq('page_scope', scope).order('slot_key');
  if (error) return [];
  return ((data ?? []) as AdSlot[]).filter((a) => !a.brand_slug || a.brand_slug === brand).slice(0, 2);
}

// D-101 order: brand (가나다) -> contract_start; never by spend
export async function dealerChannels(db: SupabaseClient): Promise<DealerChannel[]> {
  const { data, error } = await db.from('v_dealer_channels').select('*');
  if (error) return [];
  const name = (d: DealerChannel) => d.brand_name_ko ?? d.brand_name;
  return ((data ?? []) as DealerChannel[]).sort((a, b) => name(a).localeCompare(name(b), 'ko') || a.contract_start.localeCompare(b.contract_start) || a.dealer_name.localeCompare(b.dealer_name, 'ko'));
}

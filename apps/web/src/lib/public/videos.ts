// Vehicle hub videos (00 F10 · roadmap V2): listed YouTube links of a listed generation, read through v_vehicle_videos
// only. Links, not embeds: no third-party player or cookies on the page. A failure shows no videos (never breaks the hub).
import type { SupabaseClient } from '@supabase/supabase-js';

export type HubVideo = { video_url: string; title: string; channel_name: string; source_country: 'KR' | 'INT' };

export async function hubVideos(db: SupabaseClient, slug: string): Promise<HubVideo[]> {
  const { data, error } = await db.from('v_vehicle_videos').select('video_url,title,channel_name,source_country').eq('generation_slug', slug);
  if (error) return [];
  // 국내 먼저, 그다음 제목 가나다 (no ranking by views or anything else)
  return ((data ?? []) as HubVideo[]).sort((a, b) => (a.source_country === b.source_country ? a.title.localeCompare(b.title, 'ko') : a.source_country === 'KR' ? -1 : 1));
}

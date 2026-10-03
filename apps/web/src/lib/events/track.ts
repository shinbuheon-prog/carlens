'use client';
// Client side of the events (T8.4, Phase 2 Discovery D-89). Fire-and-forget; a failed event never breaks the page.
export type EventName = 'VIEW' | 'WEIGHT_CHANGE' | 'CLAIM_CLICK' | 'SOURCE_CLICK' | 'OUTBOUND_CLICK'
  | 'DISCOVER_VIEW' | 'CARD_IMPRESSION' | 'VEHICLE_OPEN' | 'SAVE' | 'UNSAVE' | 'NEXT_CAR_CLICK' | 'GARAGE_VIEW' | 'GARAGE_COMPARE_START';

export function track(event_name: EventName, data: { content_id?: string | null; dimension?: string | null; payload?: Record<string, unknown> } = {}): void {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.has('preview')) return; // previews are seen by editors only; keep them out of the numbers
    const channel_ref = params.get('utm_source') ?? (document.referrer ? new URL(document.referrer).hostname : null);
    void fetch('/api/v1/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event_name, content_id: data.content_id ?? null, dimension: data.dimension ?? null, payload: data.payload ?? null, channel_ref: channel_ref?.slice(0, 64) ?? null }),
      keepalive: true,
    }).catch(() => undefined);
  } catch { /* never block the page */ }
}

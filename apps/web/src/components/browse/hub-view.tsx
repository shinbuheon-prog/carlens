'use client';
// VEHICLE_OPEN once per hub view for browse-only hubs (the review section keeps its own VIEW with content_id).
import { useEffect, useRef } from 'react';
import { track } from '@/lib/events/track';

export function HubView({ slug }: { slug: string }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    if (!document.referrer.includes('/discover')) track('VEHICLE_OPEN', { payload: { generation: slug, surface: 'VEHICLE_HUB' } });
  }, [slug]);
  return null;
}

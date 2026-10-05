'use client';
import { track } from '@/lib/events/track';

export function OutboundLink({ href, channel, brand }: { href: string; channel: string; brand: string }) {
  return (
    <a href={href} target="_blank" rel="sponsored noopener noreferrer" data-dealer-link
      onClick={() => track('OUTBOUND_CLICK', { payload: { kind: 'DEALER', channel, brand } })}
      className="inline-flex h-11 w-fit items-center rounded-full border border-[var(--cl-line)] px-4 text-sm">채널 바로가기 ↗</a>
  );
}

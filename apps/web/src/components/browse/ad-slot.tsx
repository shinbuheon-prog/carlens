'use client';
// Banner slot (00 D-98): "광고" label fixed in the same box, nothing rendered when the slot has no listed ad, no motion.
// Clicks are counted anonymously (OUTBOUND_CLICK kind AD). Only hub_footer / brand_footer / partners use this.
import type { AdSlot as Slot } from '@/lib/public/ads';
import { track } from '@/lib/events/track';

export function AdSlot({ slots, scope }: { slots: Slot[]; scope: Slot['page_scope'] }) {
  if (!slots.length) return null;
  return (
    <aside aria-label="광고" className="flex flex-col gap-3" data-ad-slot={scope}>
      {slots.map((a) => (
        <a key={a.slot_key} href={a.target_url} target="_blank" rel="sponsored noopener noreferrer" data-ad={a.slot_key}
          onClick={() => track('OUTBOUND_CLICK', { payload: { kind: 'AD', slot: a.slot_key, scope } })}
          className="relative block overflow-hidden rounded-xl border border-[var(--cl-line)] bg-white">
          <span className="absolute left-2 top-2 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-medium text-white" data-ad-label>{a.disclosure_label}</span>
          <img src={a.creative_url} alt={a.alt_ko} loading="lazy" decoding="async" className="block max-h-56 w-full object-cover" />
          <span className="block px-3 py-2 text-xs text-[var(--cl-muted)]">{a.partner_name} · {a.disclosure_label}</span>
        </a>
      ))}
    </aside>
  );
}

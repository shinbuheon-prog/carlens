'use client';
import type { ReactNode } from 'react';
import { track } from '@/lib/events/track';

export function NextCarLink({ href, from, to, edge, children }: { href: string; from: string; to: string; edge: string; children: ReactNode }) {
  return (
    <a href={href} className="cl-card cl-lift block" data-next-car={to} onClick={() => track('NEXT_CAR_CLICK', { payload: { from, to, edge } })}>
      {children}
    </a>
  );
}

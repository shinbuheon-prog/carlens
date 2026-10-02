'use client';
// GLOBAL / KR_APPLICABLE toggle for server-rendered panels (both are in the HTML; the toggle only shows one).
import { useState, type ReactNode } from 'react';

export function ScopeTabs({ kr, global }: { kr: ReactNode; global: ReactNode }) {
  const [scope, setScope] = useState<'KR' | 'GLOBAL'>('KR');
  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="집계 범위" className="flex gap-2">
        {([['KR', '한국 판매 트림에 해당하는 리뷰'], ['GLOBAL', '전체 리뷰']] as const).map(([v, label]) => (
          <button key={v} role="radio" aria-checked={scope === v} onClick={() => setScope(v)}
            className={`min-h-11 rounded border px-3 text-sm ${scope === v ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{label}</button>
        ))}
      </div>
      <div hidden={scope !== 'KR'}>{kr}</div>
      <div hidden={scope !== 'GLOBAL'}>{global}</div>
    </div>
  );
}

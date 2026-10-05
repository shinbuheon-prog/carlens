'use client';
// The partner address as selectable text, a mail link and a copy button; the click is counted (anonymous, no address).
import { useState } from 'react';
import { track } from '@/lib/events/track';

export function PartnerEmail({ email }: { email: string }) {
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-2" data-partner-email>
      <a href={`mailto:${email}?subject=${encodeURIComponent('[carlens 제휴 문의] ')}`} onClick={() => track('OUTBOUND_CLICK', { payload: { kind: 'PARTNER_EMAIL' } })}
        className="inline-flex h-12 items-center rounded-full bg-[var(--cl-ink)] px-6 text-sm font-medium text-white">메일로 문의하기</a>
      <span className="cl-num select-all rounded-full border border-[var(--cl-line)] bg-white px-4 py-3 text-sm">{email}</span>
      <button type="button" className="inline-flex h-12 items-center rounded-full border border-[var(--cl-line)] bg-white px-4 text-sm"
        onClick={() => { track('OUTBOUND_CLICK', { payload: { kind: 'PARTNER_EMAIL_COPY' } }); navigator.clipboard.writeText(email).then(() => setNote('주소를 복사했습니다'), () => setNote('주소를 직접 선택해 복사하세요')); }}>주소 복사</button>
      {note ? <span role="status" className="text-xs text-[var(--cl-muted)]">{note}</span> : null}
    </div>
  );
}

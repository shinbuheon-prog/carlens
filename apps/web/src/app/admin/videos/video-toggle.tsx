'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function VideoToggle({ id, listed }: { id: string; listed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = async () => {
    setBusy(true);
    const r = await fetch(`/api/v1/admin/videos/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ listed: !listed }) });
    const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
    setBusy(false);
    setErr(r.ok ? null : j.error?.message ?? String(r.status));
    if (r.ok) router.refresh();
  };
  return (
    <span className="flex items-center gap-2">
      <button type="button" disabled={busy} data-toggle-video className={`min-h-9 rounded px-3 text-xs ${listed ? 'bg-neutral-900 text-white' : 'border bg-white'}`} onClick={() => void toggle()}>
        {listed ? '공개 중 · 내리기' : '확인했고 공개하기'}
      </button>
      {err ? <span role="alert" className="text-xs text-red-700">{err}</span> : null}
    </span>
  );
}

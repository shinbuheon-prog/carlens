'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function RecomputeButton({ generation }: { generation: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function run() {
    setBusy(true);
    const res = await fetch(`/api/v1/admin/consensus/recompute?generation=${encodeURIComponent(generation)}`, { method: 'POST' });
    const json = (await res.json().catch(() => ({}))) as { stored?: number; error?: { code: string; message: string } };
    setBusy(false);
    setMsg(res.ok ? `재계산했습니다 (${json.stored}행).` : `${json.error?.code}: ${json.error?.message}`);
    router.refresh();
  }
  return (
    <span className="flex items-center gap-2">
      <button disabled={busy} onClick={() => void run()} className="min-h-11 rounded bg-neutral-900 px-3 text-sm text-white disabled:opacity-50">재계산</button>
      {msg ? <span role="status" className="text-sm">{msg}</span> : null}
    </span>
  );
}

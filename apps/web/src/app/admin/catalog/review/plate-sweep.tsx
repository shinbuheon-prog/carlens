'use client';
// Already-public photos whose plates were never handled (checked before D-97 worked): run the detector over them,
// 4 per call. Photos with plates are re-copied blurred by the detect route; then the mirror route copies any left.
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export function PlateSweep({ ids, missing, recopy = 0 }: { ids: string[]; missing: string[]; recopy?: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const copy = async () => {
    setBusy(true);
    let copied = 0;
    for (let k = 0; k < 80; k++) {
      setMsg(`흐린 사본 만드는 중… ${copied}장`);
      const r = await fetch('/api/v1/admin/catalog/images/mirror', { method: 'POST' });
      const j = (await r.json().catch(() => ({}))) as { copied?: number };
      if (!r.ok || !j.copied) break;
      copied += j.copied;
    }
    setMsg(`흐린 사본 ${copied}장을 만들어 다시 공개했습니다`); setBusy(false); router.refresh();
  };
  if (!ids.length && !recopy) return null;
  if (!ids.length) return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm" data-plate-recopy>
      <span>번호판을 가린 뒤 다시 복사해야 하는 공개 사진 <b className="tabular-nums">{recopy}</b>장이 있습니다(그동안 공개 화면에서 빠져 있습니다).</span>
      <button type="button" disabled={busy} className="min-h-9 rounded bg-neutral-900 px-3 text-xs text-white disabled:opacity-40" onClick={() => void copy()} data-plate-recopy-start>{busy ? '복사 중…' : '흐린 사본 만들고 다시 공개'}</button>
      {msg ? <span role="status" className="text-xs text-neutral-700">{msg}</span> : null}
    </div>
  );
  const run = async () => {
    setBusy(true);
    let found = 0, failed = 0;
    for (let i = 0; i < ids.length; i += 4) {
      setMsg(`공개된 사진 번호판 점검 ${Math.min(i + 4, ids.length)}/${ids.length}…`);
      const r = await fetch('/api/v1/admin/catalog/images/detect-plates', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: ids.slice(i, i + 4) }) });
      const j = (await r.json().catch(() => ({}))) as { results?: { regions?: unknown[]; error?: string }[]; error?: { message?: string } };
      if (r.status === 503) { setMsg(j.error?.message ?? '번호판 자동 감지 설정이 없습니다'); setBusy(false); return; }
      if (!r.ok) { failed += Math.min(4, ids.length - i); continue; }
      for (const x of j.results ?? []) { if (x.error) failed += 1; else if (x.regions?.length) found += 1; }
    }
    for (let k = 0; k < 40; k++) { const r = await fetch('/api/v1/admin/catalog/images/mirror', { method: 'POST' }); const j = (await r.json().catch(() => ({}))) as { copied?: number }; if (!r.ok || !j.copied) break; }
    setMsg(`점검 ${ids.length}장 · 번호판 흐림 처리 ${found}장${failed ? ` · 실패 ${failed}장(다시 누르면 재시도)` : ''}`);
    setBusy(false); router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm" data-plate-sweep>
      <span>번호판 점검을 거치지 않고 공개된 사진 <b className="tabular-nums">{ids.length}</b>장이 있습니다.</span>
      <button type="button" disabled={busy || missing.length > 0} className="min-h-9 rounded bg-neutral-900 px-3 text-xs text-white disabled:opacity-40" onClick={() => void run()} data-plate-sweep-start>
        {busy ? '점검 중…' : '공개된 사진 번호판 일괄 점검'}
      </button>
      {msg ? <span role="status" className="text-xs text-neutral-700">{msg}</span> : null}
    </div>
  );
}

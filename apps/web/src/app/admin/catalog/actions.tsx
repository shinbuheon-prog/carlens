'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { error?: { code: string; message: string } };
  return r.ok ? null : `${j.error?.code ?? r.status}: ${j.error?.message ?? ''}`;
}

export function CatalogActions({ slug, listed, canList, ready }: { slug: string; listed: boolean; canList: boolean; ready: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!canList) return <span className="text-xs">{listed ? '공개 중' : '비공개'}</span>;
  return (
    <span className="flex flex-col gap-1">
      <button type="button" disabled={busy || (!listed && !ready)} data-listing={slug}
        title={!listed && !ready ? '확인된 국내 가격이 하나 이상 있어야 공개할 수 있습니다' : undefined}
        onClick={async () => { setBusy(true); setErr(await post('/api/v1/admin/catalog/listing', { generation: slug, listed: !listed })); setBusy(false); router.refresh(); }}
        className={`min-h-9 rounded border px-3 text-xs disabled:opacity-40 ${listed ? 'bg-neutral-900 text-white' : 'bg-white'}`}>{listed ? '공개 중 · 내리기' : '구경 화면에 공개'}</button>
      {err ? <span role="alert" className="text-xs text-red-700">{err}</span> : null}
    </span>
  );
}

export function PhotoCheck({ id, checked }: { id: string; checked: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button type="button" disabled={busy} data-photo-check={id}
        onClick={async () => { setBusy(true); setErr(await post(`/api/v1/admin/catalog/images/${id}/check`, { checked: !checked })); setBusy(false); router.refresh(); }}
        className={`min-h-9 rounded border px-3 ${checked ? 'bg-emerald-700 text-white' : 'bg-white'}`}>{checked ? '확인함 · 취소' : '확인함'}</button>
      {err ? <span role="alert" className="text-red-700">{err}</span> : null}
    </span>
  );
}

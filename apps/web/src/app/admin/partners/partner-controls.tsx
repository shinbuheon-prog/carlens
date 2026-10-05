'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { error?: { message?: string } };
  return r.ok ? null : j.error?.message ?? String(r.status);
}

export function PartnerToggle({ id, listed }: { id: string; listed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <button type="button" disabled={busy} data-toggle-listed className={`min-h-9 rounded px-3 text-xs ${listed ? 'bg-neutral-900 text-white' : 'border bg-white'}`}
        onClick={async () => { setBusy(true); const e = await post(`/api/v1/admin/partners/dealers/${id}`, { listed: !listed }); setBusy(false); setErr(e); if (!e) router.refresh(); }}>
        {listed ? '공개 중 · 내리기' : '공개하기'}
      </button>
      {err ? <span role="alert" className="text-xs text-red-700">{err}</span> : null}
    </span>
  );
}

export function SlotEditor({ id, scope, brand, listed, brands }: { id: string; scope: string; brand: string; listed: boolean; brands: { slug: string; name: string }[] }) {
  const router = useRouter();
  const [s, setS] = useState(scope);
  const [b, setB] = useState(brand);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async (extra: Record<string, unknown>) => { setBusy(true); const e = await post(`/api/v1/admin/partners/slots/${id}`, { page_scope: s, brand_slug: b || null, ...extra }); setBusy(false); setErr(e); if (!e) router.refresh(); };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`scope-${id}`}>위치</label>
      <select id={`scope-${id}`} value={s} onChange={(e) => setS(e.target.value)} className="min-h-9 rounded border px-1 text-xs" data-slot-scope>
        <option value="hub_footer">차종 허브 하단</option><option value="brand_footer">브랜드 페이지 하단</option><option value="partners">제휴 페이지</option>
      </select>
      <label className="sr-only" htmlFor={`brand-${id}`}>브랜드</label>
      <select id={`brand-${id}`} value={b} onChange={(e) => setB(e.target.value)} className="min-h-9 rounded border px-1 text-xs" data-slot-brand>
        <option value="">전체 브랜드</option>{brands.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
      </select>
      <button type="button" disabled={busy} className="min-h-9 rounded border px-2 text-xs" onClick={() => void save({})} data-slot-save>배정 저장</button>
      <button type="button" disabled={busy} className={`min-h-9 rounded px-3 text-xs ${listed ? 'bg-neutral-900 text-white' : 'border bg-white'}`} onClick={() => void save({ listed: !listed })} data-toggle-listed>{listed ? '공개 중 · 내리기' : '공개하기'}</button>
      {err ? <span role="alert" className="text-xs text-red-700">{err}</span> : null}
    </span>
  );
}

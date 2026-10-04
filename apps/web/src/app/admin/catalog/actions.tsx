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

// Bulk listing (D-88): still one ADMIN click per run, recorded as that ADMIN on every generation (same API, one call each).
// Only generations with a verified KR price are offered; photos are never bulk-checked (D-83: one look per photo).
export function BulkListing({ slugs }: { slugs: string[] }) {
  const router = useRouter();
  const [stage, setStage] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [done, setDone] = useState(0);
  const [errs, setErrs] = useState<string[]>([]);
  if (!slugs.length) return <p className="text-xs text-neutral-500">가격이 확인된 비공개 세대가 없습니다.</p>;
  const run = async () => {
    setStage('busy'); setDone(0); setErrs([]);
    const fail: string[] = [];
    for (const slug of slugs) {
      const e = await post('/api/v1/admin/catalog/listing', { generation: slug, listed: true });
      if (e) fail.push(`${slug} — ${e}`);
      setDone((n) => n + 1);
    }
    setErrs(fail); setStage('idle'); router.refresh();
  };
  return (
    <div className="flex flex-col gap-2 rounded border bg-white p-3 text-sm" data-bulk-listing>
      <div className="flex flex-wrap items-center gap-2">
        {stage === 'confirm' ? (
          <>
            <span>가격이 확인된 비공개 세대 {slugs.length}개를 내 이름으로 공개합니다.</span>
            <button type="button" onClick={run} className="min-h-9 rounded border bg-neutral-900 px-3 text-xs text-white" data-bulk-confirm>공개 확정</button>
            <button type="button" onClick={() => setStage('idle')} className="min-h-9 rounded border px-3 text-xs">취소</button>
          </>
        ) : (
          <button type="button" disabled={stage === 'busy'} onClick={() => setStage('confirm')} className="min-h-9 rounded border px-3 text-xs disabled:opacity-40" data-bulk-start>
            {stage === 'busy' ? `공개 중 ${done}/${slugs.length}` : `가격 확인된 세대 일괄 공개 (${slugs.length})`}
          </button>
        )}
      </div>
      <p className="text-xs text-neutral-500">사진은 일괄 확인하지 않습니다. 사진이 없는 세대는 "출처가 확인된 사진 준비 중"으로 보입니다.</p>
      {errs.length ? <ul role="alert" className="text-xs text-red-700">{errs.map((e) => <li key={e}>{e}</li>)}</ul> : null}
    </div>
  );
}

// D-91: checked photos that are still served from Commons (checked before the copy existed, or a copy failed)
export function MirrorPending({ pending }: { pending: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!pending && !msg) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded border bg-white p-3 text-sm" data-mirror-pending>
      <span>확인한 사진 가운데 아직 Commons에서 직접 불러오는 사진 {pending}장</span>
      <button type="button" disabled={busy || !pending} className="min-h-9 rounded border px-3 text-xs disabled:opacity-40"
        onClick={async () => {
          setBusy(true);
          const r = await fetch('/api/v1/admin/catalog/images/mirror', { method: 'POST' });
          const j = (await r.json().catch(() => ({}))) as { copied?: number; failed?: { reason: string }[] };
          setMsg(r.ok ? `복사 ${j.copied ?? 0}장${j.failed?.length ? ` · 실패 ${j.failed.length}장 (${j.failed[0]!.reason})` : ''}` : `오류 ${r.status}`);
          setBusy(false); router.refresh();
        }}>{busy ? '복사 중…' : '우리 저장소로 복사 (최대 10장)'}</button>
      {msg ? <span className="text-xs text-neutral-600">{msg}</span> : null}
    </div>
  );
}

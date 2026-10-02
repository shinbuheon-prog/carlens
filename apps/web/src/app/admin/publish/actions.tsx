'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type ApiErr = { error?: { code: string; message: string; details?: unknown } };
const NEXT: Record<string, { to: string; label: string }[]> = {
  DRAFT: [{ to: 'FACT_CHECK', label: '인용 검사로' }],
  FACT_CHECK: [{ to: 'RIGHTS_CHECK', label: '권리 확인으로' }, { to: 'DRAFT', label: '초안으로 되돌리기' }],
  RIGHTS_CHECK: [{ to: 'REVIEW_REQUIRED', label: '승인 요청' }, { to: 'DRAFT', label: '초안으로 되돌리기' }],
  REVIEW_REQUIRED: [],
  PUBLISHED: [{ to: 'UPDATE_REQUIRED', label: '갱신 필요 표시' }, { to: 'ARCHIVED', label: '보관' }],
  UPDATE_REQUIRED: [{ to: 'DRAFT', label: '초안으로' }, { to: 'ARCHIVED', label: '보관' }],
};
const btn = 'min-h-11 rounded border px-3 text-sm disabled:opacity-40';

async function call(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as ApiErr & Record<string, unknown>;
  return { ok: res.ok, json };
}
const errText = (j: ApiErr) => `${j.error?.code ?? 'ERROR'}: ${j.error?.message ?? ''}`;

export function ContentActions({ id, status, path, isAdmin, canApprove }: { id: string; status: string; path: string; isAdmin: boolean; canApprove: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState('');
  // one Idempotency-Key per publish intent on this card: a retry after a network error reuses it
  const pubKey = useRef<string>(`web-${id}-${crypto.randomUUID()}`);

  async function run(label: string, f: () => Promise<{ ok: boolean; json: ApiErr & Record<string, unknown> }>, done: (j: Record<string, unknown>) => string) {
    setBusy(true); setMsg(null);
    try {
      const r = await f();
      setMsg(r.ok ? done(r.json) : `${label} 실패 — ${errText(r.json)}`);
    } catch (e) { setMsg(`${label} 실패 — ${(e as Error).message}`); }
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {(NEXT[status] ?? []).map((n) => (
          <button key={n.to} disabled={busy} className={btn} onClick={() => void run(n.label, () => call(`/api/v1/admin/contents/${id}/transition`, { to: n.to }), (j) => `${String(j.status)}(으)로 옮겼습니다.`)}>{n.label}</button>
        ))}
        {status !== 'PUBLISHED' && status !== 'ARCHIVED' ? (
          <button disabled={busy} className={btn} onClick={() => void run('미리보기 링크', () => call(`/api/v1/admin/contents/${id}/preview-token`, {}), (j) => { setPreview(String(j.url)); return '미리보기 링크를 발급했습니다(이전 링크는 무효).'; })}>미리보기 링크 발급</button>
        ) : <a className={`${btn} inline-flex items-center`} href={path} target="_blank" rel="noreferrer">공개 페이지 열기</a>}
      </div>
      {preview ? <a href={preview} target="_blank" rel="noreferrer" className="break-all text-sm text-blue-800 underline" data-preview-link>{preview}</a> : null}

      {status === 'REVIEW_REQUIRED' ? (
        <div className="flex flex-col gap-2 rounded border border-dashed p-3">
          <label className="text-sm" htmlFor="approval-note">승인 메모 (반려 시 필수)</label>
          <textarea id="approval-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="rounded border p-2 text-sm" />
          <div className="flex flex-wrap items-center gap-2">
            <button disabled={busy || !canApprove} className={`${btn} bg-neutral-900 text-white`}
              onClick={() => void run('승인', () => call('/api/v1/admin/approvals', { content_id: id, decision: 'APPROVE', note: note || null }), () => '승인했습니다. 현재 본문 해시가 기록됐습니다.')}>승인</button>
            <button disabled={busy || !isAdmin} className={btn}
              onClick={() => void run('반려', () => call('/api/v1/admin/approvals', { content_id: id, decision: 'REJECT', note }), () => '반려했습니다. 초안으로 돌아갑니다.')}>반려</button>
            {!isAdmin ? <span className="text-xs text-neutral-500">승인·반려는 ADMIN만</span> : !canApprove ? <span className="text-xs text-red-700">게시 게이트(승인 제외)가 통과해야 승인할 수 있습니다.</span> : null}
          </div>
        </div>
      ) : null}

      {status === 'APPROVED' || status === 'SCHEDULED' ? (
        <div className="flex flex-wrap items-center gap-2">
          <button disabled={busy || !isAdmin} className={`${btn} bg-neutral-900 text-white`}
            onClick={() => void run('게시', () => call('/api/v1/admin/publications', { content_id: id }, { 'Idempotency-Key': pubKey.current }), (j) => `게시했습니다: ${String(j.canonical_path)}`)}>웹에 게시</button>
          {!isAdmin ? <span className="text-xs text-neutral-500">게시는 ADMIN만</span> : <span className="text-xs text-neutral-500">게시 직전에 게이트와 승인 해시를 다시 확인합니다.</span>}
        </div>
      ) : null}
      {msg ? <p role="status" className="text-sm">{msg}</p> : null}
    </div>
  );
}

export function NewDraftForm({ generations }: { generations: { slug: string; code: string }[] }) {
  const router = useRouter();
  const [type, setType] = useState('VEHICLE_HUB');
  const [a, setA] = useState(generations[0]?.slug ?? '');
  const [b, setB] = useState(generations[1]?.slug ?? '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [issues, setIssues] = useState<{ section_key: string; code: string; detail: string }[]>([]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('Writer 실행 중… (최대 몇 분)'); setIssues([]);
    const r = await call('/api/v1/admin/contents', { page_type: type, generations: type === 'COMPARE' ? [a, b] : [a] }).catch((x: Error) => ({ ok: false, json: { error: { code: 'NETWORK', message: x.message } } as ApiErr & Record<string, unknown> }));
    setBusy(false);
    if (r.ok) { setMsg(`초안 v${String(r.json.version)}을 만들었습니다.`); router.push(`/admin/publish?id=${String(r.json.content_id)}`); router.refresh(); return; }
    setMsg(`초안 생성 실패 — ${errText(r.json)}`);
    const d = r.json.error?.details;
    if (Array.isArray(d)) setIssues(d as typeof issues);
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2 rounded border bg-white p-3" aria-labelledby="new-h">
      <h2 id="new-h" className="font-semibold">새 초안 (Writer)</h2>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex flex-col gap-1">유형
          <select value={type} onChange={(e) => setType(e.target.value)} className="min-h-11 rounded border px-2">
            <option value="VEHICLE_HUB">차량 허브</option><option value="GLOBAL_REVIEWS">해외·국내 리뷰</option><option value="COMPARE">비교</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">세대
          <select value={a} onChange={(e) => setA(e.target.value)} className="min-h-11 rounded border px-2">{generations.map((g) => <option key={g.slug} value={g.slug}>{g.code}</option>)}</select>
        </label>
        {type === 'COMPARE' ? (
          <label className="flex flex-col gap-1">비교 세대
            <select value={b} onChange={(e) => setB(e.target.value)} className="min-h-11 rounded border px-2">{generations.map((g) => <option key={g.slug} value={g.slug}>{g.code}</option>)}</select>
          </label>
        ) : null}
        <button disabled={busy || !a} className={`${btn} bg-neutral-900 text-white`}>초안 만들기</button>
      </div>
      <p className="text-xs text-neutral-500">승인된 claim과 합의 결과만 넣습니다. 근거 없는 문장·1인칭·총점 표현이 있으면 저장하지 않습니다(422).</p>
      {msg ? <p role="status" className="text-sm">{msg}</p> : null}
      {issues.length ? <ul className="text-xs text-red-700" aria-label="인용 검사 문제">{issues.slice(0, 20).map((i, k) => <li key={k}>{i.code} · {i.section_key} · {i.detail}</li>)}</ul> : null}
    </form>
  );
}

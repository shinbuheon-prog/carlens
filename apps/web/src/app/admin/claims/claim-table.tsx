'use client';
// Claim table: inline edit (EXTRACTED only), approve / reject with reason, bulk approve, evidence locator + paragraph.
// Review assist (lib/claims/assist): rows in review order (blocked → to check → rest, low confidence first), fixed
// check flags per claim, and the excerpt highlighted inside its source paragraph. The editor still decides every claim.
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { locateExcerpt, reviewOrder, type AssistFlag } from '@/lib/claims/assist';

export type ClaimRow = {
  id: string; dimension: string; polarity: string | null; intensity: number | null; claim_type: string; paraphrase_ko: string;
  original_excerpt: string | null; trim_dependent: boolean; confidence: number | null; status: string; rejected_reason: string | null;
  claim_evidence: { locator_type: string; locator_value: string; evidence_url?: string | null; excerpt?: string | null }[];
};
const DIMS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE'];

async function call(method: string, url: string, body: unknown) {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } };
  return res.ok ? null : `${json.error?.code ?? res.status}: ${json.error?.message ?? ''}`;
}

const FLAG_STYLE: Record<AssistFlag['level'], string> = { block: 'border-red-700 text-red-800', check: 'border-amber-600 text-amber-800', note: 'border-neutral-300 text-neutral-600' };

// the source paragraph with the claim's excerpt marked; long paragraphs scroll inside the cell
function Paragraph({ text, excerpt }: { text: string; excerpt: string | null }): ReactNode {
  const at = locateExcerpt(text, excerpt);
  return (
    <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-line text-neutral-600" data-paragraph>
      {at ? <>{text.slice(0, at[0])}<mark className="rounded bg-yellow-200 px-0.5 text-neutral-900" data-excerpt-hit>{text.slice(at[0], at[1])}</mark>{text.slice(at[1])}</> : text}
    </p>
  );
}

function Row({ c, flags, paragraphs, selected, onSelect }: { c: ClaimRow; flags: AssistFlag[]; paragraphs: Record<string, string>; selected: boolean; onSelect: (v: boolean) => void }) {
  const router = useRouter();
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = c.status === 'EXTRACTED';
  async function run(p: Promise<string | null>) { setBusy(true); const e = await p; setBusy(false); setErr(e); if (!e) { setEdit(false); router.refresh(); } }
  const sel = 'min-h-11 rounded border px-1 text-xs';
  return (
    <tr className="border-t align-top" data-claim-id={c.id} data-status={c.status} data-flags={flags.map((f) => f.key).join(' ')}>
      <td className="p-2">{open ? <input type="checkbox" aria-label="일괄 승인에 포함" className="size-5" checked={selected} onChange={(e) => onSelect(e.target.checked)} /> : null}</td>
      <td className="p-2 font-mono text-xs">{c.status}{c.rejected_reason ? <div className="mt-1 font-sans text-red-700">{c.rejected_reason}</div> : null}</td>
      <td className="p-2">
        {edit ? (
          <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(call('PATCH', `/api/v1/admin/claims/${c.id}`, {
            dimension: f.get('dimension'), polarity: f.get('polarity') || null, intensity: Number(f.get('intensity')), claim_type: f.get('claim_type'),
            paraphrase_ko: String(f.get('paraphrase_ko')), trim_dependent: f.get('trim_dependent') === 'on' })); }}>
            <div className="flex flex-wrap gap-1">
              <label className="sr-only" htmlFor={`d-${c.id}`}>축</label><select id={`d-${c.id}`} name="dimension" defaultValue={c.dimension} className={sel}>{DIMS.map((d) => <option key={d}>{d}</option>)}</select>
              <label className="sr-only" htmlFor={`p-${c.id}`}>극성</label><select id={`p-${c.id}`} name="polarity" defaultValue={c.polarity ?? ''} className={sel}><option value="">-</option>{['POS', 'NEU', 'NEG'].map((d) => <option key={d}>{d}</option>)}</select>
              <label className="sr-only" htmlFor={`i-${c.id}`}>강도</label><select id={`i-${c.id}`} name="intensity" defaultValue={String(c.intensity ?? 1)} className={sel}>{['1', '2', '3'].map((d) => <option key={d}>{d}</option>)}</select>
              <label className="sr-only" htmlFor={`t-${c.id}`}>유형</label><select id={`t-${c.id}`} name="claim_type" defaultValue={c.claim_type} className={sel}>{['FACT', 'OPINION', 'COMPARISON'].map((d) => <option key={d}>{d}</option>)}</select>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="trim_dependent" defaultChecked={c.trim_dependent} /> 트림 의존</label>
            </div>
            <label className="sr-only" htmlFor={`k-${c.id}`}>요약</label>
            <textarea id={`k-${c.id}`} name="paraphrase_ko" defaultValue={c.paraphrase_ko} maxLength={200} rows={3} className="w-full rounded border p-2 text-sm" />
            <div className="flex gap-2"><button disabled={busy} className="min-h-11 rounded bg-neutral-900 px-3 text-sm text-white">저장</button><button type="button" className="min-h-11 rounded border px-3 text-sm" onClick={() => setEdit(false)}>취소</button></div>
          </form>
        ) : (
          <>
            <div className="font-mono text-xs text-neutral-600">{c.dimension} · {c.polarity ?? '-'} · {c.intensity ?? '-'} · {c.claim_type}{c.trim_dependent ? ' · 트림 의존' : ''}{c.confidence != null ? ` · ${c.confidence}` : ''}</div>
            <p className="mt-1">{c.paraphrase_ko}</p>
            {c.original_excerpt ? <p className="mt-1 text-xs text-neutral-500">원문 발췌(검수용): {c.original_excerpt}</p> : null}
            {open && flags.length ? (
              <ul className="mt-2 flex flex-wrap gap-1" aria-label="검토 보조 확인 항목">
                {flags.map((f) => <li key={f.key} className={`rounded border px-1.5 py-0.5 text-[11px] ${FLAG_STYLE[f.level]}`} data-flag={f.key}>{f.label}</li>)}
              </ul>
            ) : null}
          </>
        )}
      </td>
      <td className="w-96 max-w-96 p-2 text-xs">
        {c.claim_evidence.map((e) => (
          <div key={`${e.locator_type}${e.locator_value}`} data-evidence>
            {e.locator_type === 'TIMESTAMP' && e.evidence_url ? <a className="font-mono text-blue-700 underline" href={e.evidence_url} target="_blank" rel="noopener noreferrer" data-video-time>영상 {e.locator_value} ↗</a> : <span className="font-mono">{e.locator_type} {e.locator_value}</span>}
            {e.locator_type === 'TIMESTAMP' && e.excerpt ? <p className="mt-1 text-neutral-600">시청 노트: {e.excerpt}</p> : null}
            {e.locator_type === 'PARAGRAPH' && paragraphs[e.locator_value] ? <Paragraph text={paragraphs[e.locator_value]!} excerpt={c.original_excerpt} /> : null}
          </div>
        ))}
        {!c.claim_evidence.length ? <span className="text-red-700">근거 없음 (승인 불가)</span> : null}
      </td>
      <td className="p-2">
        {open && !edit ? (
          <div className="flex flex-col gap-2">
            <button disabled={busy} className="min-h-11 rounded border border-emerald-700 px-3 text-sm text-emerald-800" onClick={() => void run(call('POST', `/api/v1/admin/claims/${c.id}/transition`, { to: 'APPROVED' }))}>승인</button>
            <form className="flex flex-col gap-1" onSubmit={(e) => { e.preventDefault(); void run(call('POST', `/api/v1/admin/claims/${c.id}/transition`, { to: 'REJECTED', reason: String(new FormData(e.currentTarget).get('reason')) })); }}>
              <label className="sr-only" htmlFor={`r-${c.id}`}>거부 사유</label>
              <input id={`r-${c.id}`} name="reason" required placeholder="거부 사유" className="min-h-11 rounded border px-2 text-sm" />
              <button disabled={busy} className="min-h-11 rounded border border-red-700 px-3 text-sm text-red-800">거부</button>
            </form>
            <button className="min-h-11 rounded border px-3 text-sm" onClick={() => setEdit(true)}>수정</button>
          </div>
        ) : null}
        {err ? <p role="alert" className="mt-1 text-xs text-red-700">{err}</p> : null}
      </td>
    </tr>
  );
}

export function ClaimTable({ rows, paragraphs }: { rows: ClaimRow[]; paragraphs: Record<string, string> }) {
  const router = useRouter();
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<string | null>(null);
  const ordered = reviewOrder(rows, paragraphs);
  const open = ordered.filter((x) => x.row.status === 'EXTRACTED');
  const blocked = open.filter((x) => x.flags.some((f) => f.level === 'block')).length;
  const toCheck = open.filter((x) => !x.clean && !x.flags.some((f) => f.level === 'block')).length;
  const clean = open.filter((x) => x.clean);
  async function bulk() {
    const errors: string[] = [];
    for (const id of sel) { const e = await call('POST', `/api/v1/admin/claims/${id}/transition`, { to: 'APPROVED' }); if (e) errors.push(e); }
    setMsg(errors.length ? `${sel.size - errors.length}개 승인, ${errors.length}개 실패: ${errors[0]}` : `${sel.size}개 승인`);
    setSel(new Set());
    router.refresh();
  }
  return (
    <section aria-label="claim 목록" className="flex flex-col gap-2">
      <p className="rounded border bg-white p-3 text-sm" data-assist-summary>
        <b>검토 순서</b> 근거 없음 {blocked} · 원문 대조 필요 {toCheck} · 걸리는 점 없음 {clean.length}
        <span className="block text-xs text-neutral-500">고정 규칙으로 위험한 claim을 위에 둡니다(같은 등급에서는 모델 확신도가 낮은 것 먼저). 노란 표시는 원문 발췌가 근거 문단에서 찾은 위치입니다. 승인·거부는 직접 판단하세요.</span>
      </p>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>claim {rows.length}개 · 검수 대기 {open.length}</span>
        <label className="flex items-center gap-1"><input type="checkbox" className="size-5" checked={open.length > 0 && sel.size === open.length} onChange={(e) => setSel(e.target.checked ? new Set(open.map((x) => x.row.id)) : new Set())} /> 대기 전체 선택</label>
        <button type="button" disabled={!clean.length} className="min-h-11 rounded border px-3 disabled:opacity-40" onClick={() => setSel(new Set(clean.map((x) => x.row.id)))} data-select-clean>걸리는 점 없는 {clean.length}개만 선택</button>
        <button disabled={!sel.size} className="min-h-11 rounded bg-emerald-800 px-3 text-white disabled:opacity-40" onClick={() => void bulk()}>선택 {sel.size}개 일괄 승인</button>
        {msg ? <span role="status">{msg}</span> : null}
      </div>
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[960px] text-sm">
          <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="w-8 p-2"></th><th className="p-2">상태</th><th className="p-2">claim</th><th className="p-2">근거</th><th className="p-2">결정</th></tr></thead>
          <tbody>{ordered.map(({ row: c, flags }) => <Row key={c.id} c={c} flags={flags} paragraphs={paragraphs} selected={sel.has(c.id)} onSelect={(v) => setSel((s) => { const n = new Set(s); if (v) n.add(c.id); else n.delete(c.id); return n; })} />)}</tbody>
        </table>
      </div>
    </section>
  );
}

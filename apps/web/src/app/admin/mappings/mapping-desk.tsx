'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { hasPlaceholder, noteTemplate, overseasDefaults, PLACEHOLDER } from '@/lib/mappings/presets';

const DIMS = ['RIDE', 'HANDLING', 'NVH', 'POWERTRAIN', 'EFFICIENCY', 'INTERIOR_QUALITY', 'INFOTAINMENT', 'SECOND_ROW', 'CARGO', 'VALUE', 'AS_NETWORK', 'RESIDUAL', 'PROMOTION_VOLATILITY', 'KR_OPTION_FIT'] as const;
const LABEL: Record<string, string> = { RIDE: '승차감', HANDLING: '핸들링', NVH: '정숙성', POWERTRAIN: '파워트레인', EFFICIENCY: '연비·효율', INTERIOR_QUALITY: '실내 품질', INFOTAINMENT: '인포테인먼트', SECOND_ROW: '2열 공간', CARGO: '적재 공간', VALUE: '가성비', AS_NETWORK: 'A/S 네트워크', RESIDUAL: '잔존가치', PROMOTION_VOLATILITY: '프로모션 변동', KR_OPTION_FIT: '국내 옵션 적합성' };
const APPL = ['APPLICABLE', 'PARTIAL', 'NOT_APPLICABLE'] as const;
const APPL_KO: Record<string, string> = { APPLICABLE: '적용', PARTIAL: '일부', NOT_APPLICABLE: '적용 안 됨' };

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } } & Record<string, unknown>;
  return { ok: res.ok, json };
}

// D-119 bulk confirm: wraps the list; reads the ticked rows' checkboxes and confirms the plan shown in each row.
export function BulkConfirm({ candidates, children }: { candidates: string[]; children: React.ReactNode }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxes = () => [...document.querySelectorAll<HTMLInputElement>('input[name="bulk"]')];
  async function confirm() {
    const ids = boxes().filter((b) => b.checked).map((b) => b.value);
    if (!ids.length) { setMsg('선택한 리뷰가 없습니다.'); return; }
    setBusy(true);
    const r = await post('/api/v1/admin/mappings/bulk', { review_ids: ids });
    setBusy(false);
    const res = (r.json.results ?? []) as { ok: boolean; message?: string }[];
    const bad = res.filter((x) => !x.ok);
    setMsg(r.ok ? `${res.length - bad.length}건 확정${bad.length ? `, ${bad.length}건 실패: ${bad[0]!.message}` : ''}` : `${r.json.error?.code}: ${r.json.error?.message}`);
    router.refresh();
  }
  return (
    <section className="flex flex-col gap-2" data-bulk-confirm>
      <div className="flex flex-wrap items-center gap-2 rounded border bg-white p-3 text-sm">
        <button type="button" className="min-h-11 rounded border px-3" disabled={!candidates.length} onClick={() => boxes().forEach((b) => { b.checked = true; })}>전체 선택 ({candidates.length})</button>
        <button type="button" className="min-h-11 rounded bg-neutral-900 px-3 font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => void confirm()}>선택 일괄 확정</button>
        <span className="text-xs text-neutral-600">각 줄의 &quot;일괄 확정 시&quot; 내용으로 확정합니다. 국내 리뷰는 같은 트림, 트림 후보가 맞으면 유사 트림(메모 틀·해외 기본값), 후보가 없으면 트림 확인 안 됨(트림에 따라 다른 항목은 일부). 다르게 하려면 매핑하기에서 개별로 정하세요.</span>
        {msg ? <span role="status" className="text-sm">{msg}</span> : null}
      </div>
      {children}
    </section>
  );
}

export function MatchButton({ reviewId }: { reviewId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col gap-1">
      <button className="min-h-11 rounded border px-3 text-sm" onClick={async () => { const r = await post(`/api/v1/admin/reviews/${reviewId}/match`, {}); setMsg(r.ok ? `${String(r.json.status)} (${String(r.json.confidence)})` : `${r.json.error?.code}: ${r.json.error?.message}`); router.refresh(); }}>매처 실행</button>
      {msg ? <span role="status" className="text-xs">{msg}</span> : null}
    </span>
  );
}

export function MappingForm({ reviewId, market, candidate, krTrims, reviewTrims, preset }: {
  reviewId: string; market: string; candidate: string | null;
  krTrims: { id: string; name: string; score: number }[]; reviewTrims: { id: string; name: string }[];
  preset: { krTrimId: string | null; reviewTrimId: string | null };
}) {
  const router = useRouter();
  const isKr = market === 'KR';
  // no candidate -> nothing preselected; the person chooses
  const [kr, setKr] = useState(preset.krTrimId ?? '');
  const [equivalence, setEquivalence] = useState(isKr ? 'SAME' : 'CLOSE');
  const [dims, setDims] = useState<Record<string, string>>(Object.fromEntries(DIMS.map((d) => [d, 'APPLICABLE'])));
  const [reviewTrim, setReviewTrim] = useState(preset.reviewTrimId ?? '');
  const [newName, setNewName] = useState(candidate ?? '');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const sorted = [...krTrims].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));

  function chooseEquivalence(v: string) {
    setEquivalence(v);
    if (v === 'SAME') setDims(Object.fromEntries(DIMS.map((d) => [d, 'APPLICABLE']))); // SAME -> all APPLICABLE by default
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (hasPlaceholder(notes)) { setMsg({ ok: false, text: `차이 메모의 ${PLACEHOLDER}를 확인한 내용으로 바꿔 주세요.` }); return; }
    setBusy(true);
    const body = {
      review_id: reviewId, kr_trim_id: kr, equivalence, delta_notes: notes || null, dimensions: dims,
      ...(isKr ? { review_trim_id: kr } : reviewTrim ? { review_trim_id: reviewTrim } : { review_trim: { name: newName, market_code: market } }),
    };
    const r = await post('/api/v1/admin/mappings', body);
    setBusy(false);
    setMsg(r.ok ? { ok: true, text: '매핑을 확정했습니다. 리뷰가 MAPPED가 되었습니다.' } : { ok: false, text: `${r.json.error?.code}: ${r.json.error?.message}` });
    if (r.ok) router.refresh();
  }
  const input = 'min-h-11 rounded border bg-white px-2 text-sm';
  const reviewTrimName = reviewTrim ? (reviewTrims.find((t) => t.id === reviewTrim)?.name ?? '') : newName;
  const fillNote = () => setNotes(noteTemplate({ market, reviewTrim: reviewTrimName, krTrim: krTrims.find((t) => t.id === kr)?.name ?? '', equivalence }));
  const tool = 'min-h-11 rounded border px-3 text-sm';
  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded border bg-white p-4">
      {!isKr ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">리뷰어가 탄 트림 ({market})</legend>
          <label className="flex flex-col gap-1 text-sm">기존 {market} 트림
            <select className={input} value={reviewTrim} onChange={(e) => setReviewTrim(e.target.value)}>
              <option value="">새로 추가 (아래 이름)</option>
              {reviewTrims.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          {!reviewTrim ? <label className="flex flex-col gap-1 text-sm">트림 이름(리뷰 표기 그대로)<input className={input} value={newName} onChange={(e) => setNewName(e.target.value)} required /></label> : null}
        </fieldset>
      ) : <p className="text-sm">한국 리뷰는 같은 트림에 연결합니다(SAME self-mapping).</p>}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">한국 트림</legend>
        <div className="flex flex-col gap-1">
          {sorted.map((t) => (
            <label key={t.id} className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name="kr" value={t.id} checked={kr === t.id} onChange={() => setKr(t.id)} className="size-5" />
              <span>{t.name}</span>
              <span className="font-mono text-xs text-neutral-500">{t.score ? `점수 ${t.score}` : ''}</span>
            </label>
          ))}
          {!sorted.length ? <p className="text-sm text-red-700">KR 트림이 없습니다. Fact Check에서 먼저 추가하세요.</p> : null}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-4">
        <label className="flex flex-col gap-1 text-sm">관계
          <select className={input} value={equivalence} onChange={(e) => chooseEquivalence(e.target.value)} disabled={isKr}>
            {['SAME', 'CLOSE', 'DIFFERENT_POWERTRAIN', 'NOT_SOLD'].map((x) => <option key={x}>{x}</option>)}
          </select>
        </label>
        <label className="flex min-w-72 flex-1 flex-col gap-1 text-sm">차이 메모 {equivalence !== 'SAME' ? '(필수)' : ''}
          <input className={input} value={notes} onChange={(e) => setNotes(e.target.value)} required={equivalence !== 'SAME'} />
        </label>
      </div>
      {!isKr ? (
        <div className="flex flex-wrap items-center gap-2" data-mapping-presets>
          <button type="button" className={tool} onClick={fillNote} data-note-template>메모 틀 채우기</button>
          <button type="button" className={tool} onClick={() => setDims(overseasDefaults(DIMS))} data-overseas-defaults>해외 리뷰 기본값</button>
          <span className="text-xs text-neutral-500">틀은 시장·트림·관계로 채웁니다. 모르는 사실은 {PLACEHOLDER}로 남으며 바꾸기 전에는 확정되지 않습니다. 기본값: 가성비 일부, A/S·잔존가치·프로모션·국내 옵션 적용 안 됨, 나머지 적용. 확정 전에 직접 확인하세요.</span>
        </div>
      ) : null}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">14축 적용 여부</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DIMS.map((d) => (
            <label key={d} className="flex items-center justify-between gap-2 rounded border p-2 text-sm" data-dim={d}>
              <span>{LABEL[d]}<span className="ml-1 font-mono text-[10px] text-neutral-500">{d}</span></span>
              <select aria-label={`${LABEL[d]} 적용 여부`} className={input} value={dims[d]} onChange={(e) => setDims({ ...dims, [d]: e.target.value })}>
                {APPL.map((a) => <option key={a} value={a}>{APPL_KO[a]}</option>)}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center gap-3">
        <button disabled={busy || !kr} className="min-h-11 rounded bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50">매핑 확정 (MAPPED)</button>
        {msg ? <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-800' : 'text-red-700'}`}>{msg.text}</p> : null}
      </div>
    </form>
  );
}

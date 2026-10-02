'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export type TrimRow = {
  id: string; name: string; powertrain: { fuel?: string } | null; drivetrain: string | null; active: boolean; verified_at: string | null;
  history: { id: string; price: number; currency: string; valid_from: string; valid_to: string | null }[];
  price: { price: number; valid_from: string } | null; stale: boolean;
};
export type FactRow = { id: string; paraphrase_ko: string; status: string; dimension: string; claim_verifications: { result: string; method: string; note: string | null; verified_at: string }[] };
type Official = { id: string; canonical_url: string; title: string | null };

async function send(method: string, url: string, body: unknown) {
  const res = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string } };
  return res.ok ? null : `${json.error?.code ?? res.status}: ${json.error?.message ?? ''}`;
}
const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`;
// dates are shown in KST (stored as UTC timestamps)
const kst = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const input = 'min-h-11 rounded border bg-white px-2 text-sm';
const btn = 'min-h-11 rounded border px-3 text-sm disabled:opacity-50';

export function TrimPanel({ generationId, rows, official }: { generationId: string; rows: TrimRow[]; official: Official[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(p: Promise<string | null>, ok: string) { setBusy(true); const e = await p; setBusy(false); setMsg(e ?? ok); if (!e) router.refresh(); }
  return (
    <section aria-labelledby="trim-h" className="flex flex-col gap-3">
      <h2 id="trim-h" className="font-semibold">KR 트림 · 공식 가격</h2>
      <p className="text-xs text-neutral-500">가격과 트림명은 공식 가격표에서 사람이 옮깁니다. 30일이 지난 확인은 "확인 필요"로 표시됩니다.</p>
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">트림</th><th className="p-2">연료 · 구동</th><th className="p-2 text-right">현재 가격</th><th className="p-2">확인</th><th className="p-2">가격 추가</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-t align-top" data-trim-id={t.id}>
                <td className="p-2 font-medium">{t.name}{!t.active ? <span className="ml-1 text-xs text-neutral-500">(비활성)</span> : null}
                  {t.history.length > 1 ? <details className="mt-1 text-xs text-neutral-600"><summary>이력 {t.history.length}건</summary><ul>{t.history.map((h) => <li key={h.id} className="tabular-nums">{h.valid_from} ~ {h.valid_to ?? '현재'} · {won(h.price)}</li>)}</ul></details> : null}
                </td>
                <td className="p-2 font-mono text-xs">{t.powertrain?.fuel ?? '-'} · {t.drivetrain ?? '-'}</td>
                <td className="p-2 text-right tabular-nums" data-price>{t.price ? <>{won(t.price.price)}<div className="text-xs text-neutral-500">{t.price.valid_from}부터</div></> : <span className="text-neutral-400">없음</span>}</td>
                <td className="p-2 text-xs">
                  {t.stale ? <span className="rounded bg-amber-100 px-2 py-0.5 text-amber-900" data-stale>확인 필요</span> : <span className="text-emerald-800">확인 {t.verified_at ? kst(t.verified_at) : ''}</span>}
                  <div className="mt-1"><button disabled={busy} className={btn} onClick={() => void run(send('PATCH', `/api/v1/admin/trims/${t.id}`, { verify: true }), '확인일을 오늘로 기록했습니다.')}>오늘 확인함</button></div>
                </td>
                <td className="p-2">
                  <form className="flex flex-wrap items-center gap-1" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(send('POST', `/api/v1/admin/trims/${t.id}/prices`, { price: Number(f.get('price')), valid_from: f.get('valid_from'), source_id: f.get('source_id') || null }), '가격을 추가했습니다. 이전 가격은 하루 전으로 종료됩니다.'); }}>
                    <label className="sr-only" htmlFor={`pr-${t.id}`}>가격(원)</label><input id={`pr-${t.id}`} name="price" type="number" min={1} step={1} required placeholder="가격(원)" className={`${input} w-32`} />
                    <label className="sr-only" htmlFor={`vf-${t.id}`}>적용 시작일</label><input id={`vf-${t.id}`} name="valid_from" type="date" required className={input} />
                    <label className="sr-only" htmlFor={`src-${t.id}`}>출처</label>
                    <select id={`src-${t.id}`} name="source_id" className={`${input} max-w-40`} defaultValue=""><option value="">출처 선택</option>{official.map((o) => <option key={o.id} value={o.id}>{o.title ?? o.canonical_url}</option>)}</select>
                    <button disabled={busy} className={btn}>추가</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length ? <p className="p-4 text-sm text-neutral-500">KR 트림이 없습니다. trims_kr.csv를 시드하거나 아래에서 추가하세요.</p> : null}
      </div>
      <form className="flex flex-wrap items-end gap-2 rounded border bg-white p-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(send('POST', '/api/v1/admin/trims', { generation_id: generationId, name: f.get('name'), fuel: f.get('fuel') || null, drivetrain: f.get('drivetrain') || null }), 'KR 트림을 추가했습니다.'); e.currentTarget.reset(); }}>
        <label className="flex flex-col gap-1 text-sm">트림명(가격표 표기 그대로)<input name="name" required className={input} /></label>
        <label className="flex flex-col gap-1 text-sm">연료<select name="fuel" className={input} defaultValue=""><option value="">미기재</option>{['gasoline', 'diesel', 'phev'].map((x) => <option key={x}>{x}</option>)}</select></label>
        <label className="flex flex-col gap-1 text-sm">구동<select name="drivetrain" className={input} defaultValue=""><option value="">미기재</option>{['RWD', 'AWD', 'FWD'].map((x) => <option key={x}>{x}</option>)}</select></label>
        <button disabled={busy} className={btn}>KR 트림 추가</button>
      </form>
      {msg ? <p role="status" className="text-sm">{msg}</p> : null}
    </section>
  );
}

export function FactPanel({ rows, official }: { rows: FactRow[]; official: Official[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <section aria-labelledby="fact-h" className="flex flex-col gap-3">
      <h2 id="fact-h" className="font-semibold">FACT claim 검증</h2>
      <p className="text-xs text-neutral-500">가격·사양·출시일 주장을 공식 자료와 대조해 기록합니다. 기록은 고칠 수 없고 새로 추가만 됩니다. CONFLICT는 공개되지 않습니다.</p>
      <div className="overflow-x-auto rounded border bg-white">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="bg-neutral-100 text-left text-xs text-neutral-600"><tr><th className="p-2">claim</th><th className="p-2">최근 검증</th><th className="p-2">검증 기록</th></tr></thead>
          <tbody>
            {rows.map((c) => {
              const last = [...c.claim_verifications].sort((a, b) => b.verified_at.localeCompare(a.verified_at))[0];
              return (
                <tr key={c.id} className="border-t align-top" data-fact-id={c.id}>
                  <td className="p-2"><div className="font-mono text-xs text-neutral-600">{c.dimension} · {c.status}</div>{c.paraphrase_ko}</td>
                  <td className="p-2 text-xs" data-verification>{last ? <><b>{last.result}</b> · {last.method}<div className="text-neutral-500">{kst(last.verified_at)} {last.note ?? ''}</div></> : '없음'}</td>
                  <td className="p-2">
                    <form className="flex flex-wrap gap-1" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const err = await send('POST', `/api/v1/admin/claims/${c.id}/verify`, { result: f.get('result'), method: f.get('method'), evidence_source_id: f.get('source') || null, note: f.get('note') || null }); setMsg(err ?? '검증을 기록했습니다.'); if (!err) router.refresh(); }}>
                      <label className="sr-only" htmlFor={`res-${c.id}`}>결과</label><select id={`res-${c.id}`} name="result" className={input}>{['VERIFIED', 'CONFLICT', 'UNVERIFIABLE'].map((x) => <option key={x}>{x}</option>)}</select>
                      <label className="sr-only" htmlFor={`met-${c.id}`}>방법</label><select id={`met-${c.id}`} name="method" className={input}>{['OEM_DOC', 'OFFICIAL_SPEC', 'HUMAN'].map((x) => <option key={x}>{x}</option>)}</select>
                      <label className="sr-only" htmlFor={`src2-${c.id}`}>근거 출처</label><select id={`src2-${c.id}`} name="source" className={`${input} max-w-40`} defaultValue=""><option value="">근거 출처</option>{official.map((o) => <option key={o.id} value={o.id}>{o.title ?? o.canonical_url}</option>)}</select>
                      <label className="sr-only" htmlFor={`note-${c.id}`}>메모</label><input id={`note-${c.id}`} name="note" placeholder="메모" className={`${input} w-40`} />
                      <button className={btn}>기록</button>
                    </form>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length ? <p className="p-4 text-sm text-neutral-500">이 세대의 FACT claim이 없습니다.</p> : null}
      </div>
      {msg ? <p role="status" className="text-sm">{msg}</p> : null}
    </section>
  );
}

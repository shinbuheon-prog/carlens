'use client';
// "시승 전에 이런 점이 궁금한가요?" (00 D-94): the reader ticks questions; each shows this car's review consensus for
// that item (counts, grade copy, up to two approved claims with evidence) and what to check on a test drive.
// It never recommends a car or compares cars; data styling only (CLAUDE.md rule 13).
import { useState } from 'react';
import type { PublicClaim } from '@/lib/public/data';
import { EvidenceButton } from './evidence';

export type ChecklistItem = {
  key: string; question: string; ask: string; dimension: string | null; label: string | null;
  row: { pos: number; neu: number; neg: number; review_count: number; insufficient: boolean } | null; advice: string;
  claims: { claim_id: string; paraphrase_ko: string; polarity: string | null }[];
  deltas: { review: string; kr: string; equivalence: string; notes: string | null }[] | null;
};
const POL: Record<string, string> = { POS: '긍정', NEU: '중립', NEG: '부정' };

export function TestDriveChecklist({ items, claims, contentId }: { items: ChecklistItem[]; claims: PublicClaim[]; contentId: string | null }) {
  const [on, setOn] = useState<Set<string>>(new Set());
  const toggle = (k: string) => setOn((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  return (
    <section aria-labelledby="check-h" className="flex flex-col gap-3" data-checklist>
      <div>
        <h2 id="check-h" className="text-lg font-semibold">시승 전에 이런 점이 궁금한가요?</h2>
        <p className="text-sm text-neutral-600">궁금한 항목을 고르면 이 차의 리뷰 합의와 시승 때 확인할 점을 보여 줍니다.</p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">궁금한 항목</legend>
        {items.map((i) => (
          <label key={i.key} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded border px-3 text-sm ${on.has(i.key) ? 'border-neutral-900 bg-neutral-50' : ''}`}>
            <input type="checkbox" checked={on.has(i.key)} onChange={() => toggle(i.key)} data-check={i.key} />{i.question}
          </label>
        ))}
      </fieldset>
      {items.filter((i) => on.has(i.key)).map((i) => (
        <div key={i.key} className="rounded border p-3 text-sm" data-check-panel={i.key}>
          <p className="font-medium">{i.question}</p>
          {i.row && !i.row.insufficient && i.row.review_count > 0 ? (
            <p className="mt-1 text-neutral-700">
              {i.label} · 리뷰 {i.row.review_count}편 중 긍정 {i.row.pos} · 중립 {i.row.neu} · 부정 {i.row.neg} — <span data-advice>{i.advice}</span>
            </p>
          ) : i.deltas ? null : <p className="mt-1 text-neutral-700" data-advice>{i.advice}</p>}
          {i.deltas ? (
            i.deltas.length
              ? <ul className="mt-1 list-disc pl-5 text-neutral-700">{i.deltas.map((d, k) => <li key={k}>리뷰 차량 {d.review} → 국내 {d.kr} ({d.equivalence}){d.notes ? `: ${d.notes}` : ''}</li>)}</ul>
              : <p className="mt-1 text-neutral-700">국내 트림과 연결된 해외 리뷰 트림이 아직 없습니다.</p>
          ) : null}
          {i.claims.length ? (
            <ul className="mt-2 flex flex-col gap-1">{i.claims.map((c) => <li key={c.claim_id} className="flex gap-2"><span className="shrink-0 rounded border px-1 text-[11px]">{c.polarity ? POL[c.polarity] : '사실'}</span><span>{c.paraphrase_ko}</span></li>)}</ul>
          ) : null}
          <p className="mt-2 rounded bg-neutral-50 p-2"><b>시승 때 확인:</b> {i.ask}</p>
          {i.dimension ? <div className="mt-2"><EvidenceButton dimension={i.dimension} claims={claims} contentId={contentId} label="근거 모두 보기" /></div> : null}
        </div>
      ))}
    </section>
  );
}

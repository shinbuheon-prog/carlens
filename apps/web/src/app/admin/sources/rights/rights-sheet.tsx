'use client';
// Rights sheet rows: one choice per source (none preselected), a per-generation shortcut that fills the empty choices,
// an in-page confirmation, then one rights call per chosen source (same endpoint as the Source Inbox, as HUMAN).
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export type RightsSource = { id: string; kind: string; url: string; publisher: string | null; country: string | null; language: string | null; title: string | null; date: string | null; robots: boolean };
export type RightsGroup = { slug: string; name: string; tier: string; publishers: number; countries: number; sources: RightsSource[] };
const CHOICES = [
  { v: 'LINK_ONLY', label: '링크만' },
  { v: 'LICENSED', label: '이용 허락' },
  { v: 'RESTRICTED', label: '쓰지 않음' },
] as const;

export function RightsSheet({ groups, minSources, minCountries }: { groups: RightsGroup[]; minSources: number | null; minCountries: number | null }) {
  const router = useRouter();
  const [pick, setPick] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const chosen = Object.entries(pick).filter(([, v]) => v);
  const set = (id: string, v: string) => setPick((p) => ({ ...p, [id]: p[id] === v ? '' : v }));
  const fillEmpty = (g: RightsGroup, v: string) => setPick((p) => ({ ...p, ...Object.fromEntries(g.sources.filter((s) => !p[s.id]).map((s) => [s.id, v])) }));
  // what the group would reach if the chosen usable rights are confirmed
  const projected = (g: RightsGroup) => {
    const ok = g.sources.filter((s) => pick[s.id] === 'LINK_ONLY' || pick[s.id] === 'LICENSED');
    return { add: ok.length, publishers: new Set(ok.map((s) => s.publisher).filter(Boolean)).size, countries: new Set(ok.map((s) => s.country).filter(Boolean)).size };
  };

  async function confirm() {
    setBusy(true);
    let ok = 0;
    const errors: string[] = [];
    for (const [id, v] of chosen) {
      const res = await fetch(`/api/v1/admin/sources/${id}/rights`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rights_status: v }) });
      if (res.ok) ok += 1;
      else { const j = (await res.json().catch(() => ({}))) as { error?: { code?: string; message?: string } }; errors.push(`${j.error?.code ?? res.status}: ${j.error?.message ?? ''}`); }
    }
    setBusy(false);
    setConfirming(false);
    setPick({});
    setMsg(errors.length ? `확정 ${ok}건, 실패 ${errors.length}건: ${errors[0]}` : `확정 ${ok}건. Source Inbox의 RIGHTS_CHECK 목록에서 수집(Ingest)을 실행하세요.`);
    router.refresh();
  }

  if (!groups.length) return <p className="rounded border bg-white p-6 text-sm text-neutral-600">권리 확인을 기다리는 소스가 없습니다.</p>;
  return (
    <div className="flex flex-col gap-4 pb-24">
      {groups.map((g) => {
        const p = projected(g);
        return (
          <section key={g.slug} className="rounded border bg-white" data-rights-group={g.slug}>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
              <div>
                <h2 className="font-semibold">{g.name} {g.tier ? <span className="ml-1 rounded border px-1 font-mono text-[10px]">{g.tier}</span> : null}</h2>
                <p className="text-xs text-neutral-600" data-gate-progress>
                  권리 확인된 출처 {g.publishers}{minSources != null ? `/${minSources}` : ''}곳 · {g.countries}{minCountries != null ? `/${minCountries}` : ''}개국
                  {p.add ? <> · 이번에 고른 사용 가능 {p.add}건(매체 {p.publishers} · {p.countries}개국)</> : null}
                </p>
              </div>
              <div className="flex gap-2 text-xs">
                <button type="button" className="min-h-9 rounded border px-2" onClick={() => fillEmpty(g, 'LINK_ONLY')}>빈 칸 모두 &apos;링크만&apos;</button>
                <button type="button" className="min-h-9 rounded border px-2" onClick={() => setPick((x) => ({ ...x, ...Object.fromEntries(g.sources.map((s) => [s.id, ''])) }))}>이 차종 선택 지우기</button>
              </div>
            </header>
            <ul className="divide-y">
              {g.sources.map((s) => (
                <li key={s.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between" data-rights-source={s.id}>
                  <div className="min-w-0">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="break-words text-sm text-blue-700 underline">{s.title ?? s.url}</a>
                    <p className="text-xs text-neutral-600">{[s.kind, s.publisher, s.country, s.language, s.date].filter(Boolean).join(' · ')}{s.robots ? <span className="ml-1 text-amber-700">· robots 불허(LINK_ONLY 권장)</span> : null}</p>
                  </div>
                  <div role="radiogroup" aria-label="권리" className="flex shrink-0 gap-1">
                    {CHOICES.map((c) => (
                      <button key={c.v} type="button" role="radio" aria-checked={pick[s.id] === c.v} onClick={() => set(s.id, c.v)} data-choice={c.v}
                        className={`min-h-9 rounded border px-2 text-xs ${pick[s.id] === c.v ? (c.v === 'RESTRICTED' ? 'border-red-700 bg-red-50 text-red-800' : 'border-neutral-900 bg-neutral-900 text-white') : 'bg-white'}`}>{c.label}</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
          {msg ? <span role="status">{msg}</span> : <span>{chosen.length}건 선택</span>}
          {confirming ? (
            <span className="flex flex-wrap items-center gap-2" data-rights-confirm-box>
              <span>선택한 {chosen.length}건의 권리를 내 이름으로 확정합니다.</span>
              <button type="button" disabled={busy} className="min-h-11 rounded bg-neutral-900 px-4 text-white disabled:opacity-40" onClick={() => void confirm()} data-rights-confirm>{busy ? '확정 중…' : '확정'}</button>
              <button type="button" disabled={busy} className="min-h-11 rounded border px-4" onClick={() => setConfirming(false)}>취소</button>
            </span>
          ) : (
            <button type="button" disabled={!chosen.length} className="min-h-11 rounded bg-neutral-900 px-4 text-white disabled:opacity-40" onClick={() => { setMsg(null); setConfirming(true); }} data-rights-start>권리 확정하기</button>
          )}
        </div>
      </div>
    </div>
  );
}

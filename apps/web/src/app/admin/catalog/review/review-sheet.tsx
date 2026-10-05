'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BlurEditor } from '../blur-editor';

export type ReviewPhoto = { id: string; thumb: string | null; source: string; license: string; author: string | null; alt: string | null; group: string; groupSlug: string; regions: { x: number; y: number; w: number; h: number }[] };

// heroOnly: the first photo of each generation (sort_order 10 = front 3/4) — the one cards and hub headers show —
// so one pass over ~60 photos puts a real photo on every card; the rest can be checked later
export function ReviewSheet({ photos: all }: { photos: ReviewPhoto[] }) {
  const [heroOnly, setHeroOnly] = useState(false);
  const photos = useMemo(() => (heroOnly ? all.filter((p, i) => all.findIndex((q) => q.groupSlug === p.groupSlug) === i) : all), [all, heroOnly]);
  const router = useRouter();
  const [off, setOff] = useState<Set<string>>(new Set());
  const [stage, setStage] = useState<'idle' | 'confirm' | 'checking' | 'copying'>('idle');
  const [msg, setMsg] = useState<string | null>(null);
  const groups = useMemo(() => {
    const m = new Map<string, ReviewPhoto[]>();
    for (const p of photos) m.set(p.groupSlug, [...(m.get(p.groupSlug) ?? []), p]); // one generation per group, even if names repeat
    return [...m.entries()];
  }, [photos]);
  const selected = photos.filter((p) => !off.has(p.id));
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const setGroup = (ps: ReviewPhoto[], on: boolean) => setOff((s) => { const n = new Set(s); for (const p of ps) { if (on) n.delete(p.id); else n.add(p.id); } return n; });

  const run = async () => {
    setStage('checking'); setMsg(null);
    let checked = 0;
    const failed: string[] = [];
    const ids = selected.map((p) => p.id);
    for (let i = 0; i < ids.length; i += 50) {
      const r = await fetch('/api/v1/admin/catalog/images/check-bulk', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ids: ids.slice(i, i + 50) }) });
      const j = (await r.json().catch(() => ({}))) as { checked?: number; failed?: { message: string }[]; error?: { message: string } };
      if (!r.ok) { failed.push(j.error?.message ?? String(r.status)); break; }
      checked += j.checked ?? 0;
      failed.push(...(j.failed ?? []).map((f) => f.message));
    }
    // D-91: copy into our bucket, 10 per call, until a call copies nothing
    setStage('copying');
    let copied = 0;
    for (let k = 0; k < 30; k++) {
      setMsg(`확인 ${checked}장 · 저장소 복사 ${copied}장…`);
      const r = await fetch('/api/v1/admin/catalog/images/mirror', { method: 'POST' });
      const j = (await r.json().catch(() => ({}))) as { copied?: number };
      if (!r.ok || !j.copied) break;
      copied += j.copied;
    }
    setMsg(`확인 ${checked}장 · 저장소 복사 ${copied}장${failed.length ? ` · 실패 ${failed.length}건 (${failed[0]})` : ''}`);
    setStage('idle'); setOff(new Set()); router.refresh();
  };

  if (!photos.length) return <p className="text-sm text-neutral-600" role="status">확인 대기 사진이 없습니다.{msg ? ` ${msg}` : ''}</p>;
  const busy = stage === 'checking' || stage === 'copying';
  return (
    <div className="flex flex-col gap-5" data-review-sheet>
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded border bg-white p-3 text-sm shadow-sm">
        <span className="tabular-nums">선택 {selected.length} / {photos.length}장</span>
        <button type="button" disabled={busy} aria-pressed={heroOnly} className={`min-h-9 rounded border px-3 text-xs ${heroOnly ? 'border-neutral-900 bg-neutral-900 text-white' : ''}`} onClick={() => { setHeroOnly((v) => !v); setOff(new Set()); }} data-hero-only>
          {heroOnly ? `대표 사진만 보는 중 (차종 ${photos.length}개)` : '차종별 대표 사진 1장만 (빠른 확인)'}
        </button>
        <button type="button" disabled={busy} className="min-h-9 rounded border px-3 text-xs" onClick={() => setOff(new Set())}>전체 선택</button>
        <button type="button" disabled={busy} className="min-h-9 rounded border px-3 text-xs" onClick={() => setOff(new Set(photos.map((p) => p.id)))}>전체 해제</button>
        {stage === 'confirm' ? (
          <>
            <span>선택한 {selected.length}장을 내 이름으로 확인합니다.</span>
            <button type="button" className="min-h-9 rounded bg-emerald-700 px-3 text-xs text-white" onClick={run} data-review-confirm>확인 확정</button>
            <button type="button" className="min-h-9 rounded border px-3 text-xs" onClick={() => setStage('idle')}>취소</button>
          </>
        ) : (
          <button type="button" disabled={!selected.length || busy} className="min-h-9 rounded bg-neutral-900 px-3 text-xs text-white disabled:opacity-40" onClick={() => setStage('confirm')} data-review-start>
            {stage === 'checking' ? '확인 중…' : stage === 'copying' ? '복사 중…' : `선택한 ${selected.length}장 확인`}
          </button>
        )}
        {msg ? <span className="text-xs text-neutral-600" role="status">{msg}</span> : null}
      </div>
      {groups.map(([slug, ps]) => {
        const name = ps[0]!.group;
        const anyOff = ps.some((p) => off.has(p.id));
        return (
          <section key={slug} className="flex flex-col gap-2" data-review-group={slug}>
            <div className="flex items-center gap-3">
              <h2 className="font-semibold">{name}</h2>
              <button type="button" className="text-xs underline" onClick={() => setGroup(ps, anyOff)}>{anyOff ? '이 차종 모두 선택' : '이 차종 모두 해제'}</button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {ps.map((p) => {
                const on = !off.has(p.id);
                return (
                  <div key={p.id} className={`flex flex-col overflow-hidden rounded border-2 bg-white ${on ? 'border-emerald-600' : 'border-neutral-200 opacity-50'}`} data-review-photo={p.id}>
                    <button type="button" onClick={() => toggle(p.id)} aria-pressed={on} aria-label={`${p.alt ?? name} ${on ? '선택됨' : '선택 안 됨'}`}>
                      {p.thumb ? <img src={p.thumb} alt={p.alt ?? ''} loading="lazy" className="aspect-video w-full object-cover" /> : <div className="aspect-video bg-neutral-100" />}
                    </button>
                    <div className="flex items-start gap-2 p-2 text-xs">
                      <input type="checkbox" className="mt-0.5 h-4 w-4" checked={on} onChange={() => toggle(p.id)} aria-label="이 사진 확인" />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span>{p.author ?? '작성자 미표기'} · {p.license}</span>
                        <a className="truncate text-blue-700 underline" href={p.source} target="_blank" rel="noopener noreferrer">Commons 원본 보기</a>
                      </span>
                    </div>
                    <div className="px-2 pb-2"><BlurEditor id={p.id} src={p.thumb} regions={p.regions} /></div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

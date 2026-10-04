'use client';
// Plate blur editor (00 D-91): drag rectangles over plates on the photo; saved as fractions of the image size.
// The server blurs them when it copies the photo into our bucket; until then a marked photo is not public.
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Region = { x: number; y: number; w: number; h: number };

export function BlurEditor({ id, src, regions: initial }: { id: string; src: string | null; regions: Region[] }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [regions, setRegions] = useState<Region[]>(initial);
  const [draft, setDraft] = useState<Region | null>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }): Region => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const save = async (next: Region[]) => {
    setBusy(true); setMsg(null);
    const r = await fetch(`/api/v1/admin/catalog/images/${id}/blur`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ regions: next }) });
    const j = (await r.json().catch(() => ({}))) as { error?: { message: string } };
    setBusy(false);
    setMsg(r.ok ? (next.length ? `${next.length}곳 저장 · 확인한 사진이면 흐림 처리해 다시 복사합니다` : '가리기 해제') : `오류: ${j.error?.message ?? r.status}`);
    if (r.ok) router.refresh();
  };

  if (!src) return null;
  return (
    <div className="flex flex-col gap-1" data-blur-editor={id}>
      <button type="button" className="self-start text-xs underline" onClick={() => setOpen((o) => !o)}>
        {open ? '닫기' : `번호판 가리기${regions.length ? ` (${regions.length})` : ''}`}
      </button>
      {open ? (
        <div className="flex flex-col gap-2 rounded border bg-neutral-50 p-2">
          <p className="text-[11px] text-neutral-600">사진 위에서 번호판을 드래그해 사각형을 그리세요. 여러 곳 가능(최대 8). 저장하면 공개 사진은 흐림 처리된 복사본으로만 나갑니다.</p>
          <div ref={box} className="relative w-full touch-none select-none overflow-hidden rounded" style={{ cursor: 'crosshair' }}
            onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture?.(e.pointerId); const p = at(e); setStart(p); setDraft({ ...p, w: 0, h: 0 }); }}
            onPointerMove={(e) => { if (start) setDraft(rect(start, at(e))); }}
            onPointerUp={(e) => { if (start) { const r = rect(start, at(e)); if (r.w > 0.01 && r.h > 0.01 && regions.length < 8) setRegions((x) => [...x, r]); } setStart(null); setDraft(null); }}
            data-blur-canvas>
            <img src={src} alt="" draggable={false} className="block w-full" />
            {[...regions, ...(draft ? [draft] : [])].map((r, k) => (
              <div key={k} className="absolute border-2 border-rose-600 bg-rose-600/25 backdrop-blur-sm" style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" disabled={busy} className="min-h-8 rounded bg-neutral-900 px-3 text-white disabled:opacity-40" onClick={() => save(regions)} data-blur-save>저장</button>
            <button type="button" disabled={busy || !regions.length} className="min-h-8 rounded border px-3 disabled:opacity-40" onClick={() => setRegions((x) => x.slice(0, -1))}>마지막 사각형 지우기</button>
            <button type="button" disabled={busy || !regions.length} className="min-h-8 rounded border px-3 disabled:opacity-40" onClick={() => { setRegions([]); void save([]); }}>모두 해제</button>
            {msg ? <span role="status" className="text-neutral-600">{msg}</span> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

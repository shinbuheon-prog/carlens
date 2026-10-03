'use client';
// Dream Garage client state (00 D-85): one fetch per page, shared by every ♡ button and the header counter.
import { useEffect, useSyncExternalStore } from 'react';
import { track } from '@/lib/events/track';

type State = { loaded: boolean; slugs: string[]; error: string | null };
let state: State = { loaded: false, slugs: [], error: null };
const listeners = new Set<() => void>();
let loading: Promise<void> | null = null;

function set(next: Partial<State>) { state = { ...state, ...next }; for (const l of listeners) l(); }
function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function loadGarage(): Promise<void> {
  if (!loading) {
    loading = fetch('/api/v1/garage', { cache: 'no-store' })
      .then(async (r) => { const j = (await r.json()) as { generations?: string[] }; set({ loaded: true, slugs: j.generations ?? [] }); })
      .catch(() => set({ loaded: true, error: 'Garage를 불러오지 못했습니다' }));
  }
  return loading;
}

export function useGarage(): State {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => { void loadGarage(); }, []);
  return s;
}

export async function toggleGarage(slug: string, surface: string): Promise<void> {
  const saved = state.slugs.includes(slug);
  // optimistic, then the server's list wins
  set({ slugs: saved ? state.slugs.filter((x) => x !== slug) : [slug, ...state.slugs], error: null });
  try {
    const r = saved
      ? await fetch(`/api/v1/garage?generation=${encodeURIComponent(slug)}`, { method: 'DELETE' })
      : await fetch('/api/v1/garage', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ generation: slug, surface }) });
    const j = (await r.json().catch(() => ({}))) as { generations?: string[]; error?: { message: string } };
    if (!r.ok) throw new Error(j.error?.message ?? String(r.status));
    set({ slugs: j.generations ?? state.slugs });
    track(saved ? 'UNSAVE' : 'SAVE', { payload: { generation: slug, surface } });
  } catch (e) {
    set({ slugs: saved ? [slug, ...state.slugs] : state.slugs.filter((x) => x !== slug), error: `저장하지 못했습니다 (${(e as Error).message})` });
  }
}

export function SaveButton({ slug, name, surface, size = 'md' }: { slug: string; name: string; surface: string; size?: 'md' | 'lg' }) {
  const g = useGarage();
  const saved = g.slugs.includes(slug);
  const dim = size === 'lg' ? 'h-12 px-4 text-base' : 'h-11 w-11 justify-center';
  return (
    <button type="button" aria-pressed={saved} aria-label={`${name} ${saved ? 'Garage에서 빼기' : 'Garage에 저장'}`} data-save={slug}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); void toggleGarage(slug, surface); }}
      className={`inline-flex items-center gap-2 rounded-full border bg-white/95 ${dim} ${saved ? 'border-[var(--cl-heart)] text-[var(--cl-heart)]' : 'border-[var(--cl-line)] text-[var(--cl-ink-2)]'}`}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.9 4.5c2.1 0 3.6 1.1 5.1 3 1.5-1.9 3-3 5.1-3 3.9 0 6 3.9 4.5 7.3C19.5 16.4 12 21 12 21z" /></svg>
      {size === 'lg' ? <span>{saved ? '저장됨' : 'Garage에 저장'}</span> : null}
    </button>
  );
}

export function GarageCount() {
  const g = useGarage();
  return <span className="cl-num" data-garage-count>{g.loaded ? g.slugs.length : ''}</span>;
}

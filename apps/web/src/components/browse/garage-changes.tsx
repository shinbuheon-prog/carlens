'use client';
// Track G · G3-1: "마지막 방문 이후 바뀐 공식 정보" on /garage. The previous visit's facts are kept in this browser's
// localStorage only (no server copy, no contact details); every read and write is wrapped so a blocked or empty
// storage simply shows nothing. First visit or no change: nothing renders.
import { useEffect, useRef, useState } from 'react';
import { garageChanges, parseSnapshot, SNAPSHOT_KEY, snapshotOf, type CarChange, type CarFacts } from '@/lib/public/garage-changes';

export function GarageChanges({ cars }: { cars: CarFacts[] }) {
  const [changes, setChanges] = useState<CarChange[]>([]);
  const [since, setSince] = useState<string | null>(null);
  const done = useRef<string | null>(null); // Strict Mode runs effects twice: compare once per data, before writing
  const key = cars.map((c) => `${c.generation_slug}:${c.start_price}:${c.top_price}:${c.priced_trim_count}:${c.prices_verified_at}`).join('|');
  useEffect(() => {
    if (!cars.length || done.current === key) return;
    done.current = key;
    let prev = null;
    try { prev = parseSnapshot(window.localStorage.getItem(SNAPSHOT_KEY)); } catch { /* storage blocked */ }
    setChanges(garageChanges(prev, cars));
    setSince(prev?.at ?? null);
    try { window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshotOf(cars, new Date().toISOString()))); } catch { /* storage blocked */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!changes.length) return null;
  return (
    <section aria-labelledby="garage-changes-h" className="mb-6 rounded-2xl border border-[var(--cl-line)] bg-white p-4" data-garage-changes>
      <h2 id="garage-changes-h" className="text-base font-semibold">마지막 방문{since ? `(${since.slice(0, 10).replace(/-/g, '.')})` : ''} 이후 바뀐 공식 정보</h2>
      <ul className="mt-2 flex flex-col gap-2 text-sm">
        {changes.map((c) => (
          <li key={c.generation_slug} data-garage-change={c.generation_slug}>
            <span className="font-medium">{c.name}</span>
            <span className="text-[var(--cl-ink-2)]"> · {c.lines.join(' · ')}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-[var(--cl-muted)]">이 브라우저에 남긴 지난 방문 기록과 비교했습니다. 기록은 이 기기에만 있고 carlens 서버로 보내지 않습니다.</p>
    </section>
  );
}

'use client';
// Evidence drawer (04 §1, T8.2): an axis opens the list of its approved claims; a claim shows its sources with the
// reviewed trim, mapping, locator and the original link. Paraphrases only, never the original text (05 §1).
// Events: CLAIM_CLICK when a claim is opened, SOURCE_CLICK on an original link, VIEW once per page.
import { useEffect, useRef, useState } from 'react';
import { track } from '@/lib/events/track';
import { DIM_LABEL, EQUIV_LABEL } from '@/lib/public/labels';
import type { PublicClaim } from '@/lib/public/data';
import { youtubeId } from '@carlens/schemas/video';

type Evidence = { locator_type: string; locator_value: string; url: string; source_type?: string; publisher: string | null; country: string | null; published_at: string | null };
const POL: Record<string, string> = { POS: '긍정', NEU: '중립', NEG: '부정' };
const LOC: Record<string, string> = { PARAGRAPH: '문단', TIMESTAMP: '시각', PAGE: '쪽', QUOTE_HASH: '인용 해시' };

export function TrackView({ contentId, pageType }: { contentId: string; pageType: string }) {
  const sent = useRef(false);
  useEffect(() => { if (!sent.current) { sent.current = true; track('VIEW', { content_id: contentId, payload: { page_type: pageType } }); } }, [contentId, pageType]);
  return null;
}

export function SourceLink({ href, contentId, children, kind = 'SOURCE_CLICK', className, payload }: { href: string; contentId: string | null; children: React.ReactNode; kind?: 'SOURCE_CLICK' | 'OUTBOUND_CLICK'; className?: string; payload?: Record<string, unknown> }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className ?? 'text-blue-700 underline'} data-source-link onClick={() => track(kind, { content_id: contentId, payload: { host: safeHost(href), ...payload } })}>{children}</a>;
}

// S14: a video reviewer's point at a given second. The link opens YouTube at that time; the player is added only
// after a click (youtube-nocookie, D-55), so the page itself makes no YouTube request.
function VideoEvidence({ e, contentId }: { e: Evidence; contentId: string | null }) {
  const [play, setPlay] = useState(false);
  const id = youtubeId(e.url);
  const start = Number(new URL(e.url).searchParams.get('t')?.replace(/s$/, '') ?? 0) || 0;
  return (
    <span className="flex flex-col gap-1" data-video-evidence>
      <span>
        <SourceLink href={e.url} contentId={contentId} payload={{ kind: 'VIDEO_TIMESTAMP', at: e.locator_value }}>{e.publisher ?? '영상'} · {e.locator_value} ↗</SourceLink>
        {e.country ? ` (${e.country})` : ''}{e.published_at ? ` · ${e.published_at.slice(0, 10)}` : ''}
        {id && !play ? <button type="button" className="ml-2 underline" onClick={() => setPlay(true)} data-video-play>여기서 재생</button> : null}
      </span>
      {id && play ? <iframe className="aspect-video w-full rounded" src={`https://www.youtube-nocookie.com/embed/${id}?start=${start}&autoplay=1`} title={`${e.publisher ?? '영상'} ${e.locator_value}`} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" /> : null}
    </span>
  );
}
const safeHost = (u: string) => { try { return new URL(u).hostname; } catch { return null; } };

function ClaimItem({ c, contentId }: { c: PublicClaim; contentId: string | null }) {
  const [open, setOpen] = useState(false);
  const [ev, setEv] = useState<Evidence[] | null>(null);
  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      track('CLAIM_CLICK', { content_id: contentId, dimension: c.dimension, payload: { claim_id: c.claim_id } });
      if (!ev) {
        const res = await fetch(`/api/v1/claims/${c.claim_id}/evidence`).catch(() => null);
        if (res?.ok) setEv(((await res.json()) as { evidence: Evidence[] }).evidence);
        else setEv([{ locator_type: c.locator_type, locator_value: c.locator_value, url: c.canonical_url, publisher: c.publisher, country: c.country_code, published_at: c.published_at }]);
      }
    }
  }
  return (
    <li className="border-t py-2" data-claim={c.claim_id}>
      <button type="button" aria-expanded={open} onClick={() => void toggle()} className="flex min-h-11 w-full items-start gap-2 text-left text-sm">
        <span className="mt-0.5 shrink-0 rounded border px-1 text-[11px]">{c.polarity ? POL[c.polarity] : '사실'}</span>
        <span>{c.paraphrase_ko}</span>
      </button>
      {open ? (
        <div className="ml-8 mt-1 flex flex-col gap-1 text-xs text-neutral-700" data-evidence-detail>
          <p>리뷰 트림: {c.reviewed_trim_name ?? '미상'}{c.mapping_equivalence ? ` · 한국 트림과 ${EQUIV_LABEL[c.mapping_equivalence]}` : ''}{c.review_market_code ? ` · ${c.review_market_code} 시장` : ''}</p>
          {(ev ?? []).map((e) => e.locator_type === 'TIMESTAMP' && youtubeId(e.url) ? <VideoEvidence key={`${e.url}${e.locator_value}`} e={e} contentId={contentId} /> : (
            <p key={`${e.url}${e.locator_value}`}>
              {e.publisher ?? '출처'}{e.country ? ` (${e.country})` : ''}{e.published_at ? ` · ${e.published_at.slice(0, 10)}` : ''} · {LOC[e.locator_type] ?? e.locator_type} {e.locator_value} ·{' '}
              <SourceLink href={e.url} contentId={contentId}>원문 보기</SourceLink>
            </p>
          ))}
        </div>
      ) : null}
    </li>
  );
}

// Button that opens the drawer for one axis (and, on compare, both cars)
export function EvidenceButton({ dimension, claims, contentId, label = '근거 보기' }: { dimension: string; claims: PublicClaim[]; contentId: string | null; label?: string }) {
  const [open, setOpen] = useState(false);
  const list = claims.filter((c) => c.dimension === dimension);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); else dialog.current?.close(); }, [open]);
  if (!list.length) return null;
  const bySlug = [...new Set(list.map((c) => c.generation_slug))];
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded border px-2 text-xs" data-open-evidence={dimension}>{label} ({list.length})</button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-label={`${DIM_LABEL[dimension]} 근거`} className="m-0 ml-auto h-full max-h-none w-full max-w-md p-0 backdrop:bg-black/30" data-evidence-drawer>
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between border-b p-3">
            <h2 className="font-semibold">{DIM_LABEL[dimension]} · 근거 {list.length}건</h2>
            <button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded border px-3 text-sm">닫기</button>
          </div>
          <div className="overflow-y-auto p-3">
            <p className="text-xs text-neutral-500">원문은 옮기지 않고 요약과 위치, 원문 링크만 보여 줍니다.</p>
            {bySlug.map((slug) => (
              <section key={slug} className="mt-3">
                <h3 className="text-sm font-semibold">{slug.toUpperCase()}</h3>
                <ul>{list.filter((c) => c.generation_slug === slug).map((c) => <ClaimItem key={c.claim_id} c={c} contentId={contentId} />)}</ul>
              </section>
            ))}
          </div>
        </div>
      </dialog>
    </>
  );
}

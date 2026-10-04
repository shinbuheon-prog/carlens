'use client';
// Client parts of the Source Inbox. They call the admin API with the signed-in session cookie.
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { parseTimestampNotes } from '@carlens/schemas/video';
import type { SourceRow } from './page';

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json } as { status: number; json: Record<string, unknown> & { error?: { code: string; message: string } } };
}

export function SourceForm({ generations }: { generations: { slug: string; code: string }[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [type, setType] = useState('ARTICLE');
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v).trim() || null]));
    const r = await post('/api/v1/admin/sources', body);
    setBusy(false);
    if (r.status === 201) {
      // S14: oEmbed could not read the video -> the editor fills title and channel by hand
      const hint = r.json.oembed === 'USED' ? ' 영상 제목·채널은 YouTube oEmbed에서 가져왔습니다.' : '';
      setMsg({ ok: true, text: `등록했습니다. 권리를 확인한 뒤 수집하세요.${hint}` }); (e.target as HTMLFormElement).reset(); setType('ARTICLE'); router.refresh();
    }
    else setMsg({ ok: false, text: r.status === 409 ? '이미 등록된 URL입니다.' : `${r.json.error?.code ?? r.status}: ${r.json.error?.message ?? ''}` });
  }
  const label = 'flex flex-col gap-1 text-sm';
  const input = 'min-h-11 rounded border bg-white px-2';
  return (
    <section aria-labelledby="reg-h" className="rounded border bg-white p-4">
      <h2 id="reg-h" className="font-semibold">소스 등록</h2>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>URL<input name="url" type="url" required className={input} placeholder="https://" /></label>
        <label className={label}>유형
          <select name="source_type" className={input} value={type} onChange={(e) => setType(e.target.value)}>
            {['ARTICLE', 'VIDEO', 'NEWS', 'RECALL'].map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className={label}>수집 방식
          <select name="ingestion_method" className={input} key={type} defaultValue={type === 'VIDEO' ? 'MANUAL_NOTE' : 'ARTICLE'}>
            {(type === 'VIDEO' ? ['MANUAL_NOTE'] : ['ARTICLE', 'MANUAL_TEXT', 'MANUAL_NOTE']).map((m) => <option key={m}>{m}</option>)}
          </select>
        </label>
        <label className={label}>세대<select name="generation_slug" className={input} defaultValue=""><option value="">미정</option>{generations.map((g) => <option key={g.slug} value={g.slug}>{g.code} ({g.slug})</option>)}</select></label>
        <label className={label}>국가(2자)<input name="country_code" className={input} maxLength={2} pattern="[A-Z]{2}" placeholder="KR" /></label>
        <label className={label}>매체<input name="publisher" className={input} /></label>
        <label className={label}>언어<input name="language" className={input} placeholder="ko" /></label>
        <label className={label}>제목<input name="title" className={input} /></label>
        <label className={label}>게시일<input name="published_at" type="date" className={input} /></label>
        <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-4">
          <button disabled={busy} className="min-h-11 rounded bg-neutral-900 px-4 font-semibold text-white disabled:opacity-50">등록</button>
          {msg ? <p role="status" className={`text-sm ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</p> : null}
        </div>
      </form>
      <p className="mt-2 text-xs text-neutral-500">영상은 다운로드·자막 수집 없이 시청 노트(MANUAL_NOTE)로만 넣습니다. 유튜브 링크(watch·youtu.be·shorts)는 하나의 주소로 정리하고, 제목·채널을 비워 두면 YouTube oEmbed로 채웁니다. 권리는 등록 뒤 사람이 확인합니다.</p>
    </section>
  );
}

export function SourceActions({ row }: { row: SourceRow }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const needsText = row.status === 'RIGHTS_CHECK' && (row.ingestion_method !== 'ARTICLE' || !!row.fetch_error);
  const isVideo = row.source_type === 'VIDEO';
  const [notes, setNotes] = useState('');
  const parsed = isVideo && notes.trim() ? parseTimestampNotes(notes) : null;
  async function act(url: string, body: unknown) {
    setBusy(true); setMsg(null);
    const r = await post(url, body);
    setBusy(false);
    const lines = (r.json.error as { details?: { lines?: { line: number; message: string }[] } } | undefined)?.details?.lines;
    if (r.status >= 400) setMsg(lines?.length ? lines.map((l) => `${l.line}행: ${l.message}`).join(' / ') : `${r.json.error?.code ?? r.status}: ${r.json.error?.message ?? ''}`);
    else if (r.json.status === 'NEEDS_HUMAN') setMsg(`사람 확인 필요: ${String(r.json.reason)}`);
    else if (r.json.status === 'FETCH_FAILED') setMsg(`수집 실패(${String(r.json.fetch_error)}). 아래에 본문을 붙여 넣어 MANUAL_TEXT로 넣을 수 있습니다.`);
    router.refresh();
  }
  const btn = 'min-h-11 rounded border px-3 text-sm disabled:opacity-50';
  return (
    <div className="flex flex-col gap-2">
      {row.status === 'NEW' ? (
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('rights_status'); void act(`/api/v1/admin/sources/${row.id}/rights`, { rights_status: v }); }}>
          <label className="sr-only" htmlFor={`rights-${row.id}`}>권리</label>
          <select id={`rights-${row.id}`} name="rights_status" className="min-h-11 rounded border px-2 text-sm" defaultValue="LINK_ONLY">
            {['LINK_ONLY', 'LICENSED', 'OWN', 'RESTRICTED'].map((x) => <option key={x}>{x}</option>)}
          </select>
          <button disabled={busy} className={btn}>권리 확인</button>
        </form>
      ) : null}
      {row.status === 'RIGHTS_CHECK' && !needsText ? <button disabled={busy} className={btn} onClick={() => void act(`/api/v1/admin/sources/${row.id}/ingest`, {})}>Ingest</button> : null}
      {needsText ? (
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); const t = new FormData(e.currentTarget).get('text'); void act(`/api/v1/admin/sources/${row.id}/ingest`, { text: t }); }}>
          <label htmlFor={`text-${row.id}`} className="text-xs text-neutral-600">{row.ingestion_method === 'MANUAL_NOTE' ? '시청 노트' : '본문 붙여 넣기 (MANUAL_TEXT)'}</label>
          {isVideo ? <p className="max-w-72 text-xs text-neutral-500">한 줄에 하나씩, 영상 시간으로 시작해 적으세요. 예: <code>02:31 3열 무릎 공간이 넉넉하다고 말함</code> (mm:ss 또는 h:mm:ss). 시간이 없는 줄에서 나온 claim은 사람 확인으로 갑니다. 영상 대사를 옮겨 적지 말고 요지만 쓰세요.</p> : null}
          <textarea id={`text-${row.id}`} name="text" required rows={isVideo ? 8 : 4} className="w-72 rounded border p-2 text-sm" value={isVideo ? notes : undefined} onChange={isVideo ? (e) => setNotes(e.target.value) : undefined} data-video-notes={isVideo ? row.id : undefined} />
          {parsed ? <p className={`max-w-72 text-xs ${parsed.errors.length ? 'text-red-700' : 'text-neutral-600'}`} data-notes-check>{parsed.errors.length ? parsed.errors.map((x) => `${x.line}행: ${x.message}`).join(' / ') : `시간 있는 줄 ${parsed.lines.filter((l) => l.t !== null).length} · 시간 없는 줄 ${parsed.lines.filter((l) => l.t === null).length}`}</p> : null}
          <button disabled={busy || !!parsed?.errors.length} className={btn}>텍스트로 수집</button>
        </form>
      ) : null}
      {row.status === 'INGESTED' ? <button disabled={busy} className={btn} onClick={() => void act(`/api/v1/admin/sources/${row.id}/extract`, {})}>Extract</button> : null}
      {row.status === 'EXTRACTED' ? <a className="text-sm underline" href={`/admin/claims?source=${row.id}`}>claim 검수</a> : null}
      {msg ? <p role="status" className="max-w-72 text-xs text-red-700">{msg}</p> : null}
    </div>
  );
}

// One ARTICLE fetch under FETCH_POLICY (D-29): robots.txt first, then the page once.
// No retries, no link following beyond HTTP redirects of that one URL, no JS rendering (05 §1, CLAUDE.md rule 12).
import { FETCH_POLICY, type FetchErrorCode } from '../../../../../config/ingest';
import { robotsAllows } from './robots';
import { htmlToParagraphs, type Extracted } from './html-text';

export type FetchResult =
  | { ok: true; finalUrl: string; html: string; extracted: Extracted }
  | { ok: false; code: FetchErrorCode; detail: string };

export function userAgent(): string {
  const contact = process.env[FETCH_POLICY.CONTACT_ENV];
  return contact ? `${FETCH_POLICY.USER_AGENT} (+${contact})` : FETCH_POLICY.USER_AGENT;
}

async function readCapped(res: Response, cap: number): Promise<string | null> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
}

async function get(url: string, signal: AbortSignal): Promise<Response> {
  return fetch(url, { headers: { 'user-agent': userAgent(), accept: 'text/html,text/plain;q=0.9' }, redirect: 'follow', signal });
}

export async function fetchArticle(url: string): Promise<FetchResult> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_POLICY.TIMEOUT_MS);
  try {
    const u = new URL(url);
    // robots.txt: a missing file (4xx) allows; a server error or network failure counts as not checked -> stop
    let robotsTxt = '';
    try {
      const r = await get(`${u.origin}/robots.txt`, ctl.signal);
      if (r.status >= 500) return { ok: false, code: 'HTTP_ERROR', detail: `robots.txt HTTP ${r.status}` };
      if (r.ok) robotsTxt = (await readCapped(r, 512 * 1024)) ?? '';
    } catch (e) {
      return { ok: false, code: ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK', detail: `robots.txt: ${(e as Error).message}` };
    }
    if (!robotsAllows(robotsTxt, userAgent(), `${u.pathname}${u.search}`)) {
      return { ok: false, code: 'ROBOTS_DISALLOWED', detail: `${u.pathname} disallowed for ${FETCH_POLICY.USER_AGENT}` };
    }
    let res: Response;
    try {
      res = await get(url, ctl.signal);
    } catch (e) {
      return { ok: false, code: ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK', detail: (e as Error).message };
    }
    if (!res.ok) return { ok: false, code: 'HTTP_ERROR', detail: `HTTP ${res.status}` };
    const type = res.headers.get('content-type') ?? '';
    if (!/text\/html|application\/xhtml\+xml|text\/plain/i.test(type)) return { ok: false, code: 'NOT_HTML', detail: type || 'no content-type' };
    const declared = Number(res.headers.get('content-length') ?? '0');
    if (declared > FETCH_POLICY.MAX_BODY_BYTES) return { ok: false, code: 'TOO_LARGE', detail: `${declared} bytes` };
    const body = await readCapped(res, FETCH_POLICY.MAX_BODY_BYTES);
    if (body === null) return { ok: false, code: 'TOO_LARGE', detail: `over ${FETCH_POLICY.MAX_BODY_BYTES} bytes` };
    const extracted = /text\/plain/i.test(type)
      ? { title: null, paragraphs: body.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean) }
      : htmlToParagraphs(body);
    if (!extracted.paragraphs.length) return { ok: false, code: 'EMPTY_TEXT', detail: 'no text paragraphs (JS-rendered or paywalled page?)' };
    return { ok: true, finalUrl: res.url || url, html: body, extracted };
  } catch (e) {
    return { ok: false, code: ctl.signal.aborted ? 'TIMEOUT' : 'NETWORK', detail: (e as Error).message };
  } finally {
    clearTimeout(timer);
  }
}

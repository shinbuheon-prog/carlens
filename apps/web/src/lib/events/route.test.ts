import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

// LOVABLE_EVENT_EXCEPTION (D-121): route-level checks with a stubbed service client (no DB).
const insert = vi.fn(async (_row: Record<string, unknown>) => ({ error: null as { code: string; message: string } | null }));
const rpc = vi.fn(async (_fn: string, _args: Record<string, unknown>) => ({ data: 'OK', error: null }));
vi.mock('@/lib/db/server', () => ({ serviceClient: () => ({ rpc, from: () => ({ insert }) }) }));

import { OPTIONS, POST } from '../../app/api/v1/events/route';

const ALLOWED = 'https://chagugyeong.lovable.app';
const SID = '11111111-2222-4333-8444-555555555555';
const UA = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36';

function req(method: string, headers: Record<string, string>, body?: unknown) {
  return new NextRequest('https://carlens.example/api/v1/events', { method, headers: { 'user-agent': UA, 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
}

beforeAll(() => { process.env.PREVIEW_TOKEN_SECRET = 'SYNTHETIC-test-secret-0123456789abcdef'; });
beforeEach(() => { insert.mockClear(); rpc.mockClear(); });

describe('OPTIONS preflight', () => {
  it('allowed origin gets CORS headers', async () => {
    const res = OPTIONS(req('OPTIONS', { origin: ALLOWED }));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ALLOWED);
    expect(res.headers.get('access-control-allow-methods')).toContain('POST');
    expect(res.headers.get('vary')).toBe('Origin');
  });
  it.each(['https://evil.example', 'https://chagugyeong.lovable.app.evil.example', 'http://chagugyeong.lovable.app', 'null'])('other origin %s gets no CORS headers', async (origin) => {
    const res = OPTIONS(req('OPTIONS', { origin }));
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('POST from the allowed origin', () => {
  it('accepts a body session_id, tags channel_ref lovable, sends no cookie', async () => {
    const res = await POST(req('POST', { origin: ALLOWED }, { event_name: 'VIEW', session_id: SID, channel_ref: 'spoofed' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ALLOWED);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ session_id: SID, event_name: 'VIEW', channel_ref: 'lovable' }));
  });
  it.each([undefined, 'not-a-uuid', 123])('session_id %s -> 422 (still with CORS headers so the page can read it)', async (session_id) => {
    const res = await POST(req('POST', { origin: ALLOWED }, { event_name: 'VIEW', session_id }));
    expect(res.status).toBe(422);
    expect(res.headers.get('access-control-allow-origin')).toBe(ALLOWED);
    expect(insert).not.toHaveBeenCalled();
  });
  it('still validates event_name (13 existing names only)', async () => {
    const res = await POST(req('POST', { origin: ALLOWED }, { event_name: 'PURCHASE', session_id: SID }));
    expect(res.status).toBe(422);
    expect(insert).not.toHaveBeenCalled();
  });
  it('keeps the 2 KB payload limit and the rate limit', async () => {
    expect((await POST(req('POST', { origin: ALLOWED }, { event_name: 'VIEW', session_id: SID, payload: { x: 'y'.repeat(3000) } }))).status).toBe(422);
    rpc.mockResolvedValueOnce({ data: 'SESSION', error: null });
    expect((await POST(req('POST', { origin: ALLOWED }, { event_name: 'VIEW', session_id: SID }))).status).toBe(429);
  });
  it('bots are dropped without insert', async () => {
    const res = await POST(req('POST', { origin: ALLOWED, 'user-agent': 'curl/8.0' }, { event_name: 'VIEW', session_id: SID }));
    expect(res.status).toBe(204);
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('POST from other origins and same-origin (unchanged)', () => {
  it('a disallowed origin gets no CORS headers and its body session_id is ignored (cookie flow)', async () => {
    const res = await POST(req('POST', { origin: 'https://evil.example' }, { event_name: 'VIEW', session_id: SID, channel_ref: 'x' }));
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    const row = insert.mock.calls[0]![0] as Record<string, unknown>;
    expect(row.session_id).not.toBe(SID);
    expect(row.channel_ref).toBe('x');
    expect(res.headers.get('set-cookie')).toContain('cl_sid=');
  });
  it('same-origin without Origin: cookie session kept, no CORS headers, channel_ref as sent', async () => {
    const res = await POST(req('POST', { cookie: `cl_sid=${SID}` }, { event_name: 'VIEW', channel_ref: 'youtube.com' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ session_id: SID, channel_ref: 'youtube.com' }));
  });
  it('same-origin without cookie still gets a new cookie; bad JSON is 422', async () => {
    const ok = await POST(req('POST', {}, { event_name: 'VIEW' }));
    expect(ok.headers.get('set-cookie')).toContain('cl_sid=');
    const bad = new NextRequest('https://carlens.example/api/v1/events', { method: 'POST', headers: { 'user-agent': UA }, body: '{' });
    expect((await POST(bad)).status).toBe(422);
  });
});

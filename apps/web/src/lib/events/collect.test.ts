import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { ipHash, isBot, parseEvent, sessionFrom, sessionHash, SESSION_COOKIE, SESSION_MAX_AGE, LIMITS } from './collect';

beforeAll(() => { process.env.PREVIEW_TOKEN_SECRET = 'SYNTHETIC-test-secret-0123456789abcdef'; });

describe('event input (00 §8)', () => {
  it('accepts the 5 events with optional fields; refuses others', () => {
    expect(parseEvent({ event_name: 'WEIGHT_CHANGE', dimension: 'NVH', payload: { from: 3, to: 5 } })).toMatchObject({ event_name: 'WEIGHT_CHANGE', dimension: 'NVH' });
    expect(parseEvent({ event_name: 'PURCHASE' })).toMatch(/event_name must be one of/);
    expect(parseEvent({ event_name: 'VIEW', dimension: 'SPEED' })).toMatch(/dimension/);
    expect(parseEvent({ event_name: 'VIEW', content_id: 'not-a-uuid' })).toMatch(/content_id/);
    expect(parseEvent({ event_name: 'VIEW', payload: { x: 'y'.repeat(3000) } })).toMatch(/too large/);
    expect(parseEvent({ event_name: 'VIEW', payload: [1] })).toMatch(/payload must be an object/);
  });
  it('bots by user agent; an empty UA counts as a bot', () => {
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isBot('curl/8.0')).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot('Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537.36')).toBe(false);
  });
  it('session cookie: a valid UUID is kept, anything else gets a new one', () => {
    expect(sessionFrom('00000000-0000-4000-8000-000000000001')).toEqual({ id: '00000000-0000-4000-8000-000000000001', isNew: false });
    expect(sessionFrom('x').isNew).toBe(true);
    expect(sessionFrom(undefined).id).toMatch(/^[0-9a-f-]{36}$/);
  });
  it('IP hash changes every day and is not the IP; session hash is stable', () => {
    expect(ipHash('203.0.113.7', '2026-10-03')).not.toBe(ipHash('203.0.113.7', '2026-10-04'));
    expect(ipHash('203.0.113.7', '2026-10-03')).not.toContain('203.0.113.7');
    expect(sessionHash('a')).toBe(sessionHash('a'));
  });
  it('limits come from config (60/min, 300/h); the proxy issues the same cookie name and lifetime', () => {
    expect(LIMITS).toEqual({ ip: 60, session: 300 });
    const proxy = readFileSync(new URL('../../proxy.ts', import.meta.url), 'utf8');
    expect(proxy).toContain(`const SESSION_COOKIE = '${SESSION_COOKIE}'`);
    expect(SESSION_MAX_AGE).toBe(365 * 24 * 60 * 60);
    expect(proxy).toContain('365 * 24 * 60 * 60');
  });
});

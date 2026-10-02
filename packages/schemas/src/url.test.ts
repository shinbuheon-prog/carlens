import { describe, expect, it } from 'vitest';
import { normalizeUrl, urlHash } from './url';
import { URL_HASH } from '../../../config/ingest';

const rule = { prefixes: URL_HASH.TRACKING_PARAM_PREFIXES, names: URL_HASH.TRACKING_PARAMS };

describe('URL_HASH_RULE (D-28)', () => {
  it('lower-cases the host, drops the fragment and the trailing slash', () => {
    expect(normalizeUrl('https://Example.INVALID/review/g60/#top', rule)).toBe('https://example.invalid/review/g60');
    expect(normalizeUrl('https://example.invalid/', rule)).toBe('https://example.invalid');
  });
  it('sorts query params and removes only tracking params', () => {
    expect(normalizeUrl('https://example.invalid/a?b=2&utm_source=x&a=1&fbclid=z&gclid=q', rule)).toBe('https://example.invalid/a?a=1&b=2');
    expect(normalizeUrl('https://www.youtube.com/watch?v=FIXTURE01&utm_medium=s', rule)).toBe('https://www.youtube.com/watch?v=FIXTURE01');
    expect(normalizeUrl('https://example.invalid/a/?x=1', rule)).toBe('https://example.invalid/a?x=1');
  });
  it('same page, different spelling -> same hash; different id -> different hash', () => {
    expect(urlHash('https://EXAMPLE.invalid/a/?utm_campaign=1#x', rule)).toBe(urlHash('https://example.invalid/a', rule));
    expect(urlHash('https://www.youtube.com/watch?v=FIXTURE01', rule)).not.toBe(urlHash('https://www.youtube.com/watch?v=FIXTURE02', rule));
    expect(urlHash('https://example.invalid/a', rule)).toMatch(/^[0-9a-f]{64}$/);
  });
  it('rejects non-http URLs', () => {
    expect(() => normalizeUrl('file:///etc/passwd', rule)).toThrow('URL must be http(s)');
  });
});

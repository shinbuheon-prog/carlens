import { beforeAll, describe, expect, it } from 'vitest';
import { issuePreviewToken, verifyPreviewToken, PREVIEW_TTL_MS } from './token';

beforeAll(() => { process.env.PREVIEW_TOKEN_SECRET = 'SYNTHETIC-test-secret-0123456789abcdef'; });

describe('preview token (D-19)', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  it('valid for the same content, version and stored hash', () => {
    const t = issuePreviewToken(id, 3, 1_000);
    expect(verifyPreviewToken(t.token, { id, version: 3, preview_token: t.hash }, 2_000)).toEqual({ ok: true });
  });
  it('refuses expiry, another content, an older version, a revoked token and a forged signature', () => {
    const t = issuePreviewToken(id, 3, 1_000);
    const c = { id, version: 3, preview_token: t.hash };
    expect(verifyPreviewToken(t.token, c, 1_000 + PREVIEW_TTL_MS + 1)).toEqual({ ok: false, reason: 'EXPIRED' });
    expect(verifyPreviewToken(t.token, { ...c, id: '00000000-0000-4000-8000-000000000002' }, 2_000)).toEqual({ ok: false, reason: 'WRONG_CONTENT' });
    expect(verifyPreviewToken(t.token, { ...c, version: 4 }, 2_000)).toEqual({ ok: false, reason: 'OLD_VERSION' });
    const newer = issuePreviewToken(id, 3, 1_500);
    expect(verifyPreviewToken(t.token, { ...c, preview_token: newer.hash }, 2_000)).toEqual({ ok: false, reason: 'REVOKED' });
    const [p] = t.token.split('.');
    expect(verifyPreviewToken(`${p}.AAAA`, c, 2_000)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    expect(verifyPreviewToken('garbage', c, 2_000)).toEqual({ ok: false, reason: 'MALFORMED' });
  });
});

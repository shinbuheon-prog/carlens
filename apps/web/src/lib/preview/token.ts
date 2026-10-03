// PREVIEW_TOKEN_SPEC (D-19): token = base64url(content_id.version.exp) + "." + HMAC-SHA256(PREVIEW_TOKEN_SECRET, same).
// Valid 7 days. contents.preview_token stores sha256(token) so a new token revokes the old one; a new content version
// also invalidates it (the version is inside the signed part). Server only.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const PREVIEW_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function secret(): string {
  const s = process.env.PREVIEW_TOKEN_SECRET;
  if (!s || s.length < 32) throw new Error('PREVIEW_TOKEN_SECRET must be set (32+ characters) on the server');
  return s;
}
const b64 = (s: string) => Buffer.from(s).toString('base64url');
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url');
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function issuePreviewToken(contentId: string, version: number, now = Date.now()): { token: string; hash: string; expires_at: string } {
  const exp = now + PREVIEW_TTL_MS;
  const payload = b64(`${contentId}.${version}.${exp}`);
  const token = `${payload}.${sign(payload)}`;
  return { token, hash: tokenHash(token), expires_at: new Date(exp).toISOString() };
}

export type PreviewCheck = { ok: true } | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' | 'WRONG_CONTENT' | 'OLD_VERSION' | 'REVOKED' };

export function verifyPreviewToken(token: string, content: { id: string; version: number; preview_token: string | null }, now = Date.now()): PreviewCheck {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return { ok: false, reason: 'MALFORMED' };
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: 'BAD_SIGNATURE' };
  const [id, version, exp] = Buffer.from(payload, 'base64url').toString('utf8').split('.');
  if (!id || !version || !exp) return { ok: false, reason: 'MALFORMED' };
  if (Number(exp) < now) return { ok: false, reason: 'EXPIRED' };
  if (id !== content.id) return { ok: false, reason: 'WRONG_CONTENT' };
  if (Number(version) !== content.version) return { ok: false, reason: 'OLD_VERSION' };
  if (content.preview_token !== tokenHash(token)) return { ok: false, reason: 'REVOKED' };
  return { ok: true };
}

// 03 §1 error shape: { error: { code, message, details? } }
import { NextResponse } from 'next/server';

export function apiError(status: number, code: string, message: string, details?: unknown) {
  return NextResponse.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, { status });
}

export const STATUS_OF: Record<string, number> = {
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 422,
  TRANSITION_NOT_ALLOWED: 409,
  HUMAN_APPROVAL_REQUIRED: 409,
  VALID_APPROVAL_NOT_FOUND: 409,
  PUBLISH_GATE_FAILED: 409,
  CLAIM_IMMUTABLE: 409,
  DUPLICATE_URL: 409,
  RATE_LIMITED: 429,
};

// Absolute URL on the host the browser used (Host header). `request.url` in `next dev` reports "localhost",
// which would send a 127.0.0.1 session cookie to the wrong host after a redirect.
export function sameOrigin(request: Request, path: string): URL {
  const h = request.headers;
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? new URL(request.url).host;
  const proto = h.get('x-forwarded-proto') ?? new URL(request.url).protocol.replace(':', '');
  return new URL(path, `${proto}://${host}`);
}

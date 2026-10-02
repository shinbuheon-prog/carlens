// URL_HASH_RULE (D-28): normalize, then sha256.
// host lower-case, fragment removed, trailing slash removed, query params sorted,
// tracking params removed (list passed in from config/ingest.ts), identifying params kept.
import { createHash } from 'node:crypto';

export type TrackingRule = { prefixes: readonly string[]; names: readonly string[] };

export function normalizeUrl(input: string, tracking: TrackingRule): string {
  const u = new URL(input.trim());
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('URL must be http(s)');
  u.hostname = u.hostname.toLowerCase();
  u.hash = '';
  const kept = [...u.searchParams.entries()]
    .filter(([k]) => !tracking.names.includes(k.toLowerCase()) && !tracking.prefixes.some((p) => k.toLowerCase().startsWith(p)))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  u.search = '';
  for (const [k, v] of kept) u.searchParams.append(k, v);
  const path = u.pathname.replace(/\/+$/, '');
  return `${u.protocol}//${u.host}${path}${u.search}`;
}

export function urlHash(input: string, tracking: TrackingRule): string {
  return createHash('sha256').update(normalizeUrl(input, tracking)).digest('hex');
}

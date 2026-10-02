// Values from docs/00_DECISIONS.md (key in each comment). Ingestion only; no crawler settings exist on purpose.
export const URL_HASH = {
  // URL_HASH_RULE (D-28): tracking parameters removed before hashing; identifying ones (YouTube v, …) stay
  TRACKING_PARAM_PREFIXES: ['utm_'],
  TRACKING_PARAMS: ['fbclid', 'gclid'],
} as const;

export const FETCH_POLICY = {
  // FETCH_POLICY (D-29)
  USER_AGENT: 'carlens-bot/0.1',
  CONTACT_ENV: 'CARLENS_BOT_CONTACT', // optional, appended as "(+contact)"; never a personal email
  TIMEOUT_MS: 10_000,
  MAX_BODY_BYTES: 2 * 1024 * 1024,
} as const;

export const INGEST = {
  // TEXT_SEGMENTATION (D-30): bump when the paragraph rules change
  PARSER_VERSION: 'html-blocks/1',
  // RAW_TEXT_STORAGE (00 §6): private bucket, retention 90 days (also the DB default)
  RAW_BUCKET: 'source-raw',
  RETENTION_DAYS: 90,
} as const;

// fetch_error codes written to sources.fetch_error (C-04: the system never changes rights_status itself)
export const FETCH_ERRORS = [
  'ROBOTS_DISALLOWED',
  'HTTP_ERROR',
  'NETWORK',
  'TIMEOUT',
  'TOO_LARGE',
  'NOT_HTML',
  'EMPTY_TEXT',
] as const;
export type FetchErrorCode = (typeof FETCH_ERRORS)[number];

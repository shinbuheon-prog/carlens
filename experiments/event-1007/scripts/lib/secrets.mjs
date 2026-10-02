// Patterns that must never reach a page or a paste bundle (G1, D-42).
// Email: a real-looking address. Image file names like "logo@2x.png" are not addresses.
export const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const NOT_A_TLD = /\.(png|jpe?g|gif|svg|webp|avif|ico|css|js|mjs|map|woff2?|ttf)$/i;

export function findEmails(text) {
  return [...new Set([...text.matchAll(EMAIL_RE)].map((m) => m[0]).filter((s) => !NOT_A_TLD.test(s)))];
}

export const KEY_PATTERNS = [
  ['anthropic key', /sk-ant-[A-Za-z0-9_-]{8,}/],
  ['openai-style key', /\bsk-[A-Za-z0-9]{20,}/],
  ['JWT (Supabase anon/service key)', /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\./],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9]{20,}/],
  ['Slack token', /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['service role assignment', /(service_role|SERVICE_ROLE_KEY|SUPABASE_[A-Z_]*KEY)\s*[:=]\s*["']?[A-Za-z0-9_.-]{8,}/],
];

// Returns [{kind, sample}] with the sample masked so reports never echo the secret.
export function findSecrets(text) {
  const hits = findEmails(text).map((e) => ({ kind: 'email', sample: mask(e) }));
  for (const [kind, re] of KEY_PATTERNS) {
    const m = text.match(re);
    if (m) hits.push({ kind, sample: mask(m[0]) });
  }
  return hits;
}

export function mask(s) {
  return s.length <= 4 ? '****' : `${s.slice(0, 2)}…${s.slice(-2)} (${s.length} chars)`;
}

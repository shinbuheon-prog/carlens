// D-75 rehearsal mode. One rule shared by the page, audit-url, build-lovable-bundle, build-backup and build-cardnews:
//   rehearsal = no human-checked review row in data/reviews.json (or --mode rehearsal forced)
//   normal    = at least one human-checked row (or --mode normal forced)
// In rehearsal mode nothing that depends on reviews is shown (numbers, sample badges, expert comments,
// evidence panel, country view); one notice replaces them. Unchecked reviews, unchecked photos and sample
// numbers are never published in any mode.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const REHEARSAL_NOTICE = '후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다';
export const MODES = ['rehearsal', 'normal'];

export function checkedReviewCount(dataDir) {
  const f = path.join(dataDir, 'reviews.json');
  if (!existsSync(f)) return 0;
  const rows = JSON.parse(readFileSync(f, 'utf8'));
  return Array.isArray(rows) ? rows.filter((r) => r && r.human_checked === true).length : 0;
}

// forced: 'rehearsal' | 'normal' | undefined. Returns { mode, checked, forced }.
export function detectMode(dataDir, forced) {
  if (forced != null && !MODES.includes(forced)) throw new Error(`--mode must be one of ${MODES.join('|')}`);
  const checked = checkedReviewCount(dataDir);
  return { mode: forced || (checked ? 'normal' : 'rehearsal'), checked, forced: forced || null };
}

// "--mode x" from an argv list
export function modeArg(args) {
  const i = args.indexOf('--mode');
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error('--mode needs a value (rehearsal|normal)');
  return v;
}

// Writer output checks (CLAUDE.md rule 4, 03 §4, 05 §5, T9.2). Self-contained so scripts/validate-citations.ts can
// run it under plain Node. Fails on:
//   - a sentence in a section with no claim_ids and no trim_ids (uncited)
//   - an id that is not in the allowed input (made-up citation)
//   - a first-person test-drive phrase or a generalisation from config/lint-phrases.ts (D-02)
//   - a total / winner / recommendation / star rating word (05 §4)
//   - an unknown section_key, an empty text, a repeated section
import { LINT_PHRASES } from '../../../config/lint-phrases.ts';

export const SECTION_KEYS = ['summary', 'ride_consensus', 'handling_consensus', 'nvh_consensus', 'powertrain_consensus', 'interior_consensus', 'infotainment_consensus', 'value_consensus', 'disagreements', 'kr_delta', 'buyer_checklist'] as const;
export const SCORE_WORDS = ['총점', '종합 점수', '승자', '추천', '별점', '1위', '최고의 차'] as const;

export type Section = { section_key: string; text: string; claim_ids: string[]; trim_ids: string[] };
export type CitationIssue = { section_key: string; sentence?: string; code: 'UNCITED' | 'UNKNOWN_ID' | 'LINT_PHRASE' | 'SCORE_WORD' | 'BAD_SECTION' | 'EMPTY' | 'DUPLICATE_SECTION'; detail: string };

// Korean / English sentence split on . ! ? and line breaks; keeps decimals ("0.74") together
export function sentences(text: string): string[] {
  return text.replace(/\r?\n+/g, '\n').split(/(?<=[.!?。])\s+|\n/).map((s) => s.trim()).filter(Boolean);
}

export function validateCitations(sections: Section[], allowed: { claimIds: Iterable<string>; trimIds: Iterable<string> }): CitationIssue[] {
  const claims = new Set(allowed.claimIds);
  const trims = new Set(allowed.trimIds);
  const issues: CitationIssue[] = [];
  const seen = new Set<string>();
  for (const s of sections) {
    if (!SECTION_KEYS.includes(s.section_key as never)) { issues.push({ section_key: s.section_key, code: 'BAD_SECTION', detail: 'unknown section_key' }); continue; }
    if (seen.has(s.section_key)) issues.push({ section_key: s.section_key, code: 'DUPLICATE_SECTION', detail: 'section appears twice' });
    seen.add(s.section_key);
    const ss = sentences(s.text ?? '');
    if (!ss.length) { issues.push({ section_key: s.section_key, code: 'EMPTY', detail: 'empty text' }); continue; }
    const cited = (s.claim_ids?.length ?? 0) + (s.trim_ids?.length ?? 0) > 0;
    for (const sentence of ss) {
      if (!cited) issues.push({ section_key: s.section_key, sentence, code: 'UNCITED', detail: 'sentence without claim_ids or trim_ids' });
      for (const p of LINT_PHRASES) if (sentence.includes(p)) issues.push({ section_key: s.section_key, sentence, code: 'LINT_PHRASE', detail: p });
      for (const w of SCORE_WORDS) if (sentence.includes(w)) issues.push({ section_key: s.section_key, sentence, code: 'SCORE_WORD', detail: w });
    }
    for (const id of s.claim_ids ?? []) if (!claims.has(id)) issues.push({ section_key: s.section_key, code: 'UNKNOWN_ID', detail: `claim ${id}` });
    for (const id of s.trim_ids ?? []) if (!trims.has(id)) issues.push({ section_key: s.section_key, code: 'UNKNOWN_ID', detail: `trim ${id}` });
  }
  return issues;
}

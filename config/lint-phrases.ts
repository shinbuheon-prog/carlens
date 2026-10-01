// docs/00_DECISIONS.md "Session 0 결정" D-02 LINT_PHRASES (V1 확정 목록).
// Source: 05_GUARDRAILS §5 — first-person test-drive phrasing and over-generalisation.
export const FIRST_PERSON_DRIVE_PHRASES = [
  '직접 타보니',
  '시승해 보면',
  '타봤더니',
  '제가 몰아본',
  '운전해 보니',
] as const;

export const GENERALISATION_PHRASES = [
  '해외에서는 모두',
  '리뷰어들은 전부',
] as const;

export const LINT_PHRASES = [...FIRST_PERSON_DRIVE_PHRASES, ...GENERALISATION_PHRASES] as const;

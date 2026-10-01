Session 4를 승인한다. 이제 Session 5만 실행하라.

목표: Vehicle Fact Check 화면, FACT 검증, Matcher, Trim Mapping Desk.
범위: /admin/vehicles/{generation}(KR 트림 편집, 가격 이력 추가, verified_at 갱신, FACT claim 검증 패널 → claim_verifications), src/lib/agents/matcher.ts(reviewed_trim_candidate ↔ KR trims 후보 + confidence, < threshold → NEEDS_HUMAN), /admin/mappings?review=(후보, equivalence, delta_notes, 14축 applicability 그리드, SAME이면 전부 APPLICABLE 기본, 확정 → review MAPPED), KR 리뷰 self-mapping 자동 생성.

완료 조건: 픽스처 4편 모두 MAPPED · confidence 미달은 NEEDS_HUMAN에서 멈춤 · CONFIRMED mapping은 applicability 14행 · MAPPED 전이는 HUMAN만(테스트) · pnpm test 통과.

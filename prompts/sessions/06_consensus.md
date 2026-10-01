Session 5를 승인한다. 이제 Session 6만 실행하라.

목표: consensus.
범위: review_dimension_votes 뷰 규칙 확인(APPROVED claim 다수결, 동률 NEU, applicability 조인), packages/consensus: votes[] → snapshot rows {scope, dimension, review_count, pos, neu, neg, disagreement_index(gini_v1), grade, insufficient, source_ids}, scripts/recompute.ts + POST /api/v1/admin/consensus/recompute(is_latest 갱신), /admin/consensus/{generation} 미리보기(원표, GLOBAL/KR, 이전 snapshot diff).

완료 조건: 픽스처 votes → 기대 snapshot과 정확히 일치(단위 테스트 ≥10, gini 경계 0과 1 포함) · GLOBAL/KR_APPLICABLE 분리, PARTIAL 포함, NOT_APPLICABLE 제외 · 두 번 실행 동일 결과(바이트 비교) · vote<3 축 insufficient=true · pnpm test 통과.
금지: LLM 호출.

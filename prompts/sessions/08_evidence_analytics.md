Session 7을 승인한다. 이제 Session 8만 실행하라.

목표: evidence/source drawer와 analytics.
범위: claim 클릭 → drawer(paraphrase, 리뷰어·매체·국가·리뷰 트림·매핑 equivalence·locator·원본 링크, 원문 미표시), GET /api/v1/claims/{id}/evidence(v_claim_public), POST /api/v1/events(VIEW, WEIGHT_CHANGE, CLAIM_CLICK, SOURCE_CLICK, OUTBOUND_CLICK; 익명 세션 UUID 쿠키 1년; IP 60/min·세션 300/h rate limit; bot UA 필터; 서버가 service role로 INSERT), /privacy 정적 고지 페이지.

완료 조건: Playwright로 가중치 변경→claim 클릭→소스 클릭 시 analytics_events 3행 · rate limit 초과 429 · drawer 응답에 original_excerpt/excerpt 필드 없음 · pnpm test 통과.

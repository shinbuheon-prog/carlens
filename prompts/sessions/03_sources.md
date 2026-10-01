Session 2를 승인한다. 이제 Session 3만 실행하라.

목표: 시드 스크립트, Source Inbox(관리자), ingestion(ARTICLE / MANUAL_NOTE / MANUAL_TEXT).
범위: scripts/seed.ts(supabase/seed/*.csv → brands/segments/vehicles/generations/markets/trims/trim_price_history/state_transitions/app_config, 주석 행 무시), /admin/sources(등록 폼·목록·rights_status·ingestion_method·fetch_error 표시·MANUAL_TEXT 입력), POST /api/v1/admin/sources, POST …/sources/{id}/ingest(ARTICLE은 robots 준수 1회 fetch → 본문 정제 → 비공개 Storage `source-raw` 저장 → source_snapshots; 실패 시 fetch_error 기록 + {fallback:'MANUAL_TEXT'}; MANUAL_NOTE/MANUAL_TEXT는 텍스트 저장), reviews 행 생성(generation 미확정 허용), KR 소스는 self-mapping 준비.
Supabase Auth 매직링크 로그인 + users.app_role 확인 미들웨어 포함.

완료 조건: CSV 시드 후 G60/W214 KR 트림 조회 가능(가격 빈 행은 건너뛰고 경고) · 로컬 정적 파일 URL 등록→INGESTED + review 행 · robots 불허 URL은 LINK_ONLY로 표시되고 MANUAL_TEXT 안내 · EDITOR 아닌 사용자는 /admin 403 · pnpm test 통과.
금지: 추출, 자동 발견, 크롤러 확장.

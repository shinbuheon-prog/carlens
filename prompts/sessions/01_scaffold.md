Session 0 계획을 승인한다. 이제 Session 1만 실행하라.

목표: 모노레포 스캐폴드 + 도메인 enum/Zod schema + synthetic fixtures.
기준: docs/10_IMPLEMENTATION_PLAN.md의 Session 1 범위.

금지: DB 작업, Supabase migration, UI 구현, 실제 리뷰 콘텐츠를 fixture로 복제, docs/00~05 수정.
허용: G60/W214 실제 트림 이름. 리뷰 본문·리뷰어·매체는 가상(synthetic 표기).

완료 조건:
1. pnpm install 성공, TypeScript strict 통과, pnpm test 통과
2. packages/schemas enum이 docs/02_DATA_MODEL.md §2와 1:1 (테스트로 확인)
3. ExtractorOutput, WriterOutput Zod 스키마 존재
4. packages/consensus 빈 함수 + 픽스처 자리
5. tests/fixtures에 synthetic 리뷰 4편(영문 2, 한글 2), 파일명·필드에 synthetic 표기
6. config/agents.ts, config/publish-gates.ts, config/lint-phrases.ts 값은 docs/00_DECISIONS.md에서

완료 후 코드를 더 작성하지 말고 한국어로만 보고: 변경 파일 · 구현 내용 · 테스트 결과 · Acceptance 충족 여부 · 발견된 문제 · rollback · Session 2 진입 가능 여부.

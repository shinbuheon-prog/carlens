# carlens — Automotive Review Intelligence V1

출처가 추적되는 차량 평가 claim 그래프 위에서 렌더링되는 수입 프리미엄차 비교 서비스. V1 대상: BMW 5 Series G60, Mercedes-Benz E-Class W214.

## 읽는 순서
1. `CLAUDE.md` — 상시 규칙(헌법)
2. `docs/00_DECISIONS.md` — 모든 값의 출처
3. `docs/01_PRD.md` → `02_DATA_MODEL.md` → `03_API_AND_AGENTS.md` → `04_SCREENS.md` → `05_GUARDRAILS.md`
4. `docs/10_IMPLEMENTATION_PLAN.md` — Claude Code 작업장(Session 0에서 생성)
5. `prompts/sessions/` — 세션별 티켓

## 실행 절차
1. 저장소 생성 후 이 번들을 루트에 배치, 커밋
2. `.env.example`을 `.env.local`로 복사해 값 입력
3. `supabase/seed/*.csv` 채우기(trims_kr은 Session 3 전까지)
4. Claude Code를 Plan Mode로 열고 `/session 0` 실행(또는 `prompts/sessions/00_bootstrap.md` 붙여넣기)
5. `docs/10_IMPLEMENTATION_PLAN.md` 검토 후 `/session 1`
6. 이후 한 세션에 한 티켓

## 명령 (Session 1 이후 생성됨)
`pnpm dev · pnpm test · pnpm db:start · pnpm db:reset · pnpm db:types · pnpm seed · pnpm validate:citations · pnpm e2e`

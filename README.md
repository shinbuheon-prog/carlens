# carlens — Automotive Review Intelligence V1

출처가 추적되는 차량 평가 claim 그래프 위에서 렌더링되는 수입 프리미엄차 비교 서비스. V1 대상: BMW 5 Series G60, Mercedes-Benz E-Class W214.

현재 상태: 구경·공식 가격·사진은 운영 중, 후기 합의는 준비 중(게시된 후기 합의 0건).

## 읽는 순서
1. `CLAUDE.md` — 상시 규칙(헌법)
2. `docs/00_DECISIONS.md` — 모든 값의 출처
3. `docs/01_PRD.md` → `02_DATA_MODEL.md` → `03_API_AND_AGENTS.md` → `04_SCREENS.md` → `05_GUARDRAILS.md`
4. `docs/10_IMPLEMENTATION_PLAN.md` — Claude Code 작업장(Session 0에서 생성)
5. `prompts/sessions/` — 세션별 티켓

## 실행 절차
> 환경: **Node 24 이상 필수**(package.json engines `>=24 <25`). 단위 테스트·DB 테스트는 Node 20에서 실패한다. pnpm은 package.json의 packageManager 버전을 쓴다.

1. 저장소 생성 후 이 번들을 루트에 배치, 커밋
2. `.env.example`을 `.env.local`로 복사해 값 입력
3. `supabase/seed/*.csv` 채우기(trims_kr은 Session 3 전까지)
4. Claude Code를 Plan Mode로 열고 `/session 0` 실행(또는 `prompts/sessions/00_bootstrap.md` 붙여넣기)
5. `docs/10_IMPLEMENTATION_PLAN.md` 검토 후 `/session 1`
6. 이후 한 세션에 한 티켓

## 명령 (Session 1 이후 생성됨)
`pnpm dev · pnpm test · pnpm db:start · pnpm db:reset · pnpm db:types · pnpm seed · pnpm validate:citations · pnpm e2e`

## 배포 체크리스트 (Session 10)

계정 생성·로그인·키 복사·대시보드 설정은 **사람이** 한다. Claude Code는 원격 push·배포 명령을 실행하기 직전에 매번 확인을 받는다. 운영 DB에는 에이전트가 데이터를 쓰지 않는다(`pnpm seed`·`pnpm recompute`는 원격 호스트를 `--allow-remote` 없이는 거부한다).

### 1. 환경변수

| 변수 | Vercel (Production) | 로컬 `apps/web/.env.local` | 비고 |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API → Project URL | `node scripts/dev/local-env.mjs`가 채움 | 공개 값 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 같은 화면의 anon(public) key | 〃 | 공개 값. RLS로 `v_*` 뷰만 읽힘 |
| `SUPABASE_SERVICE_ROLE_KEY` | 같은 화면의 service_role key, **Sensitive**로 등록 | 〃 | 서버 전용. `NEXT_PUBLIC_` 접두사 금지(CLAUDE.md 규칙 5). `pnpm check:bundle`로 확인 |
| `PREVIEW_TOKEN_SECRET` | `openssl rand -base64 48` 결과, Sensitive | 〃(무작위 생성) | 미리보기 HMAC + 이벤트 IP 해시 키(D-18·D-19). 바꾸면 기존 미리보기 링크 무효 |
| `NEXT_PUBLIC_SITE_URL` | `https://<운영 도메인>` | `http://127.0.0.1:3000` | canonical·sitemap 기준 |
| `ANTHROPIC_API_KEY` | Anthropic Console 키, Sensitive | 직접 입력 | 없으면 추출·초안 API가 503 |
| `LLM_MODEL_EXTRACT` / `LLM_MODEL_WRITE` | 모델 ID (예: `claude-sonnet-5-5`) | 직접 입력 | 단가는 `config/model-pricing.ts`(D-11). 표에 없는 ID면 cost_usd=null |
| `CARLENS_BOT_CONTACT` | (선택) 크롤러 UA에 붙일 연락처 URL | — | 개인 이메일 금지 |

Vercel 프로젝트 설정: Root Directory `apps/web`, Install `pnpm install --frozen-lockfile`, Node.js 24.x. Preview 환경에는 운영 DB 키를 넣지 않는다.

### 2. Supabase 원격 프로젝트 설정 (대시보드, 사람)

- Authentication → URL Configuration: Site URL = 운영 도메인, Redirect URLs에 `https://<운영 도메인>/**` 추가. 매직링크가 `/auth/callback?next=…`로 돌아오므로 `/auth/callback`만 등록하면 일치하지 않는다(로컬 config.toml도 `/**`).
- Authentication → Providers → Email: Magic link 사용. **신규 가입(Allow new users to sign up)은 끈다.** 편집자는 Users → Invite로 초대한다.
- 편집자 권한: 초대한 사용자가 처음 로그인한 뒤 SQL Editor에서 사람이 직접 실행한다.
  ```sql
  insert into public.users (id, display_name, app_role)
  select id, '<이름>', 'EDITOR' from auth.users where email = '<초대한 이메일>';
  ```
  (ADMIN은 승인·게시 담당 1명만.) `users` 행이 없는 로그인 사용자는 `/admin`에서 403이다.
- Storage 버킷 `source-raw`(비공개)는 마이그레이션 0009가 만든다. 대시보드에서 공개로 바꾸지 않는다.

### 3. 원격 마이그레이션 push 절차

순서를 바꾸지 않는다. 한 단계라도 실패하면 멈춘다.

```bash
pnpm db:start                        # 1. 로컬 스택
pnpm db:reset                        # 2. 0001~ 마이그레이션 + seed를 처음부터 적용
pnpm db:test                         # 3. pgTAP (supabase test db)
pnpm db:types                        # 4. 타입 재생성 → git diff가 비어 있어야 함
pnpm test && pnpm test:db            # 5. 앱 단위·DB 테스트
pnpm build && pnpm check:bundle      # 6. 빌드 + 번들에 service role 키 없음
supabase link --project-ref <ref>    # 7. (사람) 원격 프로젝트 연결, DB 비밀번호 입력
supabase db push --dry-run           # 8. 원격에 적용될 마이그레이션 목록 확인
supabase db push                     # 9. 확인 후 적용 (Claude Code는 실행 직전 확인을 받는다)
```

- push한 마이그레이션은 고치지 않는다(CLAUDE.md 규칙 8). 수정은 새 번호 파일로.
- 정적 시드(전이표·app_config)는 0007 마이그레이션에 들어 있어 push로 함께 들어간다. 차량·트림 마스터(`supabase/seed/*.csv`)는 사람이 확인한 뒤 `pnpm seed --allow-remote`를 **사람이** 실행한다.
- 롤백: 원격 DB는 Supabase 백업(PITR/일일 백업)으로 되돌린다. 앱은 Vercel에서 이전 배포로 Promote.

### 4. 배포·게시 후 확인 (사람)

1. Vercel 배포 → `/login`, `/admin` 403/로그인 흐름, `/robots.txt`, `/sitemap.xml` 확인.
2. 실제 소스 등록 → 추출 → claim 검수 → 매핑 확정 → FACT 검증 → 재계산 → `/admin/publish`에서 초안 → 승인 → 게시.
3. 공개 URL 200, 게시 전에는 sitemap에 없음, 미리보기 링크는 `noindex`.
4. Search Console·네이버 서치어드바이저에 `https://<도메인>/sitemap.xml` 제출.

### 5. 운영 SQL (사람이 SQL Editor에서 실행, 읽기 전용 우선)

- 차량 1대당 사람 시간(01 §6 KPI): `scripts/report-human-time.sql` — SELECT만. 계산 방법은 00 D-78.
- 이벤트 보관 기간(00 `EVENT_RETENTION_MONTHS` = 13): V1에는 자동 삭제 작업이 없다. 월 1회 사람이 확인 후 실행한다.
  ```sql
  delete from public.analytics_events where occurred_at < now() - interval '13 months';
  ```
- 인용 재검사: `pnpm validate:citations --content <content_id>` (환경변수의 Supabase URL·키 사용).

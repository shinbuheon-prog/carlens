# 반복 작업 교훈 (세션 시작 때 다시 읽기)

한 줄씩: 무엇이 틀렸나 · 왜 · 다음엔 어떻게.

- 2026-10-03 · Docker Desktop이 "Secrets Engine engine.sock rename" 오류로 꺼짐 · 이전 실행이 남긴 소켓 파일(%LOCALAPPDATA%\docker-secrets-engine\engine.sock)이 Windows에서 지워지지 않음 · Docker 프로세스를 끈 뒤 `wsl -e rm -f /mnt/c/Users/<user>/AppData/Local/docker-secrets-engine/engine.sock`로 지우고 재시작.
- 2026-10-03 · .env.local의 값이 모두 비어 있었음(주석만 있음) · `KEY=   # 설명` 형식이라 값처럼 보임 · 값 존재 여부는 길이로 확인하고, 로컬 Supabase 키는 `supabase status`에서 읽는다.
- (E-track에서) Python heredoc 패치가 `\n`·백틱을 깨뜨림 · 패치 스크립트는 파일로 쓰고 raw string 사용.
- (E-track에서) Playwright 전체 실행이 메모리 부족으로 흔들림 · `--workers=1`.
- 2026-10-03 · seed.ts가 Windows에서 0xC0000409로 죽음 · fetch 핸들이 열린 채 process.exit() · 스크립트는 throw + process.exitCode로 끝낸다.
- 2026-10-03 · 시스템 Node가 20(nvm 전역)이라 supabase-js·type stripping 실패 · 이 프로젝트 명령은 PATH 앞에 nvm v24.18.0을 붙여 실행(전역 nvm 설정은 바꾸지 않음).
- 2026-10-03 · 매직링크 로그인 후 /login으로 되돌아감 · next dev의 request.url 호스트가 localhost라 127.0.0.1 쿠키를 잃음 · 리다이렉트는 Host 헤더 기준(sameOrigin)으로 만든다.
- 2026-10-03 · before 워크트리 설치를 --offline으로 했다가 새 패키지가 빠져 before 화면이 빌드 오류로 찍힘 · 레지스트리 메타가 캐시에 없음 · --prefer-offline을 쓰고 before 스크린샷 상태코드가 500이면 다시 찍는다.
- 2026-10-03 · claim 화면에 세대가 '미정'으로 나옴 · 편집자 RLS로 generations 조인이 비어 옴 · 마스터 테이블은 서버에서 service 클라이언트로 읽기 전용 조회(화면 결과를 스크린샷으로 확인).
- 2026-10-03 · 확인일이 하루 전 날짜로 보임 · UTC 타임스탬프를 slice(0,10)으로 표시 · 날짜 표시는 Asia/Seoul로 변환한다.
- 2026-10-03 · 전체 E2E에서만 매핑 확정 메시지 확인이 실패 · 저장 후 router.refresh가 폼을 '확정됨' 화면으로 바꿔 성공 메시지가 사라짐 · 상태가 바뀌는 화면은 바뀐 뒤 화면에도 같은 결과 문구를 둔다.
- 2026-10-03 · before 서버(:3100)가 TaskStop 뒤에도 살아남아 다음 실행이 포트 충돌로 실패 · Windows에서 백그라운드 셸만 끝나고 손자 node 프로세스는 남음 · before는 snap.mjs --root <worktree>로 띄워 taskkill /T로 같이 끝낸다.
- 2026-10-03 · 스크래치패드 워크트리에서 pnpm --filter 실행이 실패(os error 3) · 경로가 Windows 260자 제한을 넘음 · before 서버는 apps/web에서 npx next dev로 직접 띄운다.
- 2026-10-03 · 금지어 검사가 내가 쓴 고지 문구('총점·순위·추천은 만들지 않습니다')에 걸림 · 부정문도 같은 단어를 씀 · 공개 문구는 금지어 자체를 쓰지 않고 다르게 표현한다.
- 2026-10-03 · 새로고침 직후 URL 가중치 정렬 검사가 실패 · 하이드레이션 전에 읽음 · 클라이언트 상태 검사는 expect.poll로 기다린다.
- 2026-10-03 · 같은 사용자의 첫 이벤트들이 서로 다른 세션으로 기록됨 · 쿠키 없이 동시에 나간 요청마다 서버가 새 세션을 만듦 · 익명 세션 쿠키는 페이지 응답(proxy)에서 먼저 발급한다.
- 2026-10-03 · 승인 이력·작업 기록이 비어 보임 · 없는 열(users.email, workflow_runs.created_at)을 select해 supabase-js가 오류 대신 data=null을 돌려줌 · 새 쿼리는 실제 컬럼을 information_schema로 확인하고, 화면에 "없음"이 나오면 error부터 본다.
- 2026-10-03 · E2E 게이트가 "출처 7/8"로 실패 · 셋업의 추출 하나가 스키마 오류(polarity null)로 NEEDS_HUMAN이 됐는데 셋업이 조용히 계속함 · 셋업 단계는 기대 상태가 아니면 바로 throw한다.
- 2026-10-03 · before 서버가 libuv fs-event assertion으로 죽음 · 스크래치패드 경로를 8.3 짧은 이름(SHIN~1.BUH)으로 넘김 · --root에는 긴 경로를 쓴다.
- 2026-10-03 · Publish 보드가 1280px에서 11번째 열이 잘리고 모바일에서 3열만 보임 · min-w 고정 가로 스크롤 · 데스크톱은 11열 고정 폭, 모바일은 상태별 세로 목록.
- 2026-10-03 · push 절차 리허설에서 apps/web/src/types/supabase.ts가 0014~0016을 반영하지 않은 상태로 발견 · 마이그레이션을 추가한 세션에서 db:types를 돌리지 않음 · 마이그레이션을 추가한 세션은 끝에 pnpm db:types 후 diff를 커밋한다.
- 2026-10-03 · 내부용 뷰 review_dimension_votes를 anon에서만 revoke해 로그인한 비편집자가 전체 표를 읽을 수 있었음 · 일반 뷰는 소유자 권한으로 돌아 RLS가 적용되지 않음 · v_*가 아닌 뷰는 anon·authenticated 모두 revoke하고 pgTAP 120으로 고정.
- 2026-10-03 · 전체 E2E에서 s08 rate-limit 테스트가 한 번 실패(단독 재실행은 통과) · 앞 테스트들이 같은 IP 분 버킷을 채움 · 원인 확인 전까지 flaky로 기록, 전체 실행에서 실패하면 단독 재실행으로 구분.
- 2026-10-03 · 스택 PR #22~#29가 모두 머지됐는데 master에는 0013까지만 있었음 · 각 PR이 앞 세션 브랜치로만 머지됨 · 스택 PR 마지막에 최상단 브랜치→master 통합 PR을 만들고, push·배포 기준은 항상 origin/master의 마이그레이션 목록으로 확인한다.
- 2026-10-03 · 초안 trims_kr.csv로 시드한 뒤 확인을 마친 CSV로 다시 실행하면 가격 행의 출처·확인일이 비어 있는 채로 남음(같은 valid_from이면 건너뜀) · 시드는 "처음 한 번"만 가정함 · 같은 행은 빈 칸만 채우고, 가격이 다르면 새 valid_from을 요구하며 멈춘다(seed.db.test).
- 2026-10-03 · 벤츠 가격표가 대조 중에 새 판(2026.10.02)으로 바뀌어 있었음 · 공식 페이지는 최신 파일만 링크함 · 가격 대조 직전에 공식 링크의 파일과 받은 파일의 sha256을 비교하고, 판이 다르면 새 판으로 다시 대조한다. 벤츠 사이트는 터미널 다운로드를 막으므로 사람이 받는다.
- 2026-10-03 · 사용자가 운영 service_role 키를 PowerShell에 붙여 넣은 화면을 캡처해 대화에 올림(키 노출) · 안내 명령이 키를 화면에 그대로 찍는 형태였음 · 키 입력 안내는 처음부터 Read-Host -AsSecureString 형태로 주고, 자리표시자에 꺾쇠 `< >`를 쓰지 않는다. 노출 시 즉시 rotate.
- 2026-10-04 · /discover에서 보낸 첫 이벤트들이 서로 다른 세션으로 기록됨 · proxy의 config.matcher에 새 공개 경로(/discover, /garage)를 넣지 않아 세션 쿠키가 페이지 응답에서 발급되지 않음 · 공개 경로를 추가할 때는 proxy 분기와 matcher를 함께 고치고, E2E로 이벤트 세션이 하나인지 확인한다.
- 2026-10-04 · human-time DB 테스트가 같은 날 여러 번 돌리면 실패 · 매 실행이 같은 사용자로 "3일 전" 근처에 행을 넣어 이전 실행 행이 같은 작업 구간에 섞임 · 시간 계산 테스트는 실행마다 다른 사용자(태그)로 격리한다.
- 2026-10-04 · #40 머지 직후 Vercel 운영 빌드 실패(S13 커밋부터 Preview도 실패) · /discover가 revalidate(정적 생성)라 빌드 중에 원격 v_discover_cards를 읽는데, 0018·0019가 원격에 아직 없었음 · 새 뷰를 읽는 정적 페이지가 있는 PR은 원격 마이그레이션 push(dry-run 확인)를 머지보다 먼저 하고, PR 체크의 Vercel Preview 실패를 머지 전에 확인한다.
- 2026-10-04 · 원격 시드 안내에 URL 줄이 빠져 시드가 로컬 DB로 들어감(원격은 그대로) · seed.ts가 URL이 비면 키가 있어도 로컬 스택으로 대체함 · URL·키 중 하나만 있으면 멈추고, 시작할 때 대상 호스트를 출력한다. 원격 작업 안내는 대상 주소를 첫 줄에 쓴다.
- 2026-10-04 · E2E 전체가 '시드 실패'로 무너짐 · DB·E2E 테스트(가격 사실 확인)가 실제 G60·W214 트림의 가격 행을 지우고 가짜 가격을 넣어, 다음 시드가 '가격이 다르다'며 멈춤 · 실제 카탈로그 행은 테스트에서 수정하지 않는다. 가격·확인 테스트는 SYNTHETIC 트림을 새로 만들어 쓴다.
- 2026-10-04 · 합의 카드에 '총점·순위 없음'이라고 안내 문구를 넣었다가 금지어 검사에 걸림 · 부정 표현이라도 금지어 자체를 쓰면 검사와 독자 모두 혼동 · 금지어는 부정문에도 쓰지 않는다(없다는 사실은 구조로 보여 준다).

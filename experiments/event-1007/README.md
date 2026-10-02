# experiments/event-1007

10/07 행사용 E-track 실험물(D-38~D-43). 루트 pnpm 워크스페이스와 분리되어 이 폴더에서 npm으로만 실행한다.

## 준비
```bash
cd experiments/event-1007
npm install
```
Playwright는 로컬에 설치된 Google Chrome(`channel: 'chrome'`)을 쓴다. 브라우저를 따로 내려받지 않는다.

## 데이터를 바꾼 뒤
`data/*.json`(cars, trims_preview, reviews, images, dimension_labels)을 고치면 참조 화면에 다시 넣는다.
```bash
node scripts/embed-data.mjs
```

## 테스트
```bash
npx playwright test
```
`reference/tests/reference.spec.ts`가 `reference/index.html`을 `file://`로 열어 검사한다. FIXTURE 리뷰·이미지는 `tests/fixtures/reviews.fixture.json`, `images.fixture.json`에만 있고, 테스트가 `test-results/` 아래 임시 사본 페이지에 넣어 쓴다.

## 스크린샷
테스트를 실행하면 `reference/screens/`의 `desktop-1280.png`, `tablet-768.png`, `mobile-390.png`가 다시 만들어진다. 비교 이미지(`compare-desktop.png`, `compare-mobile.png`)는 자동 생성되지 않는다.

## 후기 데이터 넣기 (D-50)
초안은 `data/reviews.draft.json`(전부 `human_checked:false`)에만 둔다. `data/reviews.json`에는 직접 쓰지 않는다.
1. 초안 검사: 출처 번호, 출처별 행 수, N/M 미리보기를 출력한다.
   ```bash
   npm run validate:reviews -- data/reviews.draft.json
   ```
2. 사람이 출처 원문과 대조한다(출처 단위).
3. 대조를 끝낸 출처만 reviews.json으로 만든다. 번호나 URL을 쉼표로 나열한다. 먼저 `--dry-run`으로 확인한다.
   ```bash
   node scripts/set-checked.mjs data/reviews.draft.json --sources 1,3 --out data/reviews.json --dry-run
   node scripts/set-checked.mjs data/reviews.draft.json --sources 1,3 --out data/reviews.json
   node scripts/embed-data.mjs
   ```
   지정하지 않은 출처는 들어가지 않는다. 출처를 추가할 때도 지금까지 대조한 출처를 모두 다시 나열한다.

대조한 출처를 매번 명령줄에 나열하는 대신 `data/verified_sources.json`에 적어 둘 수 있다. 이 파일은 사용자만 채우는 JSON 배열이고(처음에는 `[]`), 원문 대조를 끝낸 출처의 URL이나 `validate:reviews`가 출력한 출처 번호를 넣는다. 예: `["https://v.daum.net/v/…", 3]`. 그다음 `node scripts/set-checked.mjs data/reviews.draft.json --sources-file data/verified_sources.json --out data/reviews.json --dry-run`으로 확인하고, `--dry-run` 없이 실행한 뒤 `node scripts/embed-data.mjs`로 화면에 넣는다. 목록이 비어 있거나 초안에 없는 출처가 있으면 아무것도 쓰지 않고 중단한다. 번호는 초안 행 순서가 바뀌면 달라지므로 오래 둘 목록에는 URL을 권장한다.

source_type은 blog, youtube, community, article, survey 중 하나여야 한다(D-51).

국내 항목(AS_NETWORK, RESIDUAL, PROMOTION_VOLATILITY, KR_OPTION_FIT)은 `data/kr_source_hosts.json`에 있는 호스트의 출처에서만 허용된다.

## 리허설 절차 (D-52)
(1) 번들 생성: `node scripts/build-lovable-bundle.mjs`로 `lovable/dist/paste_bundle.md`를 만든다(커밋하지 않음). 맨 위 요약에서 글자 수와 데이터 행 수를 확인하고, 분할 권장 기준(임의) 12,000자를 넘는다는 경고가 나오면 `--split`으로 다시 만들어 `paste_followups.md`를 함께 쓴다. 이메일·키 형식 문자열이 들어가면 파일을 만들지 않고 중단한다. (2) Lovable에 붙여넣기: 번들의 `---` 아래를 그대로 붙여 넣고, 분할했다면 후속 메시지를 순서대로 보낸다. (3) 배포 URL 검사: `node scripts/audit-url.mjs <배포 URL> --out audit-out`을 실행한다. 폭 1280/768/390에서 레이아웃·메타·콘텐츠 일치·가드레일·표기·상호작용을 검사하고 `audit-out/audit-report.md`와 폭별 스크린샷을 남긴다. FAIL이 하나라도 있으면 종료 코드 1이며 공개하지 않는다. 허용 외부 호스트는 `data/audit_allowed_hosts.json`, 금지어·예외 문장·표기 검사어는 `data/audit_rules.json`만 고친다. (4) 수정 요청: 보고서의 FAIL은 반드시, WARN은 사용자가 확인한 뒤 필요한 것만 `lovable/followups.md` 형식의 후속 프롬프트로 Lovable에 수정 요청하고 (3)을 다시 실행한다. 진행 시각과 막힌 점은 `lovable/timeline_2h.md` 기록표에 사람이 적는다.

## Lovable 배포 실패 시 대체 호스팅 (D-53)
`node scripts/build-backup.mjs`는 `data/*.json`을 참조 화면에 넣은 뒤(embed-data) `reference/index.html`을 단일 HTML `dist/carlens-single.html`로 만든다. `dist/`는 .gitignore 대상이라 커밋되지 않는다. 행사 전용 주소는 환경변수 `EVENT_EMAIL`, 보유 기간·베타 종료일 자리 `[결정 필요]`는 `BETA_END`로 넣는다. 예: `EVENT_EMAIL=… BETA_END="2026년 ○월 ○일 베타 종료 시" node scripts/build-backup.mjs`. 주소는 출력에 가려서만 표시된다. 둘 중 빠진 값이 있으면 "자리표시자 남음" 경고만 내고 파일은 만든다. 만든 뒤 audit-url을 로컬 모드로 자동 실행하며, FAIL이 있거나 첫 로드 외부 요청이 0건이 아니면 종료 코드 1이고 파일 이름을 `carlens-single.audit-failed.html`로 바꿔 올리지 못하게 한다. 통과한 파일은 사용자가 정적 호스팅(예: Netlify Drop, Cloudflare Pages의 파일 직접 업로드 같은 파일 업로드형 무료 호스팅. 서비스 이름은 예시일 뿐이며 현재 사용 가능 여부와 조건은 확인되지 않았다)에 직접 올린다. 호스팅 서비스의 계정·키·토큰은 저장소에 두지 않고, 이 스크립트도 업로드하지 않는다.

## 실데이터 미리보기 스크린샷: 초안 데이터, 원문 대조 전, 공개 금지
`reference/screens/realdata-draft-unverified-DO-NOT-PUBLISH-*.png`는 초안 45행을 임시 사본에서 모두 확인된 것으로 가정해 렌더링한 화면이다. **초안 데이터, 원문 대조 전, 공개 금지.** 화면 깨짐 점검용으로만 쓴다. 저장소의 `data/reviews.json`은 비어 있다.

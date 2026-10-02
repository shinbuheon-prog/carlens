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

확인된 후기가 하나라도 있는 상태(normal)에서 후기가 없는 차종이 있으면 화면에 "예시 · 원문 대조 전" 배지가 뜨고 audit-url이 FAIL을 내므로(D-56) 백업 파일이 만들어지지 않는다(`*.audit-failed.html`). 확인된 후기가 0건이면 r15부터 리허설 모드(D-75)라 후기 관련 부분 없이 백업이 만들어진다. `human_checked:true`이면서 제외(rejected)가 아닌 사진은 파일 안에 data URI로 들어가 단일 HTML이 유지된다.

## 사진 (D-54)
`reference/assets/`의 WebP 6장은 Wikimedia Commons 파일 페이지에서 라이선스(CC BY-SA 4.0)·작성자·원본 URL을 확인해 1600px 이하로 줄인 것이다. `data/images.json`에는 모두 `human_checked:false`로 적혀 있어 화면에 나오지 않는다. 사용자가 사진과 표기(작성자·라이선스·출처·수정 내용)를 확인한 행만 `true`로 바꾸고 `node scripts/embed-data.mjs`를 실행한다. CC BY-SA 사진은 화면에 작성자·라이선스·출처 링크·수정 내용이 함께 표시된다.

## 카드뉴스 (D-57)
`node scripts/build-cardnews.mjs`는 `dist/cardnews/`에 1080×1350 PNG 5장(표지 / BMW 공통 / BMW 엇갈림 / 벤츠 / 가격 사다리+링크)을 만든다. 확인된 후기(reviews.json `human_checked:true`)만 쓴다. r15부터 확인된 후기가 없으면 리허설 모드(D-75)로 표지(안내 문구, 수치 없음)와 가격 장 2장만 만들고 초안(reviews.draft.json)은 쓰지 않는다. 그래서 `DO-NOT-PUBLISH` 예시 카드는 더 이상 만들어지지 않는다. 이전 실행에서 남은 PNG는 먼저 지운다. 문구는 항목 이름과 개수로만 만들고 후기 문장을 옮기지 않는다. 마지막 장의 링크는 `CARLENS_URL=https://… node scripts/build-cardnews.mjs`로만 넣고, 값은 저장소에 두지 않는다. 생성 뒤 `audit-url --cardnews`가 배지·출처 개수·금지어·외부 요청을 검사하며 FAIL이면 종료 코드 1이다.

## 영상 (D-55)
영상은 `data/verified_sources.json`에 사용자가 넣은 YouTube 출처만 쓴다(embed-data가 `videos-data`로 넣음). 썸네일은 저장하지 않고 제목 카드로 보여 주며, "▶ 영상 불러오기"를 누른 뒤에만 youtube-nocookie를 불러온다. 목록이 비어 있으면 "영상 준비중"이다.

## 구경 띠 (D-61~D-65)
"오늘은 어떤 차를 구경할까요?" 아래 카드 10장은 가로로 넘겨 보는 띠다(1280px 3열, 768px 2열, 375px 1.2열). 사진 칸을 누르면 상세 패널(사진 → 영상 → 좋아한 것 → 갈린 것 → 한국 가격 → 다음에 구경할 차)이 열린다. 다음 차 규칙은 `data/discovery_edges.json`에 사람이 적고, 이유는 cars.json에서 확인되는 사실(같은 브랜드·차체·연료·금액대)만 쓴다(테스트가 대조). 카드의 저장 버튼은 "나의 차고"(localStorage `carlens.garage.v1`)에만 저장되고 서버로 보내지 않으며 합계 금액은 만들지 않는다. "가격대로 구경"은 트림 가격으로만 거른다. 이벤트 이름(DISCOVER, VEHICLE_VIEW, SAVE, NEXT_CAR)은 메모리에만 기록하고 보내지 않는다(D-64).

## 전문가 코멘트 카드 (D-70~D-74)
상세 패널의 "전문가는 이렇게 봤어요"는 `data/verified_sources.json`에 넣은 유튜브 출처의 `reviews.json` 확인 행(`human_checked:true`)만 쓴다(embed-data가 `comments-data`로 넣음). `verified_sources.json` 항목은 URL·번호 외에 `{"url": "...", "summary_tool": "LilysAI", "summary_note_url": "https://..."}`도 된다. 요약은 재서술만 하고 따옴표 인용은 validate-reviews에서 오류다. 유튜브 행은 채널명이 필수다. 카드에는 도구명이 있으면 "AI 요약 · 사람이 확인 · 도구명", 없으면 "직접 정리"가 붙고(D-77), 요약 노트는 새 탭 링크로만 연결한다(본문·캡처·인포그래픽은 저장소에 복사하지 않음). 관계 공개 문구는 `data/disclosure.json`에서 바꾸고 `confirmed_by_user`를 `true`로 두면 audit WARN이 없어진다.

## 리허설 모드 (D-75)
`data/reviews.json`에 `human_checked:true` 행이 0건이면 화면·audit-url·build-lovable-bundle·build-backup·build-cardnews가 모두 리허설 모드로 동작한다(`--mode rehearsal|normal`로 강제 가능). 리허설 모드에서는 합의 지도 탭·칸·샘플 배지·전문가 카드·근거 패널·국가별 시선·카드의 "합의 보기 가능"·"준비중" 문구·푸터 샘플 문장이 모두 숨겨지고, 합의 지도 자리에 "후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다" 한 문장만 남는다. audit-url은 "확인된 후기"를 WARN으로 내리고, 후기 표시가 하나라도 보이거나 안내가 없으면 "리허설 모드 표시 (D-75)" FAIL을 낸다. 번들은 붙여 넣는 부분 맨 앞에 `MODE = rehearsal`을 적는다. 비개발자용 순서는 `rehearsal_1_checklist.md`.

## 사진 확인표 (D-76)
```bash
npm run photos:sheet
npm run photos:check -- --ok a.webp,b.webp --reject c.webp --dry-run
npm run assets
```
`photos:sheet`는 `dist/photo-sheet/index.html`(커밋 안 함)에 사진마다 썸네일·차종·파일명·라이선스·작성자·원본 링크·photo_note와 얼굴/번호판/간판 체크, 사용/제외/보류 선택을 보여 주고, 고른 대로 `set-photo-checked` 명령을 만들어 준다. `photos:check`는 `--dry-run`으로 먼저 확인한 뒤 실행하면 images.json에 반영하고 embed-data를 자동 실행한다. 제외(rejected)한 사진은 화면·번들·백업·사진 묶음 어디에도 들어가지 않는다. `assets`는 사용으로 확인된 사진과 `credits.json`만 `dist/lovable-assets/`(커밋 안 함)에 복사하고 장수·총용량을 출력한다. Lovable 문서(https://docs.lovable.dev/features/projects/chat, 2026-10-02 확인)의 채팅 첨부 한도(메시지당 10개, 이미지 합계 15 MB, Free 파일당 20 MB)를 넘으면 "차종당 장수 줄이기 / 해상도 줄이기" 선택지만 보고하고 아무것도 줄이지 않는다.

## 사진 우선 구경 (D-67)
`reference/assets/`에 10개 차종 모두 Commons 사진이 3장 이상 있다(차종당 외관 2·실내 1, 레인지로버 스포츠는 실내 사진이 없어 외관 3). 모두 `human_checked:false`라 사용자가 사진과 표기를 확인해 `true`로 바꾸고 embed-data를 실행해야 화면에 나온다. 사진을 켰을 때의 모습은 `reference/screens/photos-preview-unchecked-DO-NOT-PUBLISH-*.png`(임시 사본에서 모두 확인됨으로 가정, 공개 금지)로 미리 볼 수 있다. 전시차 사진 6장은 `photo_note`에 장소가 적혀 있다. 다채널 후기 축적·크롤링은 `proposals/source_collection_review.md`에서 검토 중이며 결정 전까지 하지 않는다.

## 차종·가격 추가 (D-66)
준비중 차종의 트림·가격은 `data/official_price_sources.json`에 적힌 한국 공식 가격표·공식 홈페이지 모델 페이지에서 사람이 한 번씩 열어 옮긴다(자동 수집 없음). 행마다 `price_source_url`·`retrieved_at`을 남기고, VAT 포함이 적혀 있지 않으면 "VAT 여부 미확인", 가격이 없으면 빈 값이다. 2026-10-02 기준 BMW X5·7시리즈·X7(공식 가격표), 포르쉐 타이칸·볼보 XC90·렉서스 RX 500h(공식 홈페이지)를 채웠고, 랜드로버 디펜더·레인지로버 스포츠는 사이트(landrover.co.kr)에 접속되지 않아, 사용자가 준 공식 가격표 PDF(2026-04-08, 부가세 포함·블랙박스·하이패스·ONE CARE 포함)에서 옮겼다(행의 `price_source_file`). landroverkorea.co.kr 구성기 페이지는 글로벌 사양 기준이라는 안내가 있어 쓰지 않았다. 차종을 새로 넣을 때도 같은 방식으로 cars.json·trims_preview.json에 추가하고 `node scripts/embed-data.mjs`를 실행한다.

## 실데이터 미리보기 스크린샷: 초안 데이터, 원문 대조 전, 공개 금지
`reference/screens/realdata-draft-unverified-DO-NOT-PUBLISH-*.png`는 초안 45행을 임시 사본에서 모두 확인된 것으로 가정해 렌더링한 화면이다. **초안 데이터, 원문 대조 전, 공개 금지.** 화면 깨짐 점검용으로만 쓴다. 저장소의 `data/reviews.json`은 비어 있다.

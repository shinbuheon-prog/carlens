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

## 실데이터 미리보기 스크린샷: 초안 데이터, 원문 대조 전, 공개 금지
`reference/screens/realdata-draft-unverified-DO-NOT-PUBLISH-*.png`는 초안 45행을 임시 사본에서 모두 확인된 것으로 가정해 렌더링한 화면이다. **초안 데이터, 원문 대조 전, 공개 금지.** 화면 깨짐 점검용으로만 쓴다. 저장소의 `data/reviews.json`은 비어 있다.

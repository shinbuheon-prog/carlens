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

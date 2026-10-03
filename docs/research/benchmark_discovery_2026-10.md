# 벤치마크 — 차량 구경·저장·비교 UI (2026-10-04, Claude Code 조사)

Phase 2 구경 화면(S13) 설계 근거. 실제로 연 페이지만 적었다. 점수·순위·추천 표시는 carlens 제약(CLAUDE.md 규칙 13, 00 D-82)에 맞지 않아 가져오지 않는다.

## 연 페이지
- Carwow: carwow.co.uk/car-chooser, /bmw/5-series, /saloon-cars
- Auto Trader UK: autotrader.co.uk/cars/bmw/5-series, /secure/saved-adverts, /cars/leasing
- Edmunds: edmunds.com/bmw/5-series/ (브라우저로 열람)
- Top Gear: topgear.com/car-reviews/bmw/5-series
- 다나와 자동차: auto.danawa.com/newcar/, ?Work=brand&Brand=362, ?Work=model&Model=4517(G60), /compare/?Codes=4517
- 겟차: web.getcha.kr/, /discount-price/1?modelId=446
- K Car: kcar.com/bc/search · 엔카: encar.com/index.do
- 열지 못함: Bring a Trailer(차단, 앱스토어 설명만), Car and Driver·MotorTrend(차단), 네이버 자동차(차단)

## 서비스별 패턴 요약
| 서비스 | 카드 | 필터·정렬 | 가격·트림 | 유사차 | 저장 | 비교 진입 |
|---|---|---|---|---|---|---|
| Carwow | 큰 사진 → 차명 → 평점 → Best for → 시작가 | 브랜드·차체·예산·연료·성능·트렁크 | 헤더에 RRP 범위·할인가·리스 | "vs 경쟁차" 모듈 | — | 경쟁차 모듈 |
| Auto Trader | 차명·트림 → 월 납입 → 스펙 그리드 | 월 예산·제조사·모델 | "New from £…" + 칩 | 관련 변형 | GNB "Saved" 하트(관리 화면 로그인) | 저장 목록 체크 |
| Edmunds | 연식·차명 → 가격 범위 → 사진 수 → 평점 → 순위 | 연식·파워트레인·트림 | 트림별 MSRP + Editors' Pick | Competitors 5대 카드 | — | 카드마다 Compare 체크(최대 4) |
| Top Gear | 제목 → 가격 범위 → 점수 → 앵커 탭 → 캐러셀 25장 | — | SPECS & PRICES 탭 | 본문 라이벌 | — | — |
| 다나와 | 측면 이미지 → 차명 → 가격 범위(7,200~1억 1,670만 원) → 출시·차급·연료 → 관심 저장 수 | 브랜드·차급·연료 / 정렬 인기·가격·연비·출시 | 연식+파워트레인 아코디언 안 트림 행 | 모델비교 탭 | 헤더 저장 버튼 | compare/?Codes= 최대 5열 |
| 겟차 | 브랜드 → 트림 → 기준일 → 할인 | 예산·연료·바디 | 트림 행 사다리(날짜 버전) | — | — | — |
| K Car | 사진 우하단 찜·비교함 아이콘 → 차명 → 가격 | 필터 항목마다 재고 수 | — | — | 사진 위 하트 | 카드에서 비교함 담기 |
| 엔카 | — | — | — | — | 퀵메뉴 "찜한 차량 N" | — |

프리미엄해 보이는 요인: 큰 갤러리, 하나의 큰 숫자(가격 범위)로 된 헤더, 앵커 탭 순서. 피할 것: 결과 사이 광고 카드, 카드마다 견적·리스 CTA, 점수·순위·"Editors' Pick"·"TOP1".

## carlens 적용 (S13에서 반영한 것 ✔ / 다음 후보 ○)
- ✔ /discover 필터: 브랜드·차체·시작 가격대 칩, 칩마다 결과 수, 0건 칩 비활성(K Car)
- ✔ 정렬은 중립 키만(브랜드·가격↑↓). "인기·추천" 정렬 없음
- ✔ 결과 그리드에 광고·견적 CTA 없음
- ✔ 가격 범위 다나와 형식("7,200만~1억 1,670만 원"), 기준일·확인일 표기
- ✔ 트림 사다리: 가격 오름차순 표 + 정적 SVG 점 그래프(연료별 색), 강조 표시 없음
- ✔ Next car: 큐레이션 연결 라벨 칩(같은 차급·비슷한 가격대·한 단계 위·다른 선택지), 최대 4개
- ✔ 저장: 로그인 없음, 헤더에 ♡ 카운터(엔카·Auto Trader). 벤치마크는 localStorage를 권했지만 carlens는 00 D-85대로 서버에 익명 해시로 저장(기기 이동은 안 됨, 같은 브라우저 재방문 유지)
- ✔ 갤러리: "n / N" 카운터, 건너뛰기 링크, 사진마다 작성자·라이선스·출처, 자동 재생 없음, 즉시 교체
- ✔ /garage: 카드 + "비교에 넣기" 체크, 하단 고정 트레이, 두 대 나란히(값이 다르면 "다름"만 표시, 승자 없음), 둘 다 리뷰 분석이 공개되면 compare 페이지로
- ○ 앵커 탭(개요·가격·리뷰 합의·출처), 카드의 "비교에 추가" 직접 버튼, 핵심 제원 그리드(제원 데이터 출처 결정 필요), 연료 필터

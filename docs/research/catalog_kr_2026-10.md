# 국내 판매 차종 카탈로그 조사 (공식 한국 사이트만, 2026-10-03~04, Claude Code)

S12 카탈로그 데이터 초안의 근거. 공식 한국 사이트에서 본 것만 적었다. 세대 코드는 공식 페이지(제목·페이지 데이터)에 적힌 것만, 없으면 "공식 미표기". 가격은 공식 사이트 표기 그대로이며 **사람이 다시 확인(verified_at)하기 전에는 공개 화면에 나오지 않는다**(D-88, browse_current_prices). VAT 표기는 BMW 가격표만 "VAT 포함"을 명시.

## BMW (bmw.co.kr/ko/all-models.html, 가격표 bmwfinancial.co.kr …/september_2026_pricelist.pdf)
| 모델 | 바디 | 연료 | 코드 | 판매 |
|---|---|---|---|---|
| 3시리즈 | SEDAN | 가솔린·디젤 | G20 | O |
| 3시리즈 투어링 | WAGON | 가솔린·디젤 | G21 | O |
| NEW 3시리즈(BMW 320 세단) | SEDAN | 가솔린 | (G50 예고) | 출시 예고 — 제외 |
| 5시리즈 | SEDAN | 가솔린·디젤·PHEV | G60 | O |
| 7시리즈 | SEDAN | 가솔린·디젤·PHEV | G70 | O |
| X1 / X2 / X3 / X4 | SUV | 가솔린·디젤 | U11 / U10 / G45 / G02 | O (X4는 컨피규레이터만) |
| X5 / X6 / X7 | SUV | 가솔린·디젤 | G05 / G06 / G07 | O |
| i4 | COUPE | 전기 | G26 | O |
| i5 | SEDAN | 전기 | G60 | O |
| i7 | SEDAN | 전기 | G70 | O |
| iX / iX1 / iX2 / iX3 | SUV | 전기 | i20 / U11 / U10 / NA5 | O |
UNCONFIRMED: i3(NA0) 판매, X5 xDrive50e.

## Mercedes-Benz (mercedes-benz.co.kr/passengercars/models.html, 코드는 페이지 소스 modelSeries)
| 모델 | 바디 | 연료 | 코드 |
|---|---|---|---|
| E-Class | SEDAN | PHEV·가솔린·디젤 | W214 |
| S-Class / S-Class Long | SEDAN | 가솔린·디젤 / 가솔린·PHEV | W223-fl / V223-fl |
| Mercedes-Maybach S-Class | SEDAN | 가솔린 | Z223-fl |
| GLA / GLB | SUV | 가솔린 | H247-fl / X247-fl |
| GLC / GLC Coupé | SUV | 가솔린·디젤 / 가솔린 | X254 / C254 |
| GLE / GLE Coupé / GLS | SUV | 가솔린·디젤 | V167-fl / C167-fl / X167-fl |
| Mercedes-Maybach GLS | SUV | 가솔린 | X167-fl |
| G-Class / 전기 G-Class | SUV | 가솔린·디젤 / 전기 | W465 / N465 |
| EQE / EQE SUV / EQS SUV | SEDAN / SUV / SUV | 전기 | V295 / X294 / X296 |
| Mercedes-Maybach EQS SUV | SUV | 전기 | Z296 |
| Mercedes-Maybach SL | CONVERTIBLE | 가솔린 | Z232 |
가격: 공식 가격표 PDF(…/Mercedes-Benz-Korea-Price-List_261002.pdf, 사용자가 받은 파일과 sha256 동일). VAT 표기 없음 → D-35에 따라 가격 빈칸. UNCONFIRMED: EQS 세단·EQA·EQB 판매.

## Audi (audi.co.kr/ko/models/, 가격은 컨피규레이터 라인업, 2026-10-04 열람, 세대 코드 공식 미표기)
A5(59,900,000 Advanced · 65,900,000 S-line~), S5 85,900,000~, A6(66,300,000 Comfort · 68,800,000 Advanced · 73,300,000 S-line~ · 45 TFSI quattro S-line 86,900,000), Q5(69,900,000 · 77,900,000~), Q5 Sportback 72,900,000~, Q7(TDI 118,000,000 · TFSI 121,000,000 · Premium 123,400,000~), Q8(TDI 122,500,000 · TFSI 125,500,000 · Premium 129,500,000~), RS Q8 performance 198,800,000~, Q4 e-tron(66,300,000 · Premium 71,800,000) / Sportback 69,800,000~, Q6 e-tron S line 95,800,000, S e-tron GT 177,650,000~ · RS e-tron GT performance 224,900,000~. **A7·Q8 e-tron은 현재 라인업에 없음.** A6 e-tron은 있음(요청 외).

## Porsche (porsche.com/korea/ko/models/, MSRP, MY2027, 세대 코드 공식 미표기)
Cayenne(149,900,000 · E-Hybrid 154,600,000 · S E-Hybrid 163,600,000 · GTS 207,600,000 · Turbo E-Hybrid 230,400,000), Cayenne Coupé(154,300,000~ 6종), Cayenne Electric(143,700,000 · S 165,200,000 · Turbo 191,000,000), Cayenne Coupé Electric(148,300,000~), 911(Carrera GTS 247,300,000 ~ Turbo S Cabriolet 368,000,000, 9종), Taycan(134,600,000 ~ Turbo GT 297,800,000), Taycan Cross Turismo(4 146,400,000 · 4S 164,000,000 · Turbo 220,800,000), Panamera(4 184,700,000 ~ Turbo S E-Hybrid 350,600,000), Macan Electric(4 112,400,000 · 4S 121,900,000 · GTS 138,000,000 · Turbo 146,400,000). 내연 Macan 목록 없음.

## Tesla (tesla.com/ko_kr, "차량 가격", VAT 미표기)
Model Y(프리미엄 RWD 49,990,000 · 프리미엄 Long Range AWD 66,990,000), Model Y L 프리미엄 AWD 72,990,000, Model 3(RWD 46,990,000 · Premium Long Range RWD 59,990,000 · Performance AWD 69,990,000), **Cybertruck 한국 판매 중**(Premium AWD 145,000,000 · Cyberbeast 160,000,000, 후자는 텍스트로만 확인).

## Lexus (lexus.co.kr, "권장소비자가격")
ES(All-New ES) **사전계약**: ES 350e(71,600,000~83,900,000), ES 500e(77,000,000·84,900,000), ES 350h(72,900,000·77,800,000), ES 350h AWD(75,900,000·80,800,000). **ES 300h는 사이트에 없음.** NX 350h(67,830,000·77,130,000), NX 450h+ 75,730,000, NX 450h+ F SPORT 83,430,000, RX 350h(87,900,000·98,700,000) — **RX 350은 없음(350h)**, RX 450h+ 111,130,000, RX 500h 121,100,000.

## Volvo (volvocars.com/kr, "소비자 판매가격")
XC40(52,300,000·54,900,000), XC60(65,700,000·73,300,000, T8 91,200,000), XC90(88,200,000·99,900,000, T8 116,200,000), EX30 39,910,000, EX90 106,200,000(상담 신청), ES90 72,940,000(상담 신청), S90(65,300,000·71,300,000, T8 91,400,000). **EX60은 한국 사이트 없음(404).**

## Jeep (jeep.co.kr/2026/wrangler.html)
Wrangler: SPORT S 4도어 75,700,000 · SAHARA 4도어 HT 84,400,000 / PT 87,400,000 · RUBICON 2도어 83,900,000 · 4도어 HT 86,900,000 / PT 89,900,000. Goldilocks Edition 87,900,000.

## Bentley · Land Rover — 미확인
- Bentley: 한국어 모델 페이지 없음(글로벌 Bentayga 페이지에 한국 hreflang 없음) → 국내 판매 근거를 사람이 확인해야 함.
- Land Rover: landrover.co.kr이 이 환경에서 DNS 실패 → 사람이 다른 네트워크에서 확인 필요. E-track에는 사용자 제공 공식 가격표(260408_RR_PRICE CHART_DX.pdf)로 옮긴 디펜더·레인지로버 스포츠 가격이 있음.

## 사용자 목록과 다른 점 (사람 확인 필요)
A7·Q8 e-tron 국내 라인업 없음 / EX60 국내 없음 / ES 300h·RX 350 없음(ES 350h·RX 350h) / Cybertruck 국내 판매 중 / Lexus ES 신형은 사전계약 단계.

## Polestar · MINI (00 D-122, 2026-10-07 조사, Claude Code)
TIER_B(구경)만. 리뷰 분석(TIER_A) 대상 아님. 세대 코드는 공식 한국 페이지에 없어 "현행".

### Polestar (polestar.com/kr, 폴스타오토모티브코리아)
- 판매 차종(메뉴): Polestar 2 · 3 · 4 coupé. **Polestar 5는 "2027년 국내 출시 예정" → 제외.**
- 가격: 각 사양 페이지의 파워트레인 열 가격. VAT 표기 없음 → D-90 NOT_STATED. 3·4는 구성기(/kr/configure/…) 기본가격과 같음.
  - Polestar 2 (/kr/polestar-2/specifications/, "판매 시작가"): Standard range Single motor 43,900,000 · Long range Single motor 54,900,000 · Long range Dual motor 60,900,000
  - Polestar 3 (/kr/polestar-3/specifications/, "가격"): Rear motor 77,900,000 · Dual motor 85,900,000 · Performance 99,900,000
  - Polestar 4 coupé (/kr/polestar-4-models/polestar-4-coupe/specifications/, "가격 시작"): Rear motor 66,900,000 · Dual motor 69,900,000
- 사람 확인 필요: Polestar 2는 메뉴에 주문·시승 링크가 없고 /kr/configure/polestar-2/는 모델 페이지로 넘어감(가격은 사양 페이지에 있음). Polestar 4 사양 표의 Dual motor 구동방식이 "전륜 구동"으로 적혀 있음(옮기지 않음).
- 옵션·팩(Plus·Pilot·Performance pack 등) 가격은 넣지 않음(D-35).

### MINI (mini.co.kr, 가격 정보 페이지 /ko_KR/home/Product-Information-KR.html)
- 판매 차종(가격 정보 페이지 7개): The MINI Cooper(3도어) · Cooper 5-Door · Cooper Convertible · Countryman · All-Electric Cooper · All-Electric Aceman · All-Electric Countryman. 클럽맨은 메뉴에 페이지가 남아 있으나 가격 정보 페이지에 없어 제외.
- 가격: 가격 정보 페이지의 "전체 가격 정보" PDF(mini.co.kr …/pricelist/MINI-All-Models-Price-List_260812.pdf…, 제목 "2026년식 MINI 모델 가격표 (2026.07.01 기준)", "권장 소비자 가격 (부가세 포함)") → INCLUDED_STATED, valid_from 2026-07-01. 차종별 "가격/옵션 정보" PDF(minikr.co.kr/2023/pdf-cta/images/{모델}-Price-Option-List.pdf, "권장 소비자 가격 (VAT 포함)")와 24개 가격이 모두 같음. 트림명은 차종별 PDF 표기를 따름.
  - Cooper: C Essential 36,300,000 · C Classic 42,500,000 · S Favoured 48,300,000 · John Cooper Works 55,900,000 (C_JCW·S_JCW "추후 공개" → 제외)
  - Cooper 5-Door: C Essential 37,600,000 · C Classic 43,900,000 · S Favoured 49,800,000 (C_JCW·S_JCW "추후 공개" → 제외)
  - Cooper Convertible: C Classic 48,900,000 · S Favoured 53,900,000 · JCW Convertible 59,900,000 (C_JCW·S_JCW "추후 공개" → 제외)
  - Countryman: S ALL4 Essential Edition 46,200,000 · S ALL4 Classic 51,300,000 · S ALL4 Favoured 57,500,000 · JCW Countryman ALL4 67,200,000 (S ALL4_JCW "추후 공개" → 제외)
  - All-Electric Cooper: SE Classic Limited 49,900,000 · SE Classic 52,500,000 · SE Favoured 56,100,000 · JCW 60,500,000
  - All-Electric Aceman: E Classic 49,800,000 · SE Favoured 58,000,000 · JCW Aceman 62,500,000
  - All-Electric Countryman: E Classic 58,900,000 · SE ALL4 Favoured 63,500,000 · SE ALL4 JCW 66,100,000
- 구동방식은 옵션 리스트의 "구동 방식" 행(전륜구동 FWD, 사륜구동 AWD).
- 전체 가격표는 글꼴 CMap을 공급해 pdf.js로 글자를 읽음(2026-10-07 23시대). 표기 차이: 전체 가격표는 5도어 세 번째 트림을 「5-DOOR C_FAVOURED」, 컨트리맨 첫 트림을 「ALL4_ESSENTIAL」로 적고, 차종별 옵션 리스트는 「5-DOOR S_Favoured」「S ALL4_Essential Edition」으로 적음(가격은 같음). 2026-10-07 사용자 결정: 트림명은 차종별 옵션 리스트 표기 그대로 둔다(5도어 「S_Favoured」는 제원 PDF의 S 열을 씀). 전체 가격표에는 「면세 가격」 행도 있으나 넣지 않음(권장 소비자 가격만).

### 제원 (docs/research/specs_kr_2026-10-07/polestar.csv, mini.csv)
- 공식 표에 있는 값만. Polestar 출력은 kW/hp 표기라 PS 칸 비움. MINI 토크는 kg·m만 표기라 N·m 칸 비움. 트렁크는 범위·바닥 하단 포함 표기라 비움.
- 미확인(빈칸): MINI Countryman(내연기관) — 제원 PDF가 2026년식(S ALL4·JCW 열)과 2025년식(Classic·Favoured 열) 두 쪽이고 가격표 트림과 어느 연식이 대응하는지 표기가 없어 넣지 않음. Polestar 2 공차중량·전비(정부 신고 안내 문단에만 있음), Polestar 3 배터리 용량(트림 대응 없음), Polestar 4 전폭(미러 포함 값만), 좌석 수(폴스타 사양 표에 없음), 전기 MINI `top_speed_kmh`(표에 없음).

### 시승 링크 (D-92, 넣지 않음 — 사람 승인 후)
- polestar: https://www.polestar.com/kr/test-drive/booking/ (200, title "시승 예약하기", h "시승 예약" · "01 모델 선택") — 홈 메뉴 '시승 예약'
- mini: https://www.mini.co.kr/ko_KR/home/ecrm/test-drive.html (200, title "MINI 시승신청") — 홈 메뉴 'MINI 시승 신청'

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

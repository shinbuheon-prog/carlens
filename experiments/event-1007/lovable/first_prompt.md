# 첫 프롬프트 (Lovable에 그대로 붙여 넣기)

> 출처: `experiments/event-1007/data/cars.json`, `trims_preview.json` (D-41 공식 가격표). 참조 화면: `reference/index.html`, `reference/screens/*.png`.
> 이 프롬프트는 Supabase·로그인·서버 저장을 쓰지 않는다(D-27, D-40). 아래 ``` 블록 안만 복사한다.

```
한국어 단일 페이지 웹앱을 만들어 줘. 이름: "carlens 구경 (실험)". 차를 살 생각이 없어도 돌려 보며 구경하는 페이지야.
Supabase, 로그인, 서버 저장, 외부 API, 이미지 생성은 쓰지 마. 모든 데이터는 아래 JSON을 코드에 상수로 넣어.
차량 사진·AI 생성 이미지·아이콘 일러스트를 넣지 마. 애니메이션 없이 깔끔한 데이터 화면(흰 배경, 회색 선, 둥근 칩)으로.
<head>에 <meta name="robots" content="noindex">를 넣어.

섹션 순서(위에서 아래):
1) 히어로: 제목 "후기마다 말이 다르다면, 공통과 엇갈림만 보세요". 부제 1문장: 국내외 리뷰를 출처와 함께 한 줄 주장으로 정리해 어디에 동의하고 어디에서 갈리는지 보여 준다. 작은 배지 "실험 화면 · 서버 전송 없음".
2) 구경하기: 칩 두 줄. 금액대 [전체, 1억 미만, 1억~2억, 2억 이상], 차체 [전체, 세단, SUV]. 두 필터는 AND로 동작하고 "N개 차종"을 표시.
   카드 8개(CARS). 카드: 상태 배지(consensus_ready="합의 지도 있음", coming_soon="정리 예정"), 모델명(+세대), 차체·시작 트림, "시작가 72,000,000원" 형식(가격 null이면 "가격표 수집 전"), price_source_note를 작은 회색 글씨로.
   coming_soon 카드에는 "보고 싶어요 · 0" 버튼. 누르면 "보고 싶어요 · 1 (눌렀어요)"로 바뀌고 비활성. 브라우저당 차종별 1회만, localStorage 키 "carlens.interest.v1"에 {slug:true} 저장. localStorage 접근이 실패해도 화면은 정상이고 메모리로만 동작.
   카드 아래 안내: "보고 싶어요"는 차종별 익명 집계로만 쓰이며 합의 결과에 영향을 주지 않는다. 숫자는 이 브라우저에만 저장된다.
   consensus_ready 카드에는 "합의 지도 보기" 링크(아래 합의 지도 섹션으로 이동하고 해당 탭 선택).
3) 합의 지도: consensus_ready 차종 2개 탭. 2x2 칸: 공통 특장점 / 공통 아쉬운 점 / 엇갈리는 평가 / 이런 분께 맞음. 각 칸 제목 옆에 "샘플" 배지, 본문은 "{모델} — 승인된 리뷰 주장이 연결되면 출처 링크와 함께 표시됩니다." 와 "샘플 자리" 2줄. 실제 리뷰처럼 보이는 문장을 지어내지 마.
   아래에 점선 상자: "이미지·영상 자리 — 라이선스가 확인된 이미지 또는 유튜브 임베드만 사용합니다".
4) 한국 트림·공식 가격: 같은 2개 탭. 표 [트림, 연료, 구동, 가격(원)] — TRIMS에서 car_slug로 거른다. 표 아래 출처(해당 차종 price_source_note)와 "연료·구동은 공식 사양 확인 전 임시 표기입니다". 모바일(<760px)에서는 연료·구동 열을 숨긴다.
5) 만드는 방식 4단계 카드: 출처 모으기 → 한 줄 주장(사람 검수) → 한국 트림 연결 → 공통·엇갈림(리뷰 한 편당 한 표, 총점 없음).
6) 함께하기: 카드 3개.
   (a) 새 차종 알림 신청: 이메일 입력, 동의 안내 박스("수집 항목: 이메일 · 이용 목적: 알림 발송 · 수집 주체: carlens 베타 운영자(개인 명의) · 연락처: [행사 전용 이메일 — Lovable 화면에서 입력] · 보유 기간: [결정 필요] (베타 종료 시 또는 수신 거부 시 즉시 파기) · 동의하지 않으면 신청할 수 없지만 합의·구경 화면은 그대로 이용할 수 있습니다"), "개인정보 수집·이용에 동의합니다" 체크박스, 신청 버튼. 제출 시 이메일 형식과 동의를 검사하고, 통과하면 "리허설 화면입니다. 서버로 전송되지 않았습니다."만 표시. 아무 데도 보내지 마.
       서버 수집은 운영과 분리된 새 Supabase 프로젝트 또는 외부 폼 링크로만 한다. 리허설 1차는 카드 아래에 "외부 폼 링크 자리(EVENT_FORM_URL_PLACEHOLDER)" 텍스트만 둔다.
   (b) 딜러·메이커 문의: 이메일 입력칸 없이 "메일로 문의" 버튼 하나. 링크는 mailto:EVENT_EMAIL_PLACEHOLDER?subject=[carlens] 딜러·메이커 문의 (제목은 URL 인코딩). 안내: "받은 메일 주소는 문의 응대에만 씁니다 · 수집 주체: carlens 베타 운영자(개인 명의) · 보유 기간: [결정 필요] (베타 종료 시 또는 수신 거부 시 즉시 파기)".
   (c) 튜닝·용품 업체 소개: 제목 옆 "광고" 배지, 이메일 입력칸 없이 "메일로 소개 문의" 버튼. 링크는 mailto:EVENT_EMAIL_PLACEHOLDER?subject=[carlens] 튜닝·용품 업체 소개 (광고). (b)와 같은 안내 + "이 영역은 광고이며 합의 지도와 분리됩니다".
   EVENT_EMAIL_PLACEHOLDER는 그대로 두고, 실제 주소는 나중에 화면에서 직접 바꾼다.
7) 푸터: "광고·제휴 영역은 리뷰 합의 지도와 분리되어 있으며 합의 결과·순서에 영향을 주지 않습니다." / 가격 출처 2줄 / "합의 지도의 내용은 모두 샘플 자리이며 실제 리뷰 문장이 아닙니다."

반응형: 1280px과 390px 모두 가로 스크롤이 없어야 해. 카드는 auto-fill 그리드(최소 240px), 모바일에서 2x2 칸·4단계·폼은 1열.

CARS =
[
{"slug": "bmw-5-g60", "model": "BMW 5시리즈", "generation": "G60", "body": ["세단"], "price_band": "1억 미만", "entry_trim": "520i", "entry_price_krw": 72000000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "consensus_ready"},
{"slug": "benz-e-w214", "model": "벤츠 E클래스", "generation": "W214", "body": ["세단"], "price_band": "1억 미만", "entry_trim": "E 200 AVANTGARDE", "entry_price_krw": 77500000, "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)", "status": "consensus_ready"},
{"slug": "bmw-x5", "model": "BMW X5", "generation": null, "body": ["SUV"], "price_band": "1억~2억", "entry_trim": "X5 xDrive30d xLine (7인승)", "entry_price_krw": 119200000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "bmw-7", "model": "BMW 7시리즈", "generation": null, "body": ["세단"], "price_band": "1억~2억", "entry_trim": "740i xDrive M 스포츠", "entry_price_krw": 177400000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "bmw-x7", "model": "BMW X7", "generation": null, "body": ["SUV"], "price_band": "1억~2억", "entry_trim": "X7 xDrive40i 디자인 퓨어 엑설런스 (7인승)", "entry_price_krw": 154700000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "defender-rangerover-sport", "model": "랜드로버 디펜더·레인지로버 스포츠", "generation": null, "body": ["SUV"], "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "taycan-xc90", "model": "포르쉐 타이칸·볼보 XC90", "generation": null, "body": ["세단", "SUV"], "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "lexus-rx500h", "model": "렉서스 RX 500h", "generation": null, "body": ["SUV"], "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"}
]

TRIMS =
[
{"car_slug": "bmw-5-g60", "trim_name": "520i", "price_krw": 72000000, "fuel": "gasoline", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "520i M 스포츠", "price_krw": 76100000, "fuel": "gasoline", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530i xDrive", "price_krw": 86500000, "fuel": "gasoline", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530i xDrive M 스포츠", "price_krw": 91200000, "fuel": "gasoline", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "523d", "price_krw": 79100000, "fuel": "diesel", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "523d M 스포츠", "price_krw": 83300000, "fuel": "diesel", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "523d xDrive", "price_krw": 82200000, "fuel": "diesel", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "523d xDrive M 스포츠", "price_krw": 86300000, "fuel": "diesel", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530e", "price_krw": 91500000, "fuel": "phev", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530e M 스포츠", "price_krw": 94800000, "fuel": "phev", "drivetrain": "RWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530e xDrive M 스포츠", "price_krw": 98000000, "fuel": "phev", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "530e xDrive M 스포츠 프로", "price_krw": 101200000, "fuel": "phev", "drivetrain": "AWD"},
{"car_slug": "bmw-5-g60", "trim_name": "550e xDrive M 스포츠 프로", "price_krw": 116700000, "fuel": "phev", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 AVANTGARDE", "price_krw": 77500000, "fuel": "gasoline", "drivetrain": "RWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 EXCLUSIVE", "price_krw": 77500000, "fuel": "gasoline", "drivetrain": "RWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 AMG Line", "price_krw": 81000000, "fuel": "gasoline", "drivetrain": "RWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 220 d 4MATIC EXCLUSIVE", "price_krw": 87200000, "fuel": "diesel", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 300 4MATIC EXCLUSIVE", "price_krw": 94800000, "fuel": "gasoline", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 300 4MATIC AMG Line", "price_krw": 99000000, "fuel": "gasoline", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 350 e 4MATIC EXCLUSIVE", "price_krw": 100000000, "fuel": "phev", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 450 4MATIC AMG Line", "price_krw": 116000000, "fuel": "gasoline", "drivetrain": "AWD"},
{"car_slug": "benz-e-w214", "trim_name": "E 450 4MATIC EXCLUSIVE", "price_krw": 129600000, "fuel": "gasoline", "drivetrain": "AWD"}
]
```

# 첫 프롬프트 (Lovable에 그대로 붙여 넣기)

> 기준 화면: `reference/index.html`, 스크린샷 `reference/screens/desktop-1280.png`·`tablet-768.png`·`mobile-390.png`.
> 데이터: `data/cars.json`(차종 10개), `data/trims_preview.json`(D-41 공식 가격표), `data/reviews.json`·`data/images.json`(지금은 빈 배열).
> 규칙: D-38~D-50. Supabase·로그인·서버 저장을 쓰지 않는다(D-27, D-40, D-42). 아래 ``` 블록 안만 복사한다.

```
한국어 단일 페이지 웹앱을 만들어 줘. 제목 "carlens · 시승후기 합의 지도 (베타 실험)".
금지: Supabase, 로그인, 서버 저장, 외부 API·폰트·이미지 CDN, 이미지 생성, 애니메이션, 총점·순위·승자·추천 표현.
첫 로드에서 외부 네트워크 요청은 0건이어야 해(폰트도 시스템 폰트만, 이미지는 프로젝트에 포함한 파일만). 모든 데이터는 아래 JSON을 코드 상수로 넣어.
<html lang="ko">, <meta name="robots" content="noindex">, description, og:title, og:description, og:type=website(og:image 없음).

디자인: 다크. 배경 #0f1218, 카드 #171c26, 선 #2a3140, 글자 #eef1f6, 보조 #a3adbf, 강조(초록) #4cc38a, 경고(노랑) #f2b84b, 파랑 #7fb4ff. 카드 둥근 모서리 14px. 최대 폭 1120px.
접근성: 모든 버튼·칩·탭·링크 버튼·로고 링크는 높이 44px 이상, :focus-visible 초록 3px 외곽선, 이메일 입력에 보이는 <label>.

모드(D-75): 붙여 넣는 데이터 맨 앞의 MODE 줄을 따른다. MODE = rehearsal(사람이 확인한 후기 0건)이면 후기에 기대는 것은 하나도 만들지 마: 합의 지도 탭·칸·배지·막대, "샘플"·"예시" 배지, "출처 N개 중 M개", "좋다/아쉽다 N", 근거 경로, 사람들이 좋아한 것·갈린 것, 전문가는 이렇게 봤어요, 국가별 시선, 카드의 "합의 보기 가능"·"합의 지도 보기"·"가격·후기 준비중", 푸터의 "샘플" 문장. 합의 지도 자리(#consensus 제목 아래)에는 문장 하나만: "후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다". 보이는 것: 헤드라인, 구경 띠(사진·스펙·영상·한국 가격·다음에 구경할 차), 가격 사다리, 방법, 관계 공개, 함께하기, 개인정보 안내. MODE = normal이면 아래 규칙 전체를 따른다.
섹션 순서:
0) 상단 네비: 로고 "car"+초록 "lens"(#top), 링크 구경(#browse)·합의 지도(#consensus)·공식 가격(#trims)·함께하기(#join).
1) 히어로: 배지 "베타 실험 · BMW 5시리즈(G60) · 벤츠 E클래스(W214) · 서버 전송 없음", 제목 "후기마다 말이 다르다면,<br><초록>공통과 엇갈림</초록>만 보세요", 설명 1문장(출처와 함께 한 줄씩 정리, 사람이 확인한 것만). CTA 2개: "차종 구경하기"→#browse(초록), "새 후기 알림 받기"→#notify.
2) 구경(#browse): 제목 "오늘은 어떤 차를 구경할까요?". 칩 한 줄: [1억원 미만][1억~2억원][2억원 이상] | [SUV][세단][전기·하이브리드] + "필터 초기화" 링크 버튼.
   - 금액대는 하나만 선택(다시 누르면 해제), 차체도 하나만, 전기·하이브리드는 켜고 끄기. 세 조건은 AND. 칩은 aria-pressed로 상태 표시.
   - 금액대 매칭은 price_band 값("1억 미만","1억~2억","2억 이상"), 차체는 body 배열 포함, 전기·하이브리드는 fuel 배열에 phev·electric·hybrid가 있는 차. fuel이 null인 차는 연료 필터에서 제외(D-47).
   - "N개 차종" 표시, 0개면 "조건에 맞는 차종이 없습니다. 다른 금액대를 고르거나 필터를 초기화해 보세요." 상자.
   - 구경 띠(r11, D-61): 카드 10개(차종 하나당 하나, 합치지 마. D-46)를 가로 스크롤(scroll-snap)로. 1280px 3열 / 768px 2열 / 375px 1.2열(스와이프), 모서리 16px, 카드 사이 8px, 오른쪽 위에 ◀ ▶ 버튼(44px). 숫자·"인기"·"추천"·순위 배지 금지.
     사진 칸(4:3, 카드의 대부분): IMAGES의 human_checked=true 사진(상대경로·data:image만)이 1장이면 큰 사진, 2장 이상이면 왼쪽 큰 사진 + 오른쪽 작은 사진(최대 3칸). 없으면 스펙 카드(차종명, "차체 SUV/세단", 노란 "준비중" — consensus_ready 차는 "사진 준비중"). 사진 위 글자는 흰색 + 아래쪽 그라데이션. 오른쪽 아래 "사진 N장"(0장이면 숨김). 오른쪽 위 원형 반투명 저장 버튼(aria-label "차종명 나의 차고에 저장", Enter로 열고 Esc로 닫기) → "♥ 갖고 싶은 차" / "⭐ 타보고 싶은 차" 토글(aria-pressed).
     사진 아래 한 줄: "모델(+세대) · 차체 · 연료(한글, null이면 연료 확인 전)". body_status 또는 fuel_status가 "일반 상식, 공식 확인 전"이면 그 아래 작은 글씨 "차체 …/연료 일반 상식, 공식 확인 전". 카드에는 가격을 쓰지 않는다. 사진이 있으면 "사진 출처" 링크만(작성자·라이선스는 상세 패널에).
     consensus_ready 차: 초록 배지 "합의 보기 가능" + "합의 지도 보기" 링크(#consensus로 가며 해당 탭 선택). coming_soon 차: "가격·후기 준비중" + 노란 테두리 버튼 "보고 싶어요" ↔ "보고 싶어요 (눌렀어요)" 토글(aria-pressed, 숫자 없음). localStorage 키 "carlens.interest.v1"에 {slug:true}, 해제하면 키 삭제(멱등). 접근 오류여도 메모리로 동작. 서버로 보내지 마.
     '보고 싶어요'와 서버 집계(선택 안, optional_backend)는 cars.json의 coming_soon 8개만 대상이다. bmw-5-g60·benz-e-w214(consensus_ready) 카드에는 버튼이 없어 브라우저 저장도 서버 집계도 하지 않는다.
     구경 띠는 헤드라인 바로 아래, 조건 필터는 띠 아래(D-67). 사진 칸을 누르면 띠 아래 상세 패널(제목에 포커스, 닫기 버튼): 큰 사진 1장 + 썸네일(누르면 큰 사진 교체, 사진마다 작성자·라이선스·출처·수정 내용) → 영상(VIDEOS, 없으면 "영상 준비중") → 사람들이 좋아한 것 → 갈린 것(REVIEWS 합의 규칙. 확인된 후기가 없으면 둘 다 "예시 · 원문 대조 전" 배지) → 한국 가격(TRIMS가 있는 차만, 기본은 접힘 "공식 가격 펼치기", 작은 막대, 벤츠 VAT 여부 미확인 문구, "가격 사다리에서 보기" #price-ladder) → 다음에 구경할 차. coming_soon 차는 사진·영상 뒤에 "가격·후기 준비중"만 쓰고 값을 만들지 마.
     coming_soon 차라도 TRIMS에 공식 가격이 있으면(r12, D-66) 상세 패널에 "후기 준비중" + 한국 가격 블록을 보여 줘. 카드에는 여전히 숫자를 쓰지 마. 연료 mhev는 "마일드 하이브리드".
     전문가는 이렇게 봤어요(D-70~D-73): 영상 다음에, COMMENTS(확인된 유튜브 행)가 있을 때만 카드(채널명·국내/해외 배지·"○○는 [항목]을 좋게/아쉽게 봤어요"·확인된 한 줄 요약·"좋다/아쉽다 1표"·요약 표기(D-77: summary_tool이 있으면 "AI 요약 · 사람이 확인 · 도구명", 없으면 "직접 정리")·영상 보기 새 탭 링크). 채널명 순 고정, 채널끼리 갈린 항목은 "엇갈린 시선"에 양쪽을 나란히, 해석 문구·따옴표 인용 금지. 없으면 "영상 후기 준비중"만.
     국가별 시선: 확인된 후기에 source_country(KR/INT)가 있을 때만 "국내 N · 해외 M"과 국가별 한 줄 요약. 없으면 영역을 만들지 마.
     다음에 구경할 차(D-63): EDGES(from_slug, to_slug, reason_ko)에서 2~3장. reason_ko는 그대로 쓰고 지어내지 마. 두 차 모두 TRIMS가 있으면 "가격 사다리에서 보기 · 벤츠 VAT 여부 미확인" 링크.
   - 나의 차고(D-62, D-65): 저장한 차 이름만 "♥ 갖고 싶은 차" / "⭐ 타보고 싶은 차" 두 목록으로. localStorage 키 "carlens.garage.v1" {want:{slug:true}, ride:{slug:true}}, try/catch, 막히면 메모리. 서버 전송·합계 금액 금지.
   - 가격대로 구경: TRIMS 가격으로 칩 [7천만 원 미만][7천만~8천만 원][8천만~1억 원][1억 원 이상](다시 누르면 해제). 결과는 트림 단위 "차종 · 트림 · 가격원"(벤츠는 "(VAT 여부 미확인)"), 없으면 "이 구간은 아직 데이터가 없어요". 다른 차종을 권하지 마.
   - 이벤트 이름 상수 DISCOVER(띠 스크롤·가격 칩), VEHICLE_VIEW(상세 열기), SAVE(차고 저장), NEXT_CAR(다음 차)만 메모리에 기록하고 전송하지 마(D-64).
   - 안내 문구: "보고 싶어요"는 개인 식별 없이 차종별 익명 집계로만 쓰이며 합의 결과에 영향을 주지 않는다. 숫자와 목록은 이 브라우저에만 저장된다.
   - 접이식 <details> "내 구경 목록 (N)": 내가 누른 차 이름 목록, 없으면 "아직 누른 차가 없습니다."
3) 합의 지도(#consensus): 탭 2개(BMW 5시리즈 G60 / 벤츠 E클래스 W214, role=tab, aria-selected, ←/→ 키로 이동).
   - 미디어 칸: 그 차의 human_checked=true IMAGES(상대경로·data:image만)는 사진 + "사진: 작성자 · 라이선스 · 출처" 표기. 영상은 VIDEOS(사용자가 원문 대조한 유튜브만, 지금은 빈 배열)에서만: 썸네일 없이 제목·채널 텍스트 카드 + "▶ 영상 불러오기"(누른 뒤에만 youtube-nocookie iframe), 없으면 "영상 준비중" 카드(D-55). image_url이 http(s):// 또는 //로 시작하면 human_checked여도 그리지 마(D-48). iframe 주소는 https://www.youtube-nocookie.com/embed/{id}(누르기 전 YouTube 요청 금지). 둘 다 없으면 "차종 이미지 · 영상 영역 / 라이선스가 확인된 사진 또는 유튜브 임베드만" 점선 상자.
   - 카드 3칸: 공통 특장점(초록) / 공통 아쉬운 점(노랑) / 엇갈리는 평가(파랑). "이런 분께 맞음" 칸은 판정 규칙이 정해질 때까지 데이터가 있어도 만들지 마(D-44).
   - REVIEWS 규칙: human_checked=true 행만 사용(false는 어디에도 표시 금지). dimension은 [RIDE, HANDLING, NVH, POWERTRAIN, EFFICIENCY, INTERIOR_QUALITY, INFOTAINMENT, SECOND_ROW, CARGO, VALUE, AS_NETWORK, RESIDUAL, PROMOTION_VOLATILITY, KR_OPTION_FIT] 중 하나만(그 외 무시). 화면에는 LABELS의 한글 표기를 쓰고(코드값은 title 속성에), 저장·비교는 코드값으로 해(D-49). LABELS에 없는 값은 만들지 말고 코드값을 그대로 보여 줘. 출처 1개 × dimension 1개 = 1표(같은 출처의 여러 행은 다수결). 같은 출처×dimension이 긍정·부정 동률이면 N·M 집계에서 모두 빼(동률만 낸 출처는 N에도 넣지 마, D-44). N = 표가 하나라도 있는 서로 다른 source_url 수.
     dimension에 positive 표만 있으면 특장점, negative만 있으면 아쉬운 점. M = 그 dimension의 서로 다른 출처 수. M ≥ 3(MIN_REVIEWS_FOR_DISPLAY)이면 "공통"으로 "출처 N개 중 M개"와 M/N 비율 막대, 각 출처의 한 줄 요약과 원문 링크. M < 3이면 "참고 의견 (출처 3개 미만)" 소제목 아래에 "참고 의견(출처 M개)"로 따로 표시. 공통이 하나도 없으면 "출처 3개 이상이 같은 평가를 한 항목이 아직 없습니다."
     positive와 negative가 서로 다른 출처에서 모두 있으면 엇갈리는 평가에 "좋다 출처 a개 · 아쉽다 출처 b개 (전체 N개)".
     각 출처 줄은 한 줄 요약을 먼저 쓰고 그 아래 "출처: 제목(링크) · 작성자". 엇갈리는 평가는 제목 바로 아래에 "좋다 출처 a개 · 아쉽다 출처 b개 (전체 N개)"를 두고, 각 줄 앞에 초록 "좋다" / 노랑 "아쉽다" 배지.
     각 항목 아래 "근거 경로 보기" 버튼(44px 이상): 누르면 지도 아래 패널에 그 항목의 출처마다 4칸 "주장(좋다/아쉽다 + 한 줄 요약) → 출처(제목 · 작성자 · source_type · source_country가 있으면 국내/해외 배지) → 원문 링크 → 확인 상태(human_checked면 "원문 대조 후 (사람 확인 · retrieved_at)")", 닫기 버튼. REVIEWS에서만 만든다. 메타 줄에 source_country가 있는 출처만 세어 "국내 a · 해외 b"(값이 없는 출처는 "국가 미기재 c", 추측 금지, D-56).
     좋다/아쉽다 막대는 #199e70 / #c98500이고 색만 쓰지 말고 "좋다 a · 아쉽다 b" 숫자 라벨을 함께 써.
     어느 차라도 사람이 확인한 후기가 없으면 탭 위에 노란 점선 배지 "예시 · 원문 대조 전 — 차종명: 사람이 원문과 대조한 후기가 아직 없습니다. 공개 전에 대조가 필요합니다."(이 배지가 보이면 공개 검사에서 FAIL).
     그 차에 사람이 확인한 후기가 하나도 없으면(샘플 모드) 각 칸에 노란 "샘플" 배지 + "(한 줄 요약 자리)" + "출처 ○개 중 ○개 · 출처 링크 자리" + 빈 막대. 후기가 있는데 그 칸에 해당 항목만 없으면 "사람이 확인한 후기 중 이 칸에 해당하는 항목이 없습니다."(샘플 배지 없음). 리뷰처럼 보이는 문장을 지어내지 마.
4) 한국 트림 · 공식 가격(#trims): "가격표 기준월: 2026년 9월". 표 위에 TRIMS로 그린 SVG 가격 사다리(차종 칩으로 사다리에 넣을 차 선택, 기본은 BMW 5시리즈·벤츠 E클래스, 상세 패널의 "가격 사다리에서 보기"는 그 차를 추가): 차종별 가격 낮은 순 가로 막대, VAT 포함 가격(BMW·랜드로버, 랜드로버는 블랙박스·하이패스·ONE CARE 포함)은 #3987e5, VAT 여부 미확인 가격(벤츠·포르쉐·볼보·렉서스)은 #d95926 + 사선 무늬, 막대 끝에 백만원 값(소수 1자리), x축 하나(0부터 20 단위, 이중 축 금지), 범례 상시("BMW 5시리즈 (VAT 포함)", "벤츠 E클래스 (VAT 여부 미확인)"), 아래 "막대 길이는 가격만 나타내며 평가가 아닙니다. 단위: 백만원. 벤츠는 VAT 여부 미확인이므로 그대로 비교하지 마세요." 라이트/다크 배경 모두 읽히게 CSS 변수로 색을 둬. 연료 칩 [전체][가솔린][디젤][PHEV] + "가격 낮은 순" 토글. 두 차 표를 나란히(820px 이하 1열): 트림 / 연료 / 구동 / 가격(원). 560px 이하에서 연료·구동 열 숨김. 표 아래 각 차 price_source_note. 전체 주석: 옵션·등록비 제외 · 사전 예고 없이 변경될 수 있음 · 벤츠 가격표는 VAT 표기가 없어 VAT 여부 미확인 · 연료·구동은 공식 사양 확인 전 임시 표기.
5) 이렇게 만듭니다: 4단계 카드 1 수집 / 2 구조화 / 3 사람 확인 / 4 게시·갱신(출처 하나는 항목당 한 표, 총점 없음). 아래 한 줄로 관계 공개 문구(DISCLOSURE.text, 그대로, 꾸밈말 없이, D-74).
5-1) 이 화면은 이렇게 만들어집니다(#demo, 사업자·딜러용): 화살표로 이은 단계 그림 출처 → 주장 → 근거 → 한국 트림 → 합의(각 한 줄 설명). 건수·전환율 등 숫자 문구 금지(D-58). 문의는 #join의 mailto 버튼으로만.
6) 함께하기(#join): 카드 3개.
   (a) #notify 새 후기 알림: <label>이메일</label> 입력, 동의 상자("수집 항목: 이메일 · 이용 목적: 알림 발송 · 수집 주체: carlens 베타 운영자(개인 명의) · 연락처: [행사 전용 이메일 — 화면에서 입력] · 보유 기간: [결정 필요] (베타 종료 시 또는 수신 거부 시 즉시 파기) · 동의하지 않으면 신청할 수 없지만 합의·구경 화면은 그대로 이용할 수 있습니다" + "개인정보 안내 전문" #privacy 링크), "개인정보 수집·이용에 동의합니다" 체크박스, "알림 신청" 버튼. 제출 시 형식·동의만 검사하고 "리허설 화면입니다. 서버로 전송되지 않았습니다."만 표시. 카드 아래: 실제 수집은 외부 폼 링크(EVENT_FORM_URL_PLACEHOLDER) 또는 운영과 분리된 새 Supabase 프로젝트로만.
   (b) 딜러·메이커 문의: 입력칸 없음. "메일로 문의" 버튼 = mailto:EVENT_EMAIL_PLACEHOLDER?subject=[carlens] 딜러·메이커 문의(URL 인코딩). 안내: 받은 메일 주소는 문의 응대에만 · 수집 주체 carlens 베타 운영자(개인 명의) · 보유 기간 [결정 필요].
   (c) 튜닝·용품 업체 소개 + 노란 "광고" 배지: 입력칸 없음. "메일로 소개 문의" 버튼 = mailto:EVENT_EMAIL_PLACEHOLDER?subject=[carlens] 튜닝·용품 업체 소개 (광고). (b)와 같은 안내 + "광고는 합의 결과와 분리됩니다".
   EVENT_EMAIL_PLACEHOLDER는 그대로 둬. 실제 주소는 나중에 화면에서 직접 바꾼다.
7) 개인정보 안내(#privacy): 수집 항목(이메일, 알림 신청에서만) / 수집·이용 목적(알림 발송과 문의 응대) / 수집 주체(carlens 베타 운영자, 개인 명의, 회사 명의 아님) / 연락처([행사 전용 이메일 — 화면에서 입력]) / 보유 기간([결정 필요] — 베타 종료 시 또는 수신 거부 시 즉시 파기) / 동의 거부(합의·구경 화면 이용 가능) / 연결 범위(V1 서비스 DB와 연결하지 않음, 문의는 메일로만).
8) 푸터: "합의 결과는 광고·제휴와 무관하게 같은 규칙으로 산출합니다. 광고 영역은 합의 지도와 분리되어 있으며 결과·순서에 영향을 주지 않습니다." / 원문 복사 없이 요약과 링크만, 사람이 확인하지 않은 요약은 표시하지 않음 / 가격 출처 2줄 / 개인정보 안내 링크 · © carlens beta.

반응형: 1280·768·390px 모두 가로 스크롤 없음.

CARS =
[
{"slug": "bmw-5-g60", "model": "BMW 5시리즈", "generation": "G60", "body": ["세단"], "body_status": "사용자 제공 값", "fuel": ["diesel", "gasoline", "phev"], "fuel_status": "트림명 규칙, 공식 확인 전", "price_band": "1억 미만", "entry_trim": "520i", "entry_price_krw": 72000000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "consensus_ready"},
{"slug": "benz-e-w214", "model": "벤츠 E클래스", "generation": "W214", "body": ["세단"], "body_status": "사용자 제공 값", "fuel": ["diesel", "gasoline", "phev"], "fuel_status": "트림명 규칙, 공식 확인 전", "price_band": "1억 미만", "entry_trim": "E 200 AVANTGARDE", "entry_price_krw": 77500000, "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)", "status": "consensus_ready"},
{"slug": "bmw-x5", "model": "BMW X5", "generation": null, "body": ["SUV"], "body_status": "사용자 제공 값", "fuel": ["diesel"], "fuel_status": "트림명 규칙, 공식 확인 전", "price_band": "1억~2억", "entry_trim": "X5 xDrive30d xLine (7인승)", "entry_price_krw": 119200000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "bmw-7", "model": "BMW 7시리즈", "generation": null, "body": ["세단"], "body_status": "사용자 제공 값", "fuel": ["gasoline"], "fuel_status": "트림명 규칙, 공식 확인 전", "price_band": "1억~2억", "entry_trim": "740i xDrive M 스포츠", "entry_price_krw": 177400000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "bmw-x7", "model": "BMW X7", "generation": null, "body": ["SUV"], "body_status": "사용자 제공 값", "fuel": ["gasoline"], "fuel_status": "트림명 규칙, 공식 확인 전", "price_band": "1억~2억", "entry_trim": "X7 xDrive40i 디자인 퓨어 엑설런스 (7인승)", "entry_price_krw": 154700000, "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)", "status": "coming_soon"},
{"slug": "defender", "model": "랜드로버 디펜더", "generation": null, "body": ["SUV"], "body_status": "일반 상식, 공식 확인 전", "fuel": null, "fuel_status": null, "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "range-rover-sport", "model": "랜드로버 레인지로버 스포츠", "generation": null, "body": ["SUV"], "body_status": "일반 상식, 공식 확인 전", "fuel": null, "fuel_status": null, "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "taycan", "model": "포르쉐 타이칸", "generation": null, "body": ["세단"], "body_status": "일반 상식, 공식 확인 전", "fuel": ["electric"], "fuel_status": "일반 상식, 공식 확인 전", "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "xc90", "model": "볼보 XC90", "generation": null, "body": ["SUV"], "body_status": "일반 상식, 공식 확인 전", "fuel": null, "fuel_status": null, "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"},
{"slug": "rx-500h", "model": "렉서스 RX 500h", "generation": null, "body": ["SUV"], "body_status": "일반 상식, 공식 확인 전", "fuel": ["hybrid"], "fuel_status": "일반 상식, 공식 확인 전", "price_band": null, "entry_trim": null, "entry_price_krw": null, "price_source_note": "가격표 수집 전", "status": "coming_soon"}
]

TRIMS =
[
{"car_slug": "bmw-5-g60", "trim_name": "520i", "price_krw": 72000000, "fuel": "gasoline", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "520i M 스포츠", "price_krw": 76100000, "fuel": "gasoline", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530i xDrive", "price_krw": 86500000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530i xDrive M 스포츠", "price_krw": 91200000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "523d", "price_krw": 79100000, "fuel": "diesel", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "523d M 스포츠", "price_krw": 83300000, "fuel": "diesel", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "523d xDrive", "price_krw": 82200000, "fuel": "diesel", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "523d xDrive M 스포츠", "price_krw": 86300000, "fuel": "diesel", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530e", "price_krw": 91500000, "fuel": "phev", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530e M 스포츠", "price_krw": 94800000, "fuel": "phev", "drivetrain": "RWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530e xDrive M 스포츠", "price_krw": 98000000, "fuel": "phev", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "530e xDrive M 스포츠 프로", "price_krw": 101200000, "fuel": "phev", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "bmw-5-g60", "trim_name": "550e xDrive M 스포츠 프로", "price_krw": 116700000, "fuel": "phev", "drivetrain": "AWD", "price_source_note": "BMW 코리아 공식 가격표 2026년 9월. VAT 포함·옵션·등록비 제외 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 AVANTGARDE", "price_krw": 77500000, "fuel": "gasoline", "drivetrain": "RWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 EXCLUSIVE", "price_krw": 77500000, "fuel": "gasoline", "drivetrain": "RWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 200 AMG Line", "price_krw": 81000000, "fuel": "gasoline", "drivetrain": "RWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 220 d 4MATIC EXCLUSIVE", "price_krw": 87200000, "fuel": "diesel", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 300 4MATIC EXCLUSIVE", "price_krw": 94800000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 300 4MATIC AMG Line", "price_krw": 99000000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 350 e 4MATIC EXCLUSIVE", "price_krw": 100000000, "fuel": "phev", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 450 4MATIC AMG Line", "price_krw": 116000000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"},
{"car_slug": "benz-e-w214", "trim_name": "E 450 4MATIC EXCLUSIVE", "price_krw": 129600000, "fuel": "gasoline", "drivetrain": "AWD", "price_source_note": "벤츠코리아 공식 가격표 2026.09.10, 26년식. VAT 여부 미확인 (D-41)"}
]

REVIEWS = []
// 후기 데이터는 사용자가 reviews.json 내용을 붙여넣을 때만 채운다. 비어 있으면 MODE = rehearsal(D-75).
// 한 행: {"car_slug","claim_summary_ko"(원문 복사 없이 한 줄 요약),"dimension","stance":"positive|negative","source_url","source_type":"blog|youtube|community|article|survey","source_title","source_author","published_at","retrieved_at","human_checked":true|false}

IMAGES = []
// 지금은 사람이 확인한 사진이 없어 빈 배열(사진 6장은 human_checked:false로 data/images.json에만 있음, D-54).

EDGES = (data/discovery_edges.json의 edges 배열을 그대로 붙여 넣는다)

VIDEOS = []
// 한 행(D-55): {"car_slug","url","video_id","title","channel"} — data/verified_sources.json의 유튜브만. 비어 있으면 "영상 준비중".
// 한 행(D-45): {"car_slug","image_url","license","author","source_page_url","retrieved_at","human_checked":true|false}
// D-48: 재배포를 허용하는 라이선스의 이미지만, 파일은 Lovable 에셋으로 직접 올리고 그 경로를 image_url에 쓴다. 외부 URL은 넣지 않는다. 라이선스가 불명확하면 넣지 않는다.

LABELS = {"RIDE": "승차감", "HANDLING": "핸들링", "NVH": "정숙성(소음·진동)", "POWERTRAIN": "파워트레인", "EFFICIENCY": "연비·효율", "INTERIOR_QUALITY": "실내 품질", "INFOTAINMENT": "인포테인먼트", "SECOND_ROW": "2열 공간", "CARGO": "적재 공간", "VALUE": "가성비", "AS_NETWORK": "A/S 네트워크", "RESIDUAL": "잔존가치", "PROMOTION_VOLATILITY": "프로모션 변동", "KR_OPTION_FIT": "국내 옵션 적합성"}
```

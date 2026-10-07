# 브랜드별 공식 시승 신청 URL (한국 시장) — 조사일 2026-10-04

확인 방법: 공식 홈페이지 메뉴/내비게이션에서 '시승' 링크 추출 → 실제 브라우저로 이동 → 최종 URL·title·heading 확인. HTTP 상태는 페이지 안에서 `fetch(location.href)`로 확인(BMW·벤츠·아우디·테슬라·랜드로버는 curl/WebFetch를 봇 차단(403/타임아웃)해서 브라우저로만 확인). 폼 제출은 하지 않음. "로그인 필요"는 진입 화면 기준이며 최종 제출 단계는 확인하지 않음.

| brand_slug | 공식 시승 URL (최종) | HTTP | 페이지 제목/헤딩 | 로그인 필요 | 차종별 URL 패턴 | 메모 |
|---|---|---|---|---|---|---|
| bmw | https://www.bmw.co.kr/ko/fastlane/tda-experience.html | 200 | title "BMW 시승 신청" / h1 "BMW 시승 신청." | 아니오(진입 화면) | 홈 링크에서 `?series=7`, `?agCode=71GP` 쿼리 확인됨 → `tda-experience.html?series={n}` 또는 `?agCode={code}` | 홈 내비·푸터 '시승 신청'이 연결됨. curl로는 타임아웃 |
| mercedes-benz | https://www.mercedes-benz.co.kr/passengercars/test-drive.html | 200 | title "온라인 시승 신청 l 메르세데스-벤츠" / h "시승 신청" | 아니오(진입 화면) | 차종별 고정 URL은 확인 안 됨(페이지 내 Sedan/SUV 등 앵커만 있음) | 홈 '온라인 시승 신청' 링크. curl/WebFetch 타임아웃 |
| audi | https://testdrive.audikoreaevent.co.kr/lms/application/applyTestDrive.do?brandCd=A&dlrCd=&brchCd=&scId=&leadSrcCd=WA01&leadSrcDetlCd=WB03&saleOptyReqTp=20&modelCd=null | 200 | title "아우디코리아 시승 및 상담신청" / 신청 유형: 시승 신청·차량 상담·Audi to you | 아니오 | `...&modelCd={모델코드}` (홈에서 `modelCd=A6SD26` 확인). `saleOptyReqTp=20` 시승, `21` 상담으로 보임 | audi.co.kr 자체에는 시승 페이지가 없고 공식 홈(audi.co.kr/ko/) '시승신청' 버튼이 이 별도 도메인(audikoreaevent.co.kr)으로 연결됨. 이 도메인 운영 주체는 확인하지 못함(공식 홈이 링크하므로 공식 경로로 간주). audi.co.kr은 curl 403 |
| lexus | https://www.lexus.co.kr/test-drive/ | 200 | title "시승신청 \| Lexus Korea" / h "시승신청" (차량선택→전시장선택→개인정보입력) | 아니오 | 확인 안 됨 | curl로도 200 |
| genesis | https://www.genesis.com/kr/ko/experience/genesis-drive.html | 200 | title "제네시스 시승신청 - 제네시스 차량 시승신청 \| 제네시스" / h "제네시스 시승 예약" | 1단계(모델 선택)는 아니오, 이후 단계 미확인 | `https://www.genesis.com/kr/ko/experience/genesis-drive/genesis-test-drive.html?vehicleModelCode={code}` — G90 LWB=JPL, G90=JP, G80=JJ, Electrified G80=JI, G70=JU, G70 SB=JUS, GV80 Coupe=JXR, GV80=JX, GV70=JK, Electrified GV70=JV, GV60=JW, GV60 Magma=JWM, (Black: JP9/JPB/JJ9/JXY/JXB) | 옛 URL `/kr/ko/genesis-test-drive-step1.html`은 위 페이지로 리다이렉트. JJ 진입 시 "선택하신 2026 G80 차량은 아직 시승용으로 제공되지 않습니다" 문구 표시 |
| porsche | https://www.porsche.com/korea/ko/models-contact/?context=TEST_DRIVE | 200 | title "문의 양식 \| 포르쉐코리아" / h "어떤 모델을 경험하고 싶으신가요?", "시승을 위한 최소 요구 사항" | 아니오 | 모델 메뉴의 '시승 신청하기': `https://ko.servicehub.porsche.com/events/{model}testdrivepcom` (911/taycan/panamera/macan 확인) | 브랜드 단위 링크는 내비 '전기' 메뉴의 testdrive 항목. 제목에 '시승'이 없고 '문의 양식'(context=TEST_DRIVE)임. servicehub 페이지는 브라우저에서 내용이 렌더링되지 않아 확인 못 함. 내비에서 Cayenne의 시승 링크가 panameratestdrivepcom을 가리킴(사이트 측 오류로 보임) → 차종별 패턴은 미확정 취급 권장 |
| tesla | https://www.tesla.com/ko_kr/drive | 200 | title "전기차 시승 예약 - 가까운 시승 센터 찾기 \| Tesla" / h "시승 일정 예약하기" | 아니오 | 확인 안 됨(페이지에서 Model 3/Y/Cybertruck 선택) | curl/WebFetch는 403(봇 차단), 브라우저는 200 |
| volvo | https://www.volvocar.co.kr/buy/purchase/test-drive/ | 200 | title "시승 신청 \| Volvo Cars" / 본문 "TEST DRIVE", 시승 모델 선택·신청 전시장·신청자 정보 | 아니오 | 확인 안 됨(페이지 내 모델 선택) | 오너가 찾은 URL 확인됨. curl로도 200 |
| jeep | https://www.jeep.co.kr/shopping_tools/satd.html | 200 | title "Schedule A Jeep® Test Drive - Jeep Korea" / h "시승 신청" | 아니오 | 확인 안 됨. 홈 히어로에 `configurator.jeep.co.kr/visualizer/null/{code}?campaign_name=test_drive` 링크가 있으나 컨피규레이터라서 시승 페이지로 보지 않음 | 메인 내비 고정 링크 '시승신청'(data-lid=schedule-test-drive). `/test-drive`는 404 |
| land-rover | https://www.landroverkorea.co.kr/book-a-test-drive/index.html | 200 | title "랜드로버 시승 신청" / h "나만의 랜드로버, 직접 경험해 보십시오" | 아니오 | 확인 안 됨 | **landrover.co.kr은 DNS가 응답하지 않음(ERR_NAME_NOT_RESOLVED).** 현재 공식 사이트는 landroverkorea.co.kr ((주)재규어 랜드로버 코리아). 페이지 '시승 신청하기' 버튼은 같은 URL로 연결되고 폼은 스크립트로 열리는 것으로 보임 |
| polestar | https://www.polestar.com/kr/test-drive/booking/ | 200 | title "시승 예약하기" / h "시승 예약", "01 모델 선택" | 아니오(진입 화면) | 메뉴에 `/kr/test-drive/booking/polestar-3/`, `/polestar-4-coupe/` 확인 | 2026-10-07 추가(D-122). 홈 메뉴 '시승 예약' |
| mini | https://www.mini.co.kr/ko_KR/home/ecrm/test-drive.html | 200 | title "MINI 시승신청" / 차종 목록(에이스맨·쿠퍼 5도어·컨버터블 등) | 아니오(진입 화면) | 확인 안 됨 | 2026-10-07 추가(D-122). 홈 메뉴 'MINI 시승 신청'. curl은 봇 차단(타임아웃), 브라우저로 확인 |

## 참고
- 모든 URL은 브랜드 공식 홈페이지 메뉴에서 찾은 것이며, 딜러나 제3자 리드 사이트가 아님. 아우디만 별도 도메인(audikoreaevent.co.kr)을 씀.
- 실제 폼 입력이나 제출은 하지 않음.

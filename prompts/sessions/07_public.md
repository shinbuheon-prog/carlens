Session 6을 승인한다. 이제 Session 7만 실행하라.

목표: 공개 API와 페이지 3타입.
범위: GET /api/v1/vehicles/{brand}/{model}, /generations/{slug}/consensus, /compare?generations=a,b (v_* 뷰만). 페이지 /cars/{brand}/{model}, /cars/{brand}/{model}/global-reviews, /compare/{a}-vs-{b}(slug 사전순 canonical, 역순 301). 가중치 슬라이더 7축(URL query 유지, 정렬·강조만), 축별 긍/중/부 바, 이견 등급+지수, KR 적용 배지, 소스 수, verified_at, 데이터 부족 표시. PUBLISHED 아니면 preview_token 필수 + noindex, sitemap은 PUBLISHED만. BreadcrumbList JSON-LD. ISR + on-demand revalidate 훅.
UI 우선순위: 바 > 이견 등급 > KR 배지 > 소스 수 > verified_at. 이 다섯이 보이면 끝. 애니메이션·카드 매거진·차량 이미지 금지.

완료 조건: SSR 렌더 · Lighthouse SEO 경고 0 · 가중치 변경 시 정렬만 바뀌고 총점 없음(테스트 12) · 역순 slug 301(테스트 11) · preview 없는 비공개 404(테스트 10) · pnpm test 통과.
금지: drawer, 이벤트.

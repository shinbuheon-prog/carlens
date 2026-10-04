이전 세션 PR이 머지된 상태에서 Session 14만 실행하라.

# S14 영상 → claim → 합의 카드 (2026-10-04 사용자 승인, 권장 범위)

## 목표
해외·국내 유튜브 리뷰를 근거가 있는 claim으로 쌓는다. 합의가 바뀌면 이를 보여 주는 그림도 저절로 갱신되게 한다.

흐름: 영상 URL → 공식 메타데이터 → 사람이 타임스탬프 메모 작성 → AI가 claim 추출(근거 = 영상의 해당 시점) → 사람 승인 → 결정적 합의 → 우리 데이터로 그린 합의 카드.

## 지켜야 할 것 (변경 없음)
- 05 §1, 00 INGESTION_METHODS: 영상은 MANUAL_NOTE만 쓴다.
  - 영상 다운로드, 자막 수집·스크래핑, 프레임 캡처는 구현하지 않는다.
  - 서드파티 요약 도구(자막을 대신 받아 오는 것)를 쓰는 것도 같은 금지에 해당한다.
- 영상 이해 자동화(Gemini 등 외부 모델이 유튜브 URL을 입력받는 방식)는 이번 범위가 아니다. docs/strategy/video_understanding_options.md의 검토와 결정이 먼저다(DOC_CHANGE_PROPOSAL).
- 규칙 1~4는 그대로다. claim은 HUMAN 승인과 ≥1 claim_evidence, 합의는 packages/consensus, 문장마다 claim_ids.
- 규칙 13: 합의 화면은 데이터 제품이다. 카드에는 사진·애니메이션·총점·승자가 없다.

## 범위
1. **영상 소스 등록 (Source Inbox)**
   - 유튜브 URL을 정규화한다: youtu.be·shorts·m. 형식을 watch?v=ID로 바꾸고 추적 파라미터를 제거한다(URL_HASH 규칙).
   - 제목·채널은 YouTube 공식 oEmbed(https://www.youtube.com/oembed?url=…&format=json, 키 없음)로 받는다.
   - 실패하면 사람이 직접 입력한다.
   - 썸네일은 저장하지 않는다(D-55와 같음).
2. **타임스탬프 메모 편집기**
   - VIDEO 소스의 MANUAL_NOTE를 `mm:ss` 또는 `h:mm:ss`로 시작하는 줄 단위로 받는다.
   - 줄마다 시점·문장으로 파싱하고, 형식 오류는 줄 번호와 함께 보여 준다.
   - 원문 메모는 지금처럼 비공개 Storage에 저장한다.
3. **추출기 계약 확장 (prompts/extractor, Zod)**
   - VIDEO 메모는 타임스탬프 줄 단위로 chunk를 나눈다.
   - claim의 근거는 claim_evidence.locator_type='TIMESTAMP', locator_value='mm:ss', evidence_url=`https://www.youtube.com/watch?v=ID&t=SECONDSs`다.
   - excerpt는 사람 메모 원문의 해당 줄(≤200자)이다. 영상 대사를 인용하는 것이 아니다.
   - 시점 없는 줄에서 나온 claim은 NEEDS_HUMAN으로 보낸다.
4. **검수·근거 서랍**
   - Claim Review와 공개 근거 서랍에서 영상 근거를 "채널명 · 02:31 ↗"로 보여 준다.
   - 클릭하면 해당 시점으로 이동한다.
   - 임베드는 D-55 방식이다: 클릭한 뒤에만 youtube-nocookie iframe을 넣는다. 첫 로드에는 YouTube 요청이 0이어야 한다.
5. **합의 카드 (파생 콘텐츠의 첫 단계)**
   - 공개 차량의 합의 데이터(v_consensus_latest)로 그린다.
   - 결정적 SVG/OG 이미지 템플릿을 쓴다. 이미지 생성 모델은 쓰지 않는다.
   - 내용: 차원별 pos/neu/neg 막대, 리뷰 수와 국가 수, 이견 등급, verified_at, "근거: carlens-pi.vercel.app/…" 표기(운영 도메인 확정 시 교체).
   - 카드에 들어가는 숫자는 뷰에서만 나온다. 새 리뷰가 승인되어 합의가 다시 계산되면 카드도 같이 바뀐다.
   - 경로 예: `/cars/{brand}/{model}/consensus-card.png`. 게시된 콘텐츠만, noindex 규칙은 기존과 같다.
6. **지표**: VIDEO 근거 클릭(SOURCE_CLICK payload.kind=VIDEO_TIMESTAMP)을 집계한다. 크리에이터에게 보낸 트래픽이 이후 제휴 근거가 된다.

## 하지 않는 것
- 자막·오디오 처리
- 영상 전체를 요약한 페이지
- AI 이미지 생성
- 유튜브 업로드
- 크리에이터 순위
- 리드 수집

## 완료 조건
- 영상 URL 3종(watch·youtu.be·shorts) 정규화 unit 테스트, oEmbed 실패 시 수동 입력 경로
- 타임스탬프 파서 unit 테스트: 정상, 형식 오류, 시점 누락 → NEEDS_HUMAN
- DB 테스트: VIDEO 근거 claim이 TIMESTAMP locator와 evidence_url(&t=)을 가진다. 근거 없는 VIDEO claim은 승인할 수 없다.
- E2E (SYNTHETIC 영상, 네트워크 없이 oEmbed 목):
  - 등록 → 메모 → 추출 → 승인 → 근거 서랍에 02:31 링크
  - 첫 로드 YouTube 요청 0
  - 합의 카드 숫자가 v_consensus_latest와 일치
- E2E에 금지 표현 검사(총점·1위·추천·승자) 포함
- before/after 스크린샷, docs/10 갱신, 한국어 보고

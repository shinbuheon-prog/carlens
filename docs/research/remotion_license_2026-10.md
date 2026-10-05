# Remotion 라이선스 조사 (2026-10-05, D-106 결정 자료)

> 근거는 Remotion 공식 문서만 사용했다(아래 URL, 2026-10-05 열람). 코드에는 넣지 않는다(D-106 결정 전 금지).

## 조건 요약
| 구분 | 대상 | 비용 | 비고 |
|---|---|---|---|
| Free License | 개인(개인·상업 용도 모두), **3명 이하** 조직, 비영리, 상업 사용 전 평가 | 0 | 기능 차이 없음. 1인 법인도 총인원 3명 이하면 무료. 자동화(렌더 파이프라인)도 무료 라이선스로 가능 |
| Company License — Remotion for Creators | 4명 이상 조직이 자동화 없이 영상 제작 | 1인(좌석)당 월 $25 | Remotion 코드를 직접 쓰는(또는 AI 코딩 도구로 쓰는) 사람 수만큼 |
| Company License — Remotion for Automators | 4명 이상 조직이 자동화를 운영 | 렌더당 $0.01, **월 최소 $100** | renderMedia()·npx remotion render 등 렌더 API/명령을 프로그램으로 호출하면 자동화로 본다 |
| Enterprise License | 맞춤 조건·계약서·컴플라이언스가 필요한 조직 | 월 최소 $500부터 | 비용 기준은 Company와 같고 최소 금액만 높음 |

- 1 render = 영상·오디오·GIF·정지 이미지·PDF 1개 생성 성공. Studio·Player 미리보기는 렌더로 세지 않음.
- 자동화 라이선스는 자동화를 운영하는 동안 유지해야 하며, 중단하면 해지할 수 있음.

## carlens에 대입
- 운영 주체가 **개인 또는 3명 이하**라면 Free License로 상업 이용·자동화까지 가능하다.
- 4명 이상 조직(예: 회사 업무로 운영)이라면 우리 파이프라인은 "자동화"에 해당하므로 Automators(월 최소 $100)가 필요하다.
- 현재 P3-2 파이프라인(Playwright 프레임 + ffmpeg)은 Remotion 없이 같은 결과를 낸다. 장면 전환·모션 그래픽이 필요해질 때 다시 비교한다.

## 결정 필요
- `DECISION_NEEDED: VIDEO_LIBRARY (D-106)` — Remotion 도입 여부. 판단 기준: 운영 주체 인원(3명 이하/4명 이상), 필요한 모션 수준, 월 렌더 수.

## 출처
- https://www.remotion.dev/docs/license/pricing
- https://www.remotion.dev/docs/license/faq
- https://www.remotion.dev/docs/license (LICENSE.md·Terms and Conditions로 연결)

# scripts/video — 유튜브 쇼츠 1단계 (D-102 · D-105 · D-106)

공개된 carlens 데이터만으로 1080×1920 세로 영상(목표 30~45초)을 만드는 스크립트 묶음입니다.
업로드는 하지 않습니다(사람이 합니다). 결과물은 모두 `dist/video/`(git 무시)에 생깁니다.

## 소재 규칙
- 읽는 곳: 공개 `v_*` 뷰만, anon 키 읽기 전용 (`v_browse_hub`, `v_vehicle_images`, `v_consensus_latest`).
- 사진: 권리 확인·번호판 처리가 끝난 `v_vehicle_images` 행만(D-83 · D-91 · D-97). 사진이 나오는 모든 프레임과
  끝 장면에 작성자·라이선스를 표기합니다. 우리 버킷 또는 그 사진의 원본 호스트(Commons 등)에서 한 장씩만 받습니다.
- 가격: 공식 가격표 값만(D-90). `vat_status = NOT_STATED`가 하나라도 있으면 "VAT 표기 없음" 장면이 들어갑니다.
  영상 리뷰 속 가격은 쓰지 않습니다.
- 제원: 공식 제원(D-93)과 출처·확인일. 확인일은 `supabase/seed/trim_specs_kr.csv`의 `checked_at`에서 읽습니다(공개 뷰에 날짜가 없음).
- 합의(consensus): 게시된 TIER_A 리포트의 GLOBAL 합의만. 없으면 종료 코드 2. `VALUE` 항목 제외는 아래 "알려진 제약" 참조.
- 금지: 점수·순위·추천·베스트·인기·가성비·최저가·우열 표현, 광고·딜러·연락처·구독 권유, 감탄·권유문
  (`scenes.ts`의 `BANNED` · `BANNED_AD` · `APPEAL`). 장면 작성 단계와 `verify`에서 두 번 검사합니다.
- 영상 라이브러리(Remotion 등) 없음, TTS·생성형 영상 API 없음(D-106). 나레이션은 사람이 만든 오디오 파일만 입력합니다.
- 전환은 장면 시작의 페이드인(기본 8프레임)뿐입니다. 자막은 한국어 사실 서술형, 장면당 2줄 이내.

## 준비
- Node 24 + pnpm, `pnpm install`
- ffmpeg (빌드 도구, 앱 의존성 아님): `ffmpeg -version`
- 브라우저: Playwright 번들 Chromium(`pnpm exec playwright install chromium`) 또는 `VIDEO_BROWSER_EXECUTABLE=<chrome 경로>`,
  둘 다 없으면 로컬 Chrome 채널을 시도합니다. 렌더는 페이지 하나로 순차 실행합니다(병렬 없음).
- 폰트: Noto Sans CJK KR. Ubuntu `apt install fonts-noto-cjk`, macOS/Windows는 Noto Sans CJK KR 설치. 없으면 시스템 한글 폰트로 대체됩니다.
- 환경변수
  - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (없으면 `supabase status`의 로컬 스택)
  - `CARLENS_PUBLIC_URL` — 끝 장면과 설명문의 "출처: carlens" 도메인 (없으면 `VIDEO_SITE_URL` → `NEXT_PUBLIC_SITE_URL`)

## 순서
```bash
# 1. 장면 JSON (+ photos/)            → dist/video/<generation>/<format>/scenes.json
pnpm video:scenes --car bmw/5-series --format price_ladder   # --car는 brand/model 또는 generation_slug(g60)
# 2. PNG 시퀀스 + SRT                  → frames/*.png, frames/frames.txt, subtitles.srt
pnpm video:frames dist/video/g60/price_ladder [--fade-frames 8]
# 3. mp4 합성 (끝 장면 포함)            → 파일명만 주면 dist/video/<name>.mp4
pnpm video:assemble dist/video/g60/price_ladder g60-price_ladder.mp4 [--audio narration.m4a] [--burn-subs]
# 4. 업로드용 설명문                    → description.txt
pnpm video:describe dist/video/g60/price_ladder
# 5. 업로드 전 검사 (해상도·길이·자막 싱크·금지어·사진 표기·VAT·출처 장면·설명문)
pnpm video:verify dist/video/g60/price_ladder --video dist/video/g60-price_ladder.mp4
```

종료 코드: `0` 성공 · `1` 오류(금지어 포함) · `2` 만들 소재가 없음(게시 리포트 없음, 확인된 사진 없음, 공식 가격·제원 없음).

## 형식과 장면 순서
| 형식 | 장면 | 출처 |
|---|---|---|
| `price_ladder` | 차종명 → 트림 가격 막대(오름차순, 백만 원, 트림명은 막대 위 줄, 7개씩) → VAT 표기 → 출처·확인일 → 끝 | `v_browse_hub.kr_trims` |
| `photo_tour` | 차종명 → 사진 3~5장(사진당 3~6초: 30초 목표에 맞춰 계산, 3장 6초·4장 4.5초·5장 3.6초, 작성자·라이선스) → 끝 | `v_vehicle_images` |
| `spec_glance` | 차종명 → 공식 제원 4~6개(전장·전폭·전고·휠베이스·출력·연비·연료 등 트림 범위) → 출처·확인일 → 끝 | `v_browse_hub.kr_trims[].specs` + CSV 확인일 |
| `consensus` | 차종명 → 의견이 모인 항목(출처 N곳) → 엇갈린 항목(좋다 N·아쉽다 M) → 리포트 링크 → 끝 | `v_consensus_latest`(GLOBAL, 게시 TIER_A만) |

끝 장면 = 사진 작성자·라이선스 + "출처: carlens · <도메인>" + "AI 제작".

## 알려진 제약 (임시 조치, 정식 결정 행은 별도 추가 예정)
- **VALUE 항목 제외**: 합의 항목 `VALUE`의 화면 라벨이 "가성비"(docs/00 §4 `DIM_LABEL`)인데 영상 금지어 "가성비"와 겹칩니다.
  임시로 `consensus` 형식에서 VALUE를 뺍니다(`scenes.ts`의 `VIDEO_SKIPPED_DIMS`). 라벨을 바꿀지, 영상에서만 뺄지는
  docs/00에 결정 행이 들어오면 그에 맞춥니다. 웹 리포트는 그대로입니다.
- **길이 경고**: 목표 30~45초 밖이면 `verify`가 실패가 아닌 경고만 냅니다(15~60초 밖은 실패). `photo_tour`는 사진당
  시간을 3~6초 사이에서 계산해 30초를 채웁니다(`scenes.ts` `photoSeconds`). 장면 길이 기준도 결정 행이 들어오면 맞춥니다.
- **제원 확인일**: 공개 뷰에 `specs_checked_at`이 없어 `supabase/seed/trim_specs_kr.csv`에서 읽습니다.
  DB와 CSV가 다르면 확인일이 틀릴 수 있습니다(뷰에 날짜 노출 제안).
- **브라우저**: Playwright 고정 버전이 요구하는 Chromium 빌드가 없으면 `VIDEO_BROWSER_EXECUTABLE`로 경로를 줘야 합니다.

## 자체 점검 (DB·네트워크 없음)
```bash
pnpm video:selftest        # 합성 차종 A(4형식) + B(3형식) = 7편 → 렌더 → 합성 → 설명문 → verify, 스크린샷 3장 → dist/video/_selftest/screens/
```
`fixtures/synthetic-hub*.json`은 실제 브랜드·차종·가격·사진·리뷰가 아닙니다. 사진 자리는 ffmpeg가 만든 단색 카드입니다.
A(syn1)는 TIER_A·게시 리포트 있음·가격 하나 VAT 미표기, B(syn2)는 TIER_B·전 가격 VAT 미표기·트림 8개(막대 2장면)입니다.
금지어 검사는 "추천"·"1위"를 트림명·사진 표기에 넣은 픽스처가 종료 코드 1로 거부되는지도 확인합니다.

## 업로드 후
사람이 업로드한 영상의 URL을 `supabase/seed/vehicle_videos.csv`에 한 줄씩 넣습니다(generation_slug, video_url, title=업로드 제목,
channel_name=채널명, source_country=KR). `tsx scripts/video/check-videos-csv.ts`로 형식을 확인하고 `pnpm seed`로 적재하면
확인 전·비공개 상태로 들어가며, ADMIN이 /admin/videos에서 열어 보고 공개합니다(00 F10 · docs/10 §U V2).

## 파일
- `scenes.ts` — 순수 장면 구성(`composeScenes`), 금지어·문장 규칙, 타입
- `make-video-scenes.ts` — 뷰 읽기 + 사진 내려받기 + `scenes.json`
- `render-frames.ts` — Playwright 프레임 렌더, `frames.txt`, `subtitles.srt`
- `assemble.sh` — ffmpeg 합성(`--audio`, `--burn-subs`)
- `make-description.ts` — 설명문. "이 영상의 출처" 절을 형식별로 정리: `[공식 가격표]`(price_ladder) · `[공식 제원]`(spec_glance)
  · `[리뷰 합의 리포트]`(consensus) · `[사진]`(모든 형식, 작성자·라이선스·출처 페이지). 이어서 AI 제작·광고 없음·점수/순위/추천 없음 고정 문장.
- `check-videos-csv.ts` — 업로드한 영상 URL을 `supabase/seed/vehicle_videos.csv`에 넣은 뒤 DB 없이 시드 규칙(세대 slug, KR/INT,
  제목·채널명, YouTube URL 정규화)으로 검사: `tsx scripts/video/check-videos-csv.ts`. 실제 적재는 `pnpm seed`(로컬 스택).
- `verify.ts` — 업로드 전 검사
- `selftest.ts`, `fixtures/` — 오프라인 자체 점검

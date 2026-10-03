# 05_GUARDRAILS — 권리·사실검증·승인·표현 가드레일

기본 원칙: `Source → Facts/Claims → 자체 분석 → 자체 비교 → 자체 시각화 → 자체 콘텐츠`. 이 사슬에서 원본의 표현·이미지·영상·음성은 어떤 단계도 통과하지 못한다. 통과하는 것은 사실과 의견의 요지, 그리고 원출처 링크뿐이다.

## 1. 권리 (rights)

| 위험 | 가드레일 | 강제 지점 |
|---|---|---|
| 긴 원문 복제 | `original_excerpt`·`claim_evidence.excerpt` ≤ 200자, 검수용. 공개 뷰(`v_claim_public`)에서 제외. 공개 본문은 paraphrase_ko만 | DB CHECK + 뷰 정의 |
| 원문 저장 | 비공개 버킷 `source-raw`, retention 90일, 공개 코드 경로 import 금지 | Storage 정책 + lint |
| YouTube 원본 | 다운로드·자막 스크래핑·프레임 캡처 구현 금지. URL + 공식 메타데이터 + 사람 시청 노트(MANUAL_NOTE)만 | 코드 리뷰 + CLAUDE.md |
| 영상 프레임·OEM 이미지 | 영상 프레임·리뷰 매체·딜러·커뮤니티·검색 결과 이미지는 사용 금지. `assets.rights_status`는 OWN만 허용 | DB CHECK |
| 차량 사진 (Phase 2, 00 D-83) | Wikimedia Commons의 명시적 라이선스 파일과 사람이 이용 조건을 확인한 제조사 공식 미디어센터 보도사진만. `vehicle_images`에 출처·라이선스·작성자·retrieved_at 저장, human_checked=true만 공개, 화면에 출처·라이선스 표기. 변형(크기·포맷)은 changes에 기록 | `v_vehicle_images` 뷰 조건 + pgTAP |
| rights_status UNKNOWN | 공개 근거로 사용 불가. 사람이 LINK_ONLY/LICENSED/RESTRICTED로 확정해야 승인 가능 | `check_publish_gate` |
| RESTRICTED | 해당 source의 claim은 공개 콘텐츠 생성 차단 | `check_publish_gate` |
| robots·paywall | ARTICLE fetch는 robots.txt 준수, 1회 시도, 실패 시 사유 기록 후 MANUAL_TEXT. 우회 금지 | Ingestor |
| 원작자 관계 | 각 claim은 원출처 링크를 동반하고 drawer에서 "원문 보기"로 연결(큐레이션 포지션) | UI |

## 2. 사실 검증 (fact)

| 규칙 | 강제 지점 |
|---|---|
| 가격·사양·출시일 FACT claim은 OEM Korea 자료(trims, trim_price_history, official_source)와 대조해 `claim_verifications`에 기록 | Verifier + HUMAN |
| CONFLICT claim은 공개 제외 | `check_publish_gate` |
| 해외 리뷰 FACT는 한국 트림에 그대로 적용하지 않음. `trim_dependent=true` claim은 매핑 applicability가 NOT_APPLICABLE이면 KR 집계 제외 | votes 뷰 |
| trims.verified_at 30일 초과: UI "확인 필요" 배지. 60일 초과: 콘텐츠 UPDATE_REQUIRED | Refresher(P1), 게이트 |
| 가격은 `trim_price_history` 유효기간으로만 표시. 프로모션은 기본 가격과 섞지 않음 | 스키마 |

## 3. 트림·시장 (trim)

| 규칙 | 강제 지점 |
|---|---|
| 해외 리뷰 트림 ≠ 한국 트림을 기본 가정. 매핑은 사람이 확정 | review MAPPED는 HUMAN만 |
| confidence < MATCH_CONFIDENCE_THRESHOLD → NEEDS_HUMAN | Matcher |
| CONFIRMED 매핑은 14축 applicability 전부 보유 | DB 제약 |
| SAME 아닌 매핑의 claim을 쓴 콘텐츠는 `kr_delta` 섹션 필수 | `check_publish_gate` |
| 한국 리뷰는 self-mapping(SAME) 자동 생성 | Ingestor |

## 4. 컨센서스 (consensus)

| 규칙 | 강제 지점 |
|---|---|
| LLM은 claim 구조화만. 집계는 `packages/consensus` 결정론 코드 | 아키텍처 |
| review × dimension = 1 vote (다수결, 동률 NEU) | votes 뷰 |
| GLOBAL과 KR_APPLICABLE 분리, PARTIAL은 수치 가중 없이 포함+배지 | consensus 코드 |
| `algorithm_version` 저장, 같은 입력 → 같은 출력 테스트 | 단위 테스트 |
| vote < MIN_REVIEWS_FOR_DISPLAY(3)인 축은 "데이터 부족" 표시, 바 미표시 | 뷰 + UI |
| 총점·승자·추천 금지. 가중치는 정렬·강조·이벤트 기록만 | UI + E2E 테스트 |
| "객관적 성능 점수"가 아니라 "N개 출처 의견을 정규화한 편집 지표"로 표기 | 페이지 footer |

## 5. 표현 (writing)

| 금지 | 검사 |
|---|---|
| 1인칭 시승 표현: "직접 타보니", "시승해 보면", "타봤더니", "제가 몰아본", "운전해 보니" 등 | Lint 사전 (`config/lint-phrases.ts`) |
| 한 리뷰를 "해외에서는 모두", "리뷰어들은 전부"로 일반화 | review_count 미만 표현 금지, Lint |
| OPINION claim을 단정문으로: "~하다" → "~라고 평가한다/평가가 많다" | Writer 프롬프트 + Lint |
| 미인용 문장 | 문장마다 claim_ids 또는 trim_ids 필수, 없으면 VALIDATION_FAILED |
| 확인되지 않은 가격·프로모션·보증 | FACT 미검증 claim은 Writer 입력에서 제외 |
| 가상 후기·가상 인물 시승 | 생성 자체 금지 |
| 광고·협찬·Affiliate 은폐 | V1에 수익 링크 없음. P1 추가 시 `disclosure_text` NN |

## 6. 승인·전이 (approval)

| 규칙 | 강제 지점 |
|---|---|
| APPROVED 전이는 actor HUMAN + approvals(stage REVIEW_REQUIRED, decision APPROVE, entity_hash 일치) | `transition()` |
| 승인 후 body/claims 변경 → hash 불일치 → 게시 실패, 재승인 필요 | `content_hash()` |
| PUBLISHED 전이는 `check_publish_gate` true일 때만 | `transition()` |
| 에이전트(service role)는 `transition()`만 호출, 상태 컬럼 직접 UPDATE 금지 | 코드 규약 + RLS 테스트 |
| 허용 전이는 `state_transitions` 테이블이 유일한 정의. 코드에 전이표 복제 금지 | 테스트가 테이블 순회 |
| 비공개 콘텐츠: preview_token 필수, noindex, sitemap 제외 | 미들웨어 + E2E |
| 일일 게시 상한: WEB 제한 없음(승인 필요), 외부 채널은 P1 | |

## 7. 발행 게이트 요약 (`check_publish_gate`)

| Gate | V1 값 |
|---|---|
| 독립 소스 | generation당 ≥ 8, 국가 ≥ 2 |
| FACT 검증 | ≥ 70% (30일부터 80%) |
| 트림 매핑 | 해당 generation review 100% MAPPED |
| Evidence | 공개 claim 100% evidence ≥ 1 |
| KR delta | SAME 아닌 리뷰 사용 시 `kr_delta` 섹션 존재 |
| Rights | RESTRICTED 차단, UNKNOWN 승인 불가 |
| Approval | 현재 version/hash에 대한 HUMAN approval |
| Freshness | KR trim verified_at ≤ 60일 |
| Compare | 동일 dimension 기준, 총점 없음 |

게이트는 사람이 판단하지 않는다. DB가 계산해 승인 버튼을 비활성화한다.

## 8. 플랫폼·검색

| 규칙 | 근거 |
|---|---|
| 페이지 수를 KPI로 쓰지 않음. generation에 검증 데이터가 충분할 때만 페이지 생성 | Google scaled content abuse, 네이버 스팸 정책 |
| 구조화 데이터는 BreadcrumbList·Organization만. Review/별점 마크업 보류 | 표시 내용과 불일치 위험 |
| 네이버 블로그는 REVIEW_REQUIRED 이후 사람이 복사·게시. 자동 로그인·RPA 금지 | 공식 write API 미확인 |
| YouTube 업로드는 V1 수동. OAuth 프로젝트 검증 후 P1 | 미검증 프로젝트 private 제한 |
| AI 생성 고지: 페이지 하단 "N개 출처를 AI가 구조화하고 운영자가 검수" | 투명성 |
| 가상 인물·아바타 미사용 | 공정위 표시 의무 회피 불필요 |

## 9. 보안

| 규칙 | 검사 |
|---|---|
| service role 키는 서버 전용 모듈에서만 import | lint + 빌드 산출물 grep 테스트 |
| anon은 `v_*`만 | RLS 테스트 |
| 이벤트 API rate limit(IP 60/min, 세션 300/h), bot UA 필터 | 미들웨어 |
| 비정상 전이 시도(`TRANSITION_NOT_ALLOWED`, `HUMAN_APPROVAL_REQUIRED`)는 workflow_runs에 기록 | DB 함수 |
| 프롬프트·설정은 코드로 버전 관리, 운영 DB 직접 수정 금지 | 운영 규칙 |

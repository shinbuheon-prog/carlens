# 리허설 1회차 체크리스트 (D-75 리허설 모드)

개발을 몰라도 순서대로 따라 할 수 있게 적었다. 명령은 회색 상자 안의 한 줄을 그대로 복사해 터미널에 붙여 넣는다.
각 단계 끝에 **되돌리기**가 한 줄씩 있다.

**리허설 모드란:** 사람이 원문과 대조한 후기가 0건이면 자동으로 켜진다(D-75). 이때 합의 지도·샘플 배지·전문가 카드 같은 후기 관련 부분은 모두 숨겨진다. 대신 "후기 정리 중 — 원문 확인을 마친 항목부터 공개합니다" 한 문장만 보인다. 확인 전 후기·확인 전 사진·샘플 수치는 어떤 모드에서도 공개 화면에 나오지 않는다.

시작 전에 터미널에서 이 폴더로 이동한다(한 번만).

```bash
cd "C:/Users/shin.buheon/Desktop/자동차 AI 콘텐츠 자동화 사업 시장조사 및 바이브코딩 구축 전략/carlens/experiments/event-1007"
```

---

## (1) 사진 확인표 만들기 (D-76)

```bash
npm run photos:sheet
```

1. 만들어진 `dist/photo-sheet/index.html`을 더블클릭해 브라우저로 연다. 이 파일은 저장소에 올라가지 않는다.
2. 사진마다 아래를 확인한다.
   - 작성자·라이선스·원본 페이지 링크
   - 장소 메모(photo_note)
   - 체크 항목: 사람 얼굴이 선명한지, 번호판 글자가 읽히는지, 매장 간판이 읽히는지
3. 체크 항목에 해당하면 "제외"를 권한다. 그다음 사진마다 "사용 / 제외 / 보류"를 고른다.
4. 맨 아래 "실행할 명령" 칸의 내용을 복사해 둔다.

- 되돌리기: 이 단계는 아무것도 바꾸지 않는다. 확인표를 닫으면 끝이다.

## (2) 확인 결과 반영하기

먼저 시험 실행을 한다. 아래 명령의 `…` 자리에 (1)에서 복사한 파일 이름을 넣는다. (1)의 명령 칸 내용을 그대로 붙여도 된다.

```bash
npm run photos:check -- --ok 파일이름1.webp,파일이름2.webp --reject 파일이름3.webp --dry-run
```

출력에서 "바뀌는 사진"과 "차종별 (사용/확인 전/제외)" 숫자를 확인한다. 맞으면 같은 명령에서 `--dry-run`만 빼고 다시 실행한다.

```bash
npm run photos:check -- --ok 파일이름1.webp,파일이름2.webp --reject 파일이름3.webp
```

- 사용: 화면과 번들에 들어간다.
- 제외: 기록만 남고 어디에도 나오지 않는다.
- 화면 반영(embed-data)은 자동으로 실행된다.
- 되돌리기: `git checkout -- data/images.json reference/index.html`

## (3) Lovable 붙여넣기 묶음 만들기

```bash
npm run bundle -- --mode rehearsal --split
```

`lovable/dist/`에 `paste_bundle.md`, `paste_followups.md`, `paste_followups_2.md`, `paste_followups_3.md`가 생긴다. 각 파일은 12,000자 이하이고, 저장소에는 올라가지 않는다. 출력 맨 아래에서 다음 두 가지를 확인한다.
- "REVIEWS 0행 (리허설 모드)"
- 파일별 글자 수

- 되돌리기: 저장소는 바뀌지 않는다. 명령을 다시 실행하면 새로 만들어진다.

## (4) Lovable에 붙여넣기

1. Lovable에서 새 프로젝트를 연다.
2. `paste_bundle.md`를 열고 `---` 아래 내용을 그대로 첫 메시지로 보낸다. 맨 앞 줄이 `MODE = rehearsal`인지 확인한다.
3. 답이 끝나면 `paste_followups.md`, `paste_followups_2.md`, `paste_followups_3.md`를 순서대로 한 메시지씩 보낸다.

- 되돌리기: Lovable 버전 기록에서 붙여넣기 전 버전으로 되돌린다. 아니면 프로젝트를 새로 만들어 (4)를 다시 한다.

## (5) 사진 올리기

```bash
npm run assets
```

- `dist/lovable-assets/`에 "사용"으로 고른 사진과 `credits.json`이 복사된다(저장소에 올라가지 않음).
- 출력의 장수·총용량과 `LIMIT:` 줄을 본다.
  - **LIMIT: OK**: 사진 파일을 Lovable 채팅에 한 번에 첨부하고 다음 문장을 보낸다. "첨부한 사진을 IMAGES의 image_url과 같은 파일 이름으로 프로젝트 assets 폴더에 넣고, 작성자·라이선스·출처·수정 내용 표기를 그대로 유지해 줘."
  - **LIMIT: 초과**: 첨부하지 말고 여기서 멈춘다. 출력된 선택지(차종당 장수 줄이기 / 해상도 줄이기)를 담당자에게 알리고 지시를 기다린다.
  - **LIMIT: 해당 없음**(사용 사진 0장): 사진 없이 진행한다. 화면에는 스펙 카드가 나온다.
- 한도 근거는 Lovable 문서 https://docs.lovable.dev/features/projects/chat 이다. 한 메시지에 파일 10개, 이미지는 합계 15 MB까지, Free 플랜은 파일당 20 MB까지다.
- 되돌리기: Lovable 버전 기록에서 사진을 올리기 전 버전으로 되돌린다.

## (6) 게시(Publish)

1. Lovable 오른쪽 위의 Publish를 누른다.
2. 게시된 주소(URL)를 복사해 둔다.

- 되돌리기: Lovable에서 Unpublish한다. 문서는 https://docs.lovable.dev/features/publish#how-to-unpublish-your-project 이다.

## (7) 게시 주소 검사

`<URL>` 자리에 (6)에서 복사한 주소를 넣는다.

```bash
npm run audit -- <URL> --mode rehearsal --out audit-out/rehearsal1
```

- 결과는 `audit-out/rehearsal1/audit-report.md`와 폭별 스크린샷이다(저장소에 올라가지 않음).
- **FAIL이 1건이라도 있으면 공개하지 않는다.** 보고서의 FAIL 항목을 Lovable에 수정 요청한 뒤 (7)을 다시 실행한다.
- 리허설 모드에서는 다음 두 항목이 특히 중요하다.
  - "리허설 모드 표시 (D-75)": 후기 관련 표시가 하나라도 새어 나오면 FAIL이다.
  - "확인된 후기 (공개 전 필수)": 리허설 모드에서는 WARN이다.
- 되돌리기: 검사는 아무것도 바꾸지 않는다. `audit-out/rehearsal1` 폴더는 다시 실행하면 덮어쓴다.

## (8) 보고

아래 네 줄을 채워 담당자에게 보낸다.

| 항목 | 적는 곳 |
| :- | :- |
| 게시 주소(도메인) | (6)에서 복사한 URL |
| 게시 배지 | 화면 구석에 "Edit with Lovable" 배지가 보이는지 (있음/없음). Free 플랜에서는 배지를 없앨 수 없다고 요금제 문서에 적혀 있다 |
| noindex | `audit-report.md`의 "robots noindex (G8)" 줄 (PASS/FAIL) |
| FAIL / WARN 수 | `audit-report.md` 맨 위 "결과: FAIL ○ · WARN ○" |

- 되돌리기: 해당 없음(보고만 함).

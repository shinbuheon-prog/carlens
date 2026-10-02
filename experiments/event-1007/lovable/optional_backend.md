# 선택 안: "보고 싶어요" 서버 집계와 알림 신청 저장

**첫 리허설에는 쓰지 않는다.** 기본은 브라우저 localStorage만 쓰고 서버 전송이 없다. 리허설 2차에서 선택해서 쓴다(D-53). SQL은 `lovable/optional_backend.sql`이다.

## 쓰는 방법
Lovable의 Supabase 연동에서 이 SQL을 실행한다. 대상은 **행사용으로 새로 만든 Supabase 프로젝트**뿐이다(운영 carlens DB와 무관, 이 저장소의 `supabase/` 폴더에도 두지 않는다). 이메일은 consent 체크 시에만 저장한다. 데이터 보유 기간은 D-43(미결)이다.

**실행 확인 전에는 공개에 쓰지 않는다(D-53).** 확인은 로컬 Supabase(Docker)가 켜진 상태에서 아래 명령으로 한다. 임시 데이터베이스를 만들어 SQL과 동작 검사(`scripts/sql/optional_backend.check.sql`)를 실행하고 지운다. Docker가 없으면 `NOT RUN`으로 끝나며 통과가 아니다.
```bash
node scripts/check-optional-backend.mjs --exec
```

## 전제 (D-27, D-39, D-40, D-42)
- service-role 키는 Lovable 코드·환경변수에 두지 않는다. 브라우저는 anon 키와 아래 함수, 알림 신청 INSERT만 쓴다.
- "보고 싶어요"에는 이름·이메일·IP·기기 식별자를 저장하지 않는다(D-39). 서버는 같은 사람의 중복 누름을 구분하지 않고, "브라우저당 1회"는 클라이언트(localStorage)에서만 지킨다.
- '보고 싶어요'와 서버 집계는 cars.json의 coming_soon 8개만 대상이다. bmw-5-g60·benz-e-w214(consensus_ready) 카드에는 버튼이 없어 브라우저 저장도 서버 집계도 하지 않는다.
- 집계 값은 다음 차종 정리 순서를 참고하는 데만 쓰고, consensus 점수·순위나 매출 KPI로 바꾸지 않는다(D-39).
- 알림 신청 이메일은 동의한 경우에만 받는다(D-42, D-43).

## 스키마
| 대상 | 내용 |
|---|---|
| `interest_counts` | `car_slug text primary key`, `count integer not null default 0 check (count >= 0)`. 행은 `data/cars.json`의 coming_soon 차종(현재 8개)만 미리 넣는다. 개별 누름 행은 없다 |
| `notify_signups` | `id`, `email`, `consent boolean not null check (consent = true)`, `created_at`. 동의하지 않은 행은 저장되지 않는다 |
| `bump_interest(p_slug, p_delta)` | `p_delta`는 1 또는 -1만. 0 아래로 내려가지 않는다. 목록에 없는 slug는 오류. `SECURITY DEFINER`, `SET search_path = public, pg_temp` |
| `get_interest_counts()` | `car_slug`, `count`만 반환. 개인정보 없음 |

## RLS·권한
| 역할 | 허용 | 금지 |
|---|---|---|
| anon | `notify_signups` INSERT(email, consent), `bump_interest`·`get_interest_counts` EXECUTE | `notify_signups` SELECT·UPDATE·DELETE, `interest_counts` 직접 읽기·쓰기 |
| authenticated | 없음(로그인 없음) | 전부 |

- 두 테이블 모두 RLS를 켠다. `notify_signups`에는 INSERT 정책 하나만 두고, 이메일 컬럼을 읽을 수 있는 정책·권한은 두지 않는다.
- Supabase가 새 테이블에 기본으로 주는 권한은 SQL 첫머리에서 모두 회수한다.

## 남는 위험
- 같은 사람이 저장소를 지우고 반복해서 누르면 숫자가 부풀 수 있다. 숫자는 우선순위 참고용으로만 본다.
- 알림 신청 INSERT는 누구나 호출할 수 있어 가짜 주소가 섞일 수 있다. 발송 전에 사람이 확인한다.
- Supabase 플랫폼의 요청 로그에는 IP가 남을 수 있다. 앱 데이터에는 저장하지 않지만, 로그 보존 설정은 프로젝트를 만들 때 확인한다.
- 신청 이메일을 읽는 것은 Supabase 대시보드(프로젝트 소유자)에서만 한다. 그 화면의 접근 권한은 사용자가 관리한다.

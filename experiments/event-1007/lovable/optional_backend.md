# 선택 안: "보고 싶어요" 서버 집계

**첫 리허설에는 쓰지 않는다.** 기본은 브라우저 localStorage만 쓰고 서버 전송이 없다. 이 문서는 행사 뒤 집계가 필요해질 때 검토할 선택지다. 코드는 없고 요건만 적는다.

## 전제 (D-27, D-39, D-40)
- **운영 carlens Supabase 프로젝트와 분리된 새 Supabase 프로젝트**에서만 한다. Lovable 프로젝트끼리 Supabase를 공유하면 secrets가 서로 덮일 수 있다(D-27).
- service-role 키는 Lovable 코드·환경변수에 두지 않는다. 브라우저는 anon 키와 RPC만 쓴다.
- 이름·이메일·IP·기기 식별자를 저장하지 않는다(D-39). 그래서 서버는 같은 사람의 중복 누름을 구분하지 않는다. "브라우저당 1회"는 클라이언트(localStorage)에서만 지킨다.
- 집계 값은 다음 차종 정리 순서를 참고하는 데만 쓰고, consensus 점수·순위나 매출 KPI로 바꾸지 않는다(D-39).

## 스키마 요건
| 대상 | 요건 |
|---|---|
| 테이블 `interest_counts` | 컬럼은 `car_slug text primary key`, `count bigint not null default 0`, `updated_at timestamptz` 셋뿐. 개별 누름 행은 만들지 않는다 |
| 허용 slug | `cars.json`의 coming_soon slug 6개만. 함수 안에서 목록을 검사하고, 목록에 없으면 오류 |
| 증가 함수 `increment_interest(p_slug text)` | `count = count + 1`만 수행하고 새 값을 반환. `SECURITY DEFINER`, `SET search_path = public, pg_temp`(carlens 0013과 같은 원칙). 입력은 slug 하나 |

## RLS·권한 요건
| 역할 | 허용 | 금지 |
|---|---|---|
| anon | `interest_counts` SELECT(차종별 집계 값만), `increment_interest` EXECUTE | INSERT·UPDATE·DELETE 직접 실행, 다른 테이블 접근 |
| authenticated | 쓰지 않음(로그인 없음) | — |
| 개별 행 | 존재하지 않음. 테이블 자체가 집계 행만 가진다 | 누름 로그 테이블 생성 |

- RLS를 켜고 anon에는 `for select using (true)` 정책 하나만 둔다. 쓰기 정책은 두지 않는다. 쓰기는 정의자 함수로만 한다.
- `PUBLIC`·`anon`의 함수 EXECUTE 기본값을 확인하고, 이 함수 하나만 허용한다.

## 남는 위험
- 같은 사람이 저장소를 지우고 반복해서 누르면 숫자가 부풀 수 있다. D-39에 따라 식별자를 저장하지 않으므로 서버에서는 막지 않는다. 숫자는 우선순위 참고용으로만 본다.
- Supabase 플랫폼의 요청 로그에는 IP가 남을 수 있다. 앱 데이터에는 저장하지 않지만, 로그 보존 설정은 프로젝트를 만들 때 확인한다.
- 이 안을 채택하려면 `docs/00_DECISIONS.md`에 별도 결정(번호 미정)으로 기록한 뒤 진행한다.

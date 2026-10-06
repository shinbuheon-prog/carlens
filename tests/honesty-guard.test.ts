// 00 D-113 DOCS_HONESTY_GUARD: the pre-commit check (scripts/ops/honesty-guard.ts) catches the banned wording and
// new KPI numbers, and lets them through only inside 「」, a fenced code block or an inline `code` span.
import { describe, expect, it } from 'vitest';
import { fencedLines, hits } from '../scripts/ops/honesty-guard.ts';

describe('honesty guard', () => {
  it.each([
    ['딜러 광고는 문제없음으로 확인됐다.', '문제없음'],
    ['광고 운영 리스크 0', '리스크 0'],
    ['법률 검토 완료 후 게재한다.', '법률 검토 완료'],
    ['법률 확인 요청 상태로 운영한다.', '법률 확인 요청'],
    ['현재 확인 요청 상태다.', '확인 요청 상태'],
    ['이 차를 추천합니다.', '추천'],
    ['검색량 1위 차종', '1위'],
    ['최고의 선택', '최고'],
    ['전환율 12% 달성', 'N% 달성/증가'],
    ['월 3만 명 방문을 목표로 한다', '월 N명/원/건'],
    ['매출 500만 원', '매출 N'],
    ['MAU 1,200', 'MAU/DAU N'],
  ])('blocks %s', (line, name) => {
    expect(hits(line)).toContain(name);
  });

  it.each([
    '금지 표현: 「문제없음」, 「법률 검토 완료」, 「추천」',
    '`1위` 같은 표시는 쓰지 않는다',
    '출처 URL은 주 1회 생존 검사한다.',
    '게시 차종 1개 이상',
    '2026-10-06 사용자 정정',
  ])('allows %s', (line) => {
    expect(hits(line)).toEqual([]);
  });

  it('treats fenced code blocks as quoted', () => {
    const text = ['본문', '```', '문제없음', '```', '끝'].join('\n');
    expect([...fencedLines(text)]).toEqual([2, 3, 4]);
  });
});

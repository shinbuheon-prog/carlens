import { describe, expect, it } from 'vitest';
import { mediaKitLines } from './media-kit';

// SYNTHETIC report numbers
const r = {
  window_days: 30,
  demand: { sessions: 120, compare_pairs: [['syn-a vs syn-b', 4]] as [string, number][] } as never,
  funnel: { stages: [{ stage: '① 구경', sessions: 100 }, { stage: '① 차량 열람', sessions: 70 }, { stage: '② 저장', sessions: 20 }, { stage: '② 두 대 비교', sessions: 9 }, { stage: '③ 공식 시승 링크', sessions: 3 }] } as never,
  browse_summary: { generations: 70, listed: 61, priced: 61, with_checked_photos: 1 },
  audience_by_brand: [{ brand: 'syn-b', name: 'SYNTHETIC B', open: 10, save: 2, compare: 1, test_drive: 1 }, { brand: 'syn-z', name: 'SYNTHETIC Z', open: 0, save: 0, compare: 1, test_drive: 0 }],
};

describe('mediaKitLines', () => {
  it('states the window and every funnel count, drops brands nobody opened, and adds no verdict words', () => {
    const lines = mediaKitLines(r);
    expect(lines[0]).toContain('최근 30일');
    expect(lines[1]).toBe('방문 세션 120 · 차종 열람 세션 70 · 저장 세션 20 · 두 대 비교 세션 9 · 공식 시승 페이지 이동 세션 3');
    expect(lines.join('\n')).toContain('SYNTHETIC B 10/2/1/1');
    expect(lines.join('\n')).not.toContain('SYNTHETIC Z');
    expect(lines.join('\n')).not.toMatch(/총점|1위|추천 차량|승자|최고/);
  });
});

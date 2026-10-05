import { describe, expect, it } from 'vitest';
import { padPlates } from './plates';

describe('padPlates', () => {
  it('grows each box by 25% per side and clamps to the image', () => {
    expect(padPlates([{ x: 0.4, y: 0.7, w: 0.2, h: 0.08 }])).toEqual([{ x: 0.35, y: 0.68, w: 0.3, h: 0.12 }]);
    expect(padPlates([{ x: 0, y: 0.95, w: 0.1, h: 0.05 }])).toEqual([{ x: 0, y: 0.9375, w: 0.125, h: 0.0625 }]);
  });
  it('drops empty boxes and refuses more than 8', () => {
    expect(padPlates([{ x: 0.1, y: 0.1, w: 0, h: 0.1 }])).toEqual([]);
    expect(padPlates(Array.from({ length: 9 }, () => ({ x: 0.1, y: 0.1, w: 0.05, h: 0.03 })))).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { orderForReview, summarize, type ReviewListRow } from './review-list';

const row = (id: string, gen: string | null, statuses: string[]): ReviewListRow => ({ id, status: 'EXTRACTED', generation_id: gen, claims: statuses.map((status) => ({ status })) });

describe('claim review list', () => {
  it('puts reviews with claims waiting first and keeps the incoming order inside each group', () => {
    const rows = [row('a', 'g1', ['APPROVED']), row('b', 'g1', ['EXTRACTED']), row('c', 'g2', []), row('d', 'g2', ['EXTRACTED', 'REJECTED'])];
    expect(orderForReview(rows).map((r) => r.id)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('sums claims per generation and counts reviews with no claims', () => {
    const s = summarize([row('a', 'g1', ['APPROVED', 'EXTRACTED']), row('b', 'g1', ['REJECTED']), row('c', 'g2', []), row('d', 'g2', []), row('e', null, ['EXTRACTED'])]);
    expect(s).toEqual([
      { generation_id: 'g1', reviews: 2, emptyReviews: 0, pending: 1, approved: 1, rejected: 1 },
      { generation_id: null, reviews: 1, emptyReviews: 0, pending: 1, approved: 0, rejected: 0 },
      { generation_id: 'g2', reviews: 2, emptyReviews: 2, pending: 0, approved: 0, rejected: 0 },
    ]);
  });
});

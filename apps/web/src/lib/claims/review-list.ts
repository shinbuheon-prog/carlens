// Claim Review list (track G · G0-4): per-generation claim counts for the summary line and an order that puts reviews
// with claims still waiting for a person first (newest extraction first inside each group). Pure: no DB.
export type ReviewListRow = { id: string; status: string; generation_id: string | null; claims: { status: string }[] };
export type ClaimCounts = { pending: number; approved: number; rejected: number };
export type GenerationSummary = ClaimCounts & { generation_id: string | null; reviews: number; emptyReviews: number };

export function counts(r: ReviewListRow): ClaimCounts {
  const n = (s: string) => r.claims.filter((c) => c.status === s).length;
  return { pending: n('EXTRACTED'), approved: n('APPROVED'), rejected: n('REJECTED') };
}

// rows arrive newest first; the sort is stable, so that order holds inside "waiting" and "done"
export function orderForReview<T extends ReviewListRow>(rows: T[]): T[] {
  return [...rows].sort((a, b) => Number(counts(b).pending > 0) - Number(counts(a).pending > 0));
}

export function summarize(rows: ReviewListRow[]): GenerationSummary[] {
  const by = new Map<string | null, GenerationSummary>();
  for (const r of rows) {
    const s = by.get(r.generation_id) ?? { generation_id: r.generation_id, reviews: 0, emptyReviews: 0, pending: 0, approved: 0, rejected: 0 };
    const c = counts(r);
    s.reviews++; s.pending += c.pending; s.approved += c.approved; s.rejected += c.rejected;
    if (!r.claims.length) s.emptyReviews++;
    by.set(r.generation_id, s);
  }
  return [...by.values()].sort((a, b) => b.pending - a.pending || b.reviews - a.reviews);
}

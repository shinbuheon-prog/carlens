// Claim review assist (/admin/claims): fixed checks over what the extractor produced, so the editor looks at the risky
// claims first and sees where in the source each claim comes from. Pure code, no model call, no threshold invented
// here (confidence only orders). It never approves or rejects anything: the editor decides (CLAUDE.md rule 1).

export type AssistClaim = {
  id: string; dimension: string; polarity: string | null; claim_type: string; paraphrase_ko: string; original_excerpt: string | null;
  trim_dependent: boolean; confidence: number | null; status: string;
  claim_evidence: { locator_type: string; locator_value: string; excerpt?: string | null }[];
};
export type AssistFlag = { key: 'NO_EVIDENCE' | 'EXCERPT_NOT_FOUND' | 'NO_POLARITY' | 'DUPLICATE_DIMENSION' | 'FACT_CHECK' | 'TRIM_DEPENDENT'; label: string; level: 'block' | 'check' | 'note' };

const LABEL: Record<AssistFlag['key'], [string, AssistFlag['level']]> = {
  NO_EVIDENCE: ['근거 없음: 승인할 수 없습니다', 'block'],
  EXCERPT_NOT_FOUND: ['원문 발췌가 근거 문단에서 보이지 않음: 원문과 대조하세요', 'check'],
  NO_POLARITY: ['의견인데 긍정·중립·부정이 비어 있음', 'check'],
  DUPLICATE_DIMENSION: ['같은 리뷰에 같은 항목이 여러 개: 합의에는 1표만 반영됩니다', 'note'],
  FACT_CHECK: ['사실 주장: 승인 뒤 사실 확인이 필요합니다(게시 조건)', 'note'],
  TRIM_DEPENDENT: ['트림에 따라 다름: 리뷰 차량 트림 매핑을 확인하세요', 'note'],
};
const flag = (key: AssistFlag['key']): AssistFlag => ({ key, label: LABEL[key][0], level: LABEL[key][1] });

// whitespace, quotes and case differ between the stored paragraph and the model's excerpt; compare on a normal form
export function norm(s: string): string {
  return s.normalize('NFKC').toLowerCase().replace(/[‘’“”"'`]/g, '').replace(/\s+/g, ' ').trim();
}

// where the excerpt sits in the paragraph, as [start, end) offsets into the ORIGINAL paragraph, or null
export function locateExcerpt(paragraph: string, excerpt: string | null): [number, number] | null {
  if (!excerpt) return null;
  const target = norm(excerpt).replace(/[.…]+$/, '');
  if (target.length < 4) return null;
  // map every normalized char back to its source offset (NFKC of single chars keeps this close enough for highlighting)
  const map: number[] = [];
  let flat = '';
  let space = false;
  for (let i = 0; i < paragraph.length; i++) {
    let ch = paragraph[i]!.normalize('NFKC').toLowerCase();
    if (/[‘’“”"'`]/.test(ch)) continue;
    if (/\s/.test(ch)) { if (space || !flat.length) continue; ch = ' '; space = true; } else space = false;
    for (const c of ch) { flat += c; map.push(i); }
  }
  const at = flat.indexOf(target);
  if (at < 0) return null;
  return [map[at]!, map[at + target.length - 1]! + 1];
}

export function assistFlags(c: AssistClaim, paragraphs: Record<string, string>, all: AssistClaim[]): AssistFlag[] {
  const out: AssistFlag[] = [];
  if (!c.claim_evidence.length) out.push(flag('NO_EVIDENCE'));
  const paras = c.claim_evidence.filter((e) => e.locator_type === 'PARAGRAPH' && paragraphs[e.locator_value]);
  if (c.original_excerpt && paras.length && !paras.some((e) => locateExcerpt(paragraphs[e.locator_value]!, c.original_excerpt))) out.push(flag('EXCERPT_NOT_FOUND'));
  if (c.claim_type !== 'FACT' && !c.polarity) out.push(flag('NO_POLARITY'));
  if (all.some((o) => o.id !== c.id && o.dimension === c.dimension && o.status !== 'REJECTED')) out.push(flag('DUPLICATE_DIMENSION'));
  if (c.claim_type === 'FACT') out.push(flag('FACT_CHECK'));
  if (c.trim_dependent) out.push(flag('TRIM_DEPENDENT'));
  return out;
}

const RANK = { block: 0, check: 1, note: 2 } as const;
// review order: pending first; among them blocked, then to-check, then the rest; lower model confidence first;
// ties keep the extraction order. Decided claims follow in extraction order.
export function reviewOrder<T extends AssistClaim>(rows: T[], paragraphs: Record<string, string>): { row: T; flags: AssistFlag[]; clean: boolean }[] {
  const items = rows.map((row, i) => {
    const flags = assistFlags(row, paragraphs, rows);
    const worst = Math.min(3, ...flags.map((f) => RANK[f.level]));
    return { row, flags, i, worst, clean: !flags.some((f) => f.level !== 'note') };
  });
  return items
    .sort((a, b) => {
      const pa = a.row.status === 'EXTRACTED' ? 0 : 1, pb = b.row.status === 'EXTRACTED' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (pa === 1) return a.i - b.i;
      const wa = Math.min(a.worst, 2), wb = Math.min(b.worst, 2);
      if (wa !== wb) return wa - wb;
      const ca = a.row.confidence ?? -1, cb = b.row.confidence ?? -1;
      if (ca !== cb) return ca - cb;
      return a.i - b.i;
    })
    .map(({ row, flags, clean }) => ({ row, flags, clean }));
}
